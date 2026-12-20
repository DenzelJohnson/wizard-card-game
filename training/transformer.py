"""Distill legal search decisions and predict the acting player's final win share."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import subprocess
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

ROOT = Path(__file__).resolve().parents[1]
PHASES = ("trump", "bid", "play")
WIDTH, HEADS, HIDDEN = 32, 2, 64


class Transformer(nn.Module):
    """One self-attention block. Only the value and option tokens need outputs."""

    def __init__(self, spec):
        super().__init__()
        self.spec = spec
        self.state = nn.Linear(spec["state"], WIDTH)
        self.option = nn.Linear(spec["option"], WIDTH)
        self.event = nn.Linear(spec["event"], WIDTH)
        self.query = nn.Linear(WIDTH, WIDTH)
        self.key = nn.Linear(WIDTH, WIDTH, bias=False)
        self.value = nn.Linear(WIDTH, WIDTH)
        self.out = nn.Linear(WIDTH, WIDTH)
        self.norm1 = nn.LayerNorm(WIDTH)
        self.up = nn.Linear(WIDTH, HIDDEN)
        self.down = nn.Linear(HIDDEN, WIDTH)
        self.norm2 = nn.LayerNorm(WIDTH)
        self.policy = nn.Linear(WIDTH, 1, bias=False)
        self.win = nn.Linear(WIDTH, 1)

    def forward(self, rows, moves, ablate=False):
        s = self.spec
        start = 5 + s["state"]
        end = start + s["moves"] * s["option"]
        batch = rows.size(0)
        state = self.state(rows[:, 5:start]).unsqueeze(1)
        options = rows[:, start : start + moves * s["option"]].reshape(batch, moves, -1)
        memory = rows[:, end:].reshape(batch, s["slots"], -1)
        # Batch together equal-sized legal sets, so no padded action ever enters
        # the softmax. Hidden or future events aren't included in the sequence.
        tokens = torch.cat([state, state + self.option(options)], dim=1)
        sequence = torch.cat([tokens, self.event(memory)], dim=1)
        valid = torch.arange(s["slots"]) < rows[:, 1:2]
        if ablate:
            valid &= memory[:, :, 38] == 0  # remove completed public tricks
        mask = F.pad(valid, (moves + 1, 0), value=True)

        def heads(x):
            return x.reshape(batch, -1, HEADS, WIDTH // HEADS).transpose(1, 2)

        result = F.scaled_dot_product_attention(
            heads(self.query(tokens)),
            heads(self.key(sequence)),
            heads(self.value(sequence)),
            attn_mask=mask[:, None, None, :],
        )
        attention = result.transpose(1, 2).reshape_as(tokens)
        y = self.norm1(tokens + self.out(attention))
        z = self.norm2(y + self.down(F.relu(self.up(y))))
        return self.policy(z[:, 1:]).squeeze(-1), self.win(z[:, 0]).squeeze(-1)

    def export(self, path):
        weights = {name: tensor.flatten().tolist() for name, tensor in self.state_dict().items()}
        packed = {"width": WIDTH, "heads": HEADS, "hidden": HIDDEN, "weights": weights}
        path.write_text(json.dumps(packed, separators=(",", ":"), allow_nan=False) + "\n")


class Dataset:
    def __init__(self, path):
        ids = set()
        count = 0
        with path.open() as f:
            for line in f:
                game = json.loads(line)
                if game["id"] in ids:
                    raise ValueError(f"Duplicate game in {path}")
                ids.add(game["id"])
                count += len(game["actions"])
        if not ids:
            raise ValueError(f"No games in {path}")
        self.ids = ids
        with subprocess.Popen(
            ["node", "training/transformer-encode.mjs", str(path.resolve())],
            cwd=ROOT,
            stdout=subprocess.PIPE,
        ) as p:
            self.spec = json.loads(p.stdout.readline())
            rows = np.empty((count, self.spec["stride"]), dtype="<f2")
            if p.stdout.readinto(rows) != rows.nbytes or p.stdout.read(1) or p.wait():
                raise RuntimeError("Invalid feature stream")
        self.rows = torch.from_numpy(rows)
        self.groups = {
            n: torch.where(self.rows[:, 0] == n)[0] for n in range(1, self.spec["moves"] + 1)
        }
        self.summary = {
            "first": min(ids),
            "last": max(ids),
            "games": len(ids),
            "rows": count,
            "voluntary": count - self.groups[1].numel(),
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        }

    def batches(self, batch_size, shuffle=False):
        batches = []
        for moves, indices in self.groups.items():
            if not len(indices):
                continue
            if shuffle:
                indices = indices[torch.randperm(len(indices))]
            batches.extend((moves, chunk) for chunk in indices.split(batch_size))
        order = torch.randperm(len(batches)).tolist() if shuffle else range(len(batches))
        for i in order:
            moves, indices = batches[i]
            yield moves, self.rows.index_select(0, indices).float()


@torch.no_grad()
def evaluate(model, data, ablate=False):
    logits_by_phase = {phase: [] for phase in PHASES}
    predictions = []
    for moves, x in data.batches(1024):
        logits, value = model(x, moves, ablate)
        predictions.append(torch.stack([value.sigmoid(), x[:, 4]], dim=1))
        if moves > 1:
            target = x[:, 3].long()
            accuracy = (logits.argmax(-1) == target).float()
            ce = F.cross_entropy(logits, target, reduction="none")
            for i, phase in enumerate(PHASES):
                logits_by_phase[phase].append(torch.stack([accuracy, ce], dim=1)[x[:, 2] == i])

    result = {}
    for phase, chunks in logits_by_phase.items():
        if chunks and len(rows := torch.cat(chunks)):
            result[phase] = {
                "rows": len(rows),
                "agreement": rows[:, 0].mean().item(),
                "cross_entropy": rows[:, 1].mean().item(),
            }
    p, y = torch.cat(predictions).unbind(dim=1)
    bins = []
    for i in range(5):
        ix = (p * 5).long().clamp(max=4) == i
        if ix.any():
            bins.append(
                {
                    "bin": i,
                    "n": int(ix.sum()),
                    "forecast": p[ix].mean().item(),
                    "credit": y[ix].mean().item(),
                }
            )
    result["outcome"] = {
        "mse": (p - y).square().mean().item(),
        "constant_mse": (0.25 - y).square().mean().item(),
        "bins": bins,
    }
    return result


def train(args):
    torch.set_num_threads(args.threads)
    torch.manual_seed(args.seed)
    args.out.mkdir(parents=True, exist_ok=False)
    data, valid = Dataset(args.train), Dataset(args.valid)
    if data.ids & valid.ids:
        raise ValueError("Overlapping training and validation matches")
    model = Transformer(data.spec)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr)
    config = dict(
        vars(args),
        train=data.summary,
        valid=valid.summary,
        parameters=sum(p.numel() for p in model.parameters()),
    )
    del config["out"]
    (args.out / "config.json").write_text(json.dumps(config, indent=2) + "\n")
    print(config, flush=True)
    with (args.out / "progress.jsonl").open("x") as log:
        for epoch in range(args.epochs + 1):
            if epoch:
                lr = args.lr * (
                    0.1 + 0.9 * math.cos(math.pi * (epoch - 1) / (2 * args.epochs)) ** 2
                )
                optimizer.param_groups[0]["lr"] = lr
                for moves, x in data.batches(args.batch, shuffle=True):
                    logits, value = model(x, moves)
                    loss = 0.5 * F.binary_cross_entropy_with_logits(value, x[:, 4])
                    if moves > 1:
                        loss = loss + F.cross_entropy(logits, x[:, 3].long())
                    optimizer.zero_grad(set_to_none=True)
                    loss.backward()
                    nn.utils.clip_grad_norm_(model.parameters(), 1.0, error_if_nonfinite=True)
                    optimizer.step()
            results = dict(epoch=epoch, **evaluate(model, valid))
            if epoch == args.epochs:
                results["without_completed_tricks"] = evaluate(model, valid, ablate=True)
            print(json.dumps(results, allow_nan=False), file=log, flush=True)
            print(
                epoch,
                {
                    k: v.get("agreement", v.get("mse"))
                    for k, v in results.items()
                    if isinstance(v, dict)
                },
                flush=True,
            )
            model.export(args.out / f"transformer-{epoch}.json")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ["train", "valid", "out"]:
        parser.add_argument("--" + key, required=True, type=Path)
    parser.add_argument("--batch", type=int, default=512)
    parser.add_argument("--epochs", type=int, default=8)
    parser.add_argument("--seed", type=int, default=5310)
    parser.add_argument("--threads", type=int, default=1)
    parser.add_argument("--lr", type=float, default=0.003)
    train(parser.parse_args())
