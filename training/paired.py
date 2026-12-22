"""Optimize paired final-match payoffs without observing any evaluation matches."""

import json
import sys
from pathlib import Path

import numpy as np
import torch
from torch.nn import functional as F
from torch.nn.utils import parameters_to_vector

from .summit_distill import model

ROOT = Path("research/weights")
BOUNDARIES = (24576, 28672, 32768)


def rows(root, phase):
    arrays = []
    for k in range(4):
        a = np.memmap(root / f"{k}.bin", dtype="<f4", mode="r").reshape(-1, 196)
        subset = a[a[:, 177] == (phase == "bid")]
        if not np.array_equal(np.unique(subset[:, 178]), np.arange(k * 8192, (k + 1) * 8192)):
            raise ValueError("Missing practice game")
        if not np.all((subset[:, 176] >= 2) & (subset[:, 176] <= 8)):
            raise ValueError("Invalid legal action count")
        arrays.append(subset)
    x = torch.from_numpy(np.concatenate(arrays))
    if phase == "bid" and not torch.all(torch.bincount(x[:, 178].long()) == 12):
        raise ValueError("Expected twelve multi-card bids per game")
    return x.tensor_split([int((x[:, 178] < end).sum()) for end in BOUNDARIES[:2]])


def logits(net, x):
    features = torch.cat(
        [x[:, None, :48].expand(-1, 8, -1), x[:, 48:176].reshape(-1, 8, 16)], dim=2
    )
    scores = net(features).squeeze(-1)
    return scores.masked_fill(torch.arange(8) >= x[:, 176:177], -1e8)


def payoff(x):
    # A split win is the main outcome. The point margin supplies a smoother
    # training signal on deals where none of our options changes the winner.
    return x[:, 188:196] * 0.6 + x[:, 180:188] * (0.4 / 160)


@torch.no_grad()
def evaluate(net, x):
    choices = torch.cat([logits(net, part).argmax(1) for part in x.split(4096)])
    i = torch.arange(len(x))
    return torch.stack([choices, x[i, 180 + choices], x[i, 188 + choices],
                        payoff(x)[i, choices]], dim=1)


def measure(net, base, test):
    a, b = evaluate(base, test), evaluate(net, test)
    game = test[:, 178].long() - BOUNDARIES[1]
    counts = torch.bincount(game)
    report = {"changes": int((a[:, 0] != b[:, 0]).sum())}
    for j, key in enumerate(["margin", "first", "utility"], 1):
        d = b[:, j] - a[:, j]
        # Cluster the difference by the full practice match.
        centered = torch.bincount(game, weights=d - d.mean(), minlength=len(counts))
        radius = 1.96 * centered.std().item() * len(counts) ** 0.5 / len(d)
        report[key] = {
            "baseline": a[:, j].mean().item(),
            "trained": b[:, j].mean().item(),
            "delta": d.mean().item(),
            "ci95": [d.mean().item() - radius, d.mean().item() + radius],
        }
    return report


def fit(root, phase, initial):
    train, valid, test = rows(root, phase)
    base, net = model(initial), model(initial)
    opt = torch.optim.AdamW(net.parameters(), lr=0.0025, weight_decay=0.005)
    with torch.no_grad():
        prior = torch.cat([F.log_softmax(logits(base, x) / 1.7, 1) for x in train.split(4096)])
        benchmark = evaluate(base, valid)
    best, epoch, weights = 0, 0, initial
    for e in range(1, 17):
        for ids in torch.randperm(len(train)).split(2048):
            x = train[ids]
            logp = F.log_softmax(logits(net, x) / 1.7, 1)
            # All alternatives were replayed on the identical deal. Optimize
            # within-row differences, regularizing toward the original player.
            advantage = payoff(x)
            advantage -= (prior[ids].exp() * advantage).sum(1, keepdim=True)
            loss = (logp.exp() * (0.006 * (logp - prior[ids]) - advantage)).sum(1).mean()
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(), 1.)
            opt.step()
        delta = (evaluate(net, valid)[:, 3] - benchmark[:, 3]).mean().item()
        if delta > best:
            best, epoch, weights = delta, e, parameters_to_vector(net.parameters()).tolist()
        print(phase, e, delta, best, flush=True)
    report = {
        "decisions": [len(train), len(valid), len(test)],
        "legal_actions": int(sum(x[:, 176].sum() for x in [train, valid, test])),
        "epoch": epoch,
        "validation_gain": best,
        "test": measure(model(weights), base, test),
    }
    return weights, report


def main(root):
    torch.set_num_threads(1)
    torch.manual_seed(9143)
    stats = {"games": [24576, 4096, 4096]}
    weights = {}
    for phase, initial in [
        ("play", json.loads((ROOT / "ascent.json").read_text())),
        ("bid", json.loads(Path("src/ai/engine/ppo-actor.json").read_text())["bid"]),
    ]:
        weights[phase], stats[phase] = fit(root, phase, initial)
        print(stats[phase], flush=True)
    (root / "paired.json").write_text(json.dumps(weights, separators=(",", ":")) + "\n")
    (root / "training.json").write_text(json.dumps(stats, indent=2) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
