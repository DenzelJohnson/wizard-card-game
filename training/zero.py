"""Iterative visit-policy and match-value fitting from four-seat self-play."""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

ROOT = Path(__file__).resolve().parents[1]
LAYERS = ("state", "action", "policy", "value")
WIDTH = 197


class Residual(nn.Module):
    def __init__(self):
        super().__init__()
        self.state = nn.Linear(52, 24)
        self.action = nn.Linear(24 + 16 + 1, 24)
        self.policy = nn.Linear(24, 1)
        self.value = nn.Linear(24, 1)
        for layer in (self.policy, self.value):
            nn.init.zeros_(layer.weight)
            nn.init.zeros_(layer.bias)

    def forward(self, x):
        hidden = self.state(x[:, :52]).tanh()
        actions = x[:, 52:180].reshape(-1, 8, 16)
        prior = x[:, 180:188]
        mask = prior > -99
        h = torch.cat((hidden[:, None, :].expand(-1, 8, -1), actions, prior.unsqueeze(2)), dim=2)
        logits = self.policy(self.action(h).tanh()).squeeze(2) + prior
        return logits.masked_fill(~mask, -1e5), self.value(hidden).squeeze(1) + x[:, 51]

    def export(self):
        return {
            k: {"w": getattr(self, k).weight.tolist(), "b": getattr(self, k).bias.tolist()}
            for k in LAYERS
        }

    def load_export(self, path):
        data = json.loads(path.read_text())
        for k in LAYERS:
            getattr(self, k).load_state_dict(
                {"weight": torch.tensor(data[k]["w"]), "bias": torch.tensor(data[k]["b"])}
            )


def losses(net, x):
    policy, value = net(x)
    p = -(x[:, 188:196] * policy.log_softmax(1)).sum(1).mean()
    v = F.binary_cross_entropy_with_logits(value, x[:, 196])
    return p, v


@torch.no_grad()
def validation(net, rows):
    p, v = losses(net, rows)
    logits, value = net(rows)
    return {
        "visit_cross_entropy": float(p),
        "value_bce": float(v),
        "value_mse": float((value.sigmoid() - rows[:, -1]).square().mean()),
        "visit_top_agreement": float(
            (logits.argmax(1) == rows[:, 188:196].argmax(1)).float().mean()
        ),
    }


def generate(net, source, seed, games, budget, path):
    args = [
        "node",
        "--experimental-strip-types",
        str(ROOT / "training/zero-games.mjs"),
        str(path),
        str(source),
        str(seed),
        str(games),
        str(budget),
    ]
    result = json.loads(subprocess.check_output(args, text=True))
    rows = torch.from_numpy(np.fromfile(path, dtype=np.float32).reshape(-1, WIDTH))
    assert rows.shape[0] == result["rows"]
    assert torch.isfinite(rows).all()
    assert torch.allclose(rows[:, 188:196].sum(1), torch.ones(len(rows)))
    assert (rows[:, 188:196][rows[:, 180:188] < -99] == 0).all()
    # Compare the exported TypeScript policy and value against PyTorch
    # before using any generated training targets.
    with torch.no_grad():
        for sample in result.pop("samples"):
            logits, value = net(rows[sample["row"]].unsqueeze(0))
            np.testing.assert_allclose(
                logits[0, : len(sample["logits"])].numpy(), sample["logits"], atol=1e-5
            )
            np.testing.assert_allclose(value.sigmoid().item(), sample["value"], atol=1e-5)
    path.unlink()
    return rows, result


def iteration(i, work, out, train, valid, budget, epochs):
    seed = 7000000 + 10000 * i
    torch.manual_seed(seed)
    net = Residual()
    source = out / f"zero-{i - 1}.json" if i > 1 else "initial"
    dest = out / f"zero-{i}.json"
    if dest.exists():
        raise FileExistsError(dest)
    if i > 1:
        net.load_export(source)
    rows, game_stats = generate(net, source, seed, train, budget, work / f"train-{i}.bin")
    holdout, val_stats = generate(net, source, seed + 5000, valid, budget, work / f"val-{i}.bin")
    summary = {
        "generation": i,
        "self_play": game_stats,
        "validation": val_stats,
        "before": validation(net, holdout),
        "epochs": epochs,
        "parameters": sum(p.numel() for p in net.parameters()),
    }
    opt = torch.optim.AdamW(net.parameters(), lr=0.003)
    for _ in range(epochs):
        for idx in torch.randperm(len(rows)).split(1024):
            p, v = losses(net, rows[idx])
            opt.zero_grad()
            (p + v).backward()
            nn.utils.clip_grad_norm_(net.parameters(), 1.0)
            opt.step()
    summary["after"] = validation(net, holdout)
    with dest.open("x") as f:
        json.dump(net.export(), f, separators=(",", ":"), allow_nan=False)
        f.write("\n")
    summary["sha256"] = hashlib.sha256(dest.read_bytes()).hexdigest()
    net.load_export(dest)
    generate(net, dest, seed + 8000, 2, budget, work / f"parity-{i}.bin")
    return summary


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--work", type=Path, required=True)
    ap.add_argument("--weights", type=Path, required=True)
    ap.add_argument("--reports", type=Path, required=True)
    ap.add_argument("--start", type=int, default=1)
    ap.add_argument("--end", type=int, default=3)
    ap.add_argument("--games", type=int, default=1536)
    ap.add_argument("--validation", type=int, default=128)
    ap.add_argument("--budget", type=int, default=12)
    ap.add_argument("--epochs", type=int, default=5)
    a = ap.parse_args()
    if min(a.games, a.validation, a.budget, a.epochs, a.start) < 1 or a.start > a.end:
        ap.error("invalid schedule")
    for d in (a.work, a.weights, a.reports):
        d.mkdir(parents=True, exist_ok=True)
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    for i in range(a.start, a.end + 1):
        report = iteration(i, a.work, a.weights, a.games, a.validation, a.budget, a.epochs)
        print(json.dumps(report), flush=True)
        with (a.reports / f"zero-{i}.json").open("x") as f:
            json.dump(report, f, indent=2)
            f.write("\n")


if __name__ == "__main__":
    main()
