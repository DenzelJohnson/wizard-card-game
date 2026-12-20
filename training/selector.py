"""Fit the difference between two legal moves on independent match splits."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn

START = 9_100_000
SHARD = 2_048
WIDTH = 97
STRIDE = 6 + WIDTH
PHASES = ("trump", "bid", "play")


def load(directory):
    rows = []
    manifest = []
    for start in range(START, START + 4 * SHARD, SHARD):
        path = directory / f"{start}.bin"
        with path.open("rb") as f:
            spec = json.loads(f.readline())
            data = np.fromfile(f, np.float32).reshape(-1, STRIDE)
        verified = json.loads((directory / f"{start}.log").read_text().splitlines()[-1])
        if (
            spec["start"] != start
            or spec["games"] != SHARD
            or spec["width"] != WIDTH
            or spec["samples"] != 64
            or len(data) != verified["rows"]
            or verified["games"] != SHARD
            or verified["start"] != start
            or not np.isfinite(data).all()
            or data[:, 0].min() < start
            or data[:, 0].max() >= start + SHARD
        ):
            raise ValueError(f"Incomplete or incorrect shard {path}")
        manifest.append(
            {**spec, **verified, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
        )
        rows.append(data)
    return np.concatenate(rows).astype(float), manifest


def split(data):
    ids = data[:, 0] - START
    if np.any((ids < 0) | (ids >= 4 * SHARD)):
        raise ValueError("out of range game")
    return (data[ids < 6144], data[(ids >= 6144) & (ids < 7168)], data[ids >= 7168])


def layer(module):
    return [module.weight.detach().tolist(), module.bias.detach().tolist()]


def predict(networks, x):
    predictions = []
    for net in networks:
        y = x
        for i, (w, b) in enumerate(net):
            y = y @ np.asarray(w).T + b
            if i < len(net) - 1:
                y = np.tanh(y)
        predictions.append(y[:, 0])
    return np.mean(predictions, axis=0)


def normalized(data, model):
    return np.clip((data[:, 6:] - model["mean"]) / model["scale"], -5, 5)


def labels(rows):
    # Positive when changing the action from Ensemble to the hybrid improves
    # the continuation forecast. No action that wasn't proposed is selectable.
    return (rows[:, 5] - rows[:, 3]) / 40


def fit(rows, dev, epochs=(2, 5, 10), seeds=(21, 37, 52)):
    model = {
        "mean": rows[:, 6:].mean(0).tolist(),
        "scale": np.maximum(0.1, rows[:, 6:].std(0)).tolist(),
    }
    x = normalized(rows, model)
    y = labels(rows)
    design = np.column_stack([x, np.ones(len(x))])
    penalty = np.eye(design.shape[1]) * 256
    penalty[-1, -1] = 0
    coef = np.linalg.solve(design.T @ design + penalty, design.T @ y)
    candidates = {"ridge": [[[[coef[:-1].tolist()], [float(coef[-1])]]]]}
    xt = torch.tensor(x, dtype=torch.float32)
    yt = torch.tensor(y, dtype=torch.float32)
    for seed in seeds:
        torch.manual_seed(seed)
        net = nn.Sequential(
            nn.Linear(WIDTH, 32), nn.Tanh(), nn.Linear(32, 16), nn.Tanh(), nn.Linear(16, 1)
        )
        opt = torch.optim.AdamW(net.parameters(), lr=0.002, weight_decay=0.01)
        for epoch in range(1, max(epochs) + 1):
            for idx in torch.randperm(len(xt)).split(512):
                pred = net(xt[idx]).flatten()
                loss = (pred - yt[idx]).square().mean()
                opt.zero_grad()
                loss.backward()
                nn.utils.clip_grad_norm_(net.parameters(), 1, error_if_nonfinite=True)
                opt.step()
            if epoch in epochs:
                candidates.setdefault(f"mlp-{epoch}", []).append([layer(net[i]) for i in (0, 2, 4)])
    scores = {}
    z = normalized(dev, model)
    for name, nets in candidates.items():
        pred = predict(nets, z)
        scores[name] = float(np.where(pred > 0, dev[:, 5], dev[:, 3]).mean())
    name = max(scores, key=scores.get)
    return {**model, "kind": name, "nets": candidates[name]}, scores


def paired(delta, game):
    # Ratio estimator over decisions, with deal-clustered standard error.
    _, ids = np.unique(game, return_inverse=True)
    mu = delta.mean()
    centered = np.bincount(ids, weights=delta - mu)
    n = len(centered)
    se = np.sqrt((centered @ centered) * n / (n - 1)) / len(delta)
    return {"gap": float(mu), "ci95": [float(mu - 1.96 * se), float(mu + 1.96 * se)]}


def evaluate(rows, model):
    forecasts = predict(model["nets"], normalized(rows, model))
    selected = forecasts > 0
    phases = rows[:, 6:9].argmax(1)
    hybrid = phases == 2
    selectors = {
        "ensemble": np.zeros(len(rows), bool),
        "league-hybrid-dqn": np.ones(len(rows), bool),
        "opponent-adaptive": rows[:, 1].astype(bool),
        "ensemble-bid": hybrid,
        "hybrid-bid": ~hybrid,
        "move-selector": selected,
    }
    scores = np.where(selected, rows[:, 5], rows[:, 3])
    results = {}
    for name, pick in selectors.items():
        values = np.where(pick, rows[:, 5], rows[:, 3])
        results[name] = {
            "mean_forecast": float(values.mean()),
            "mean_points": float(np.where(pick, rows[:, 4], rows[:, 2]).mean()),
            "selector_minus_policy": paired(scores - values, rows[:, 0]),
        }
    phases_summary = {}
    for k, name in enumerate(PHASES):
        mask = phases == k
        phases_summary[name] = {
            "decisions": int(mask.sum()),
            "hybrid_rate": float(selected[mask].mean()),
            "hybrid_minus_ensemble": paired((rows[:, 5] - rows[:, 3])[mask], rows[mask, 0]),
            "selector_minus_ensemble": paired((scores - rows[:, 3])[mask], rows[mask, 0]),
        }
    return {"policies": results, "by_phase": phases_summary, "hybrid_rate": float(selected.mean())}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("directory", type=Path)
    ap.add_argument("weights", type=Path)
    ap.add_argument("report", type=Path)
    args = ap.parse_args()
    if args.weights.exists() or args.report.exists():
        ap.error("choose new output paths")
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    rows, manifest = load(args.directory)
    train, dev, test = split(rows)
    model, validation = fit(train, dev)
    report = {
        "shards": manifest,
        "rows": [len(r) for r in (train, dev, test)],
        "games": [6144, 1024, 1024],
        "validation": validation,
        "selected": model["kind"],
        "holdout": evaluate(test, model),
    }
    # Save one public feature vector per phase for offline runtime parity.
    inputs = np.vstack([test[test[:, 6 + i] == 1][0] for i in range(3)])
    report["parity"] = {
        "features": inputs[:, 6:].tolist(),
        "forecast": predict(model["nets"], normalized(inputs, model)).tolist(),
    }
    with args.weights.open("x") as out:
        json.dump(model, out, separators=(",", ":"), allow_nan=False)
        out.write("\n")
    report["sha256"] = hashlib.sha256(args.weights.read_bytes()).hexdigest()
    with args.report.open("x") as out:
        json.dump(report, out, indent=2, allow_nan=False)
        out.write("\n")
    print("Decisions", report["rows"], "validation", validation, "selected", model["kind"])
    print(report["holdout"]["policies"])


if __name__ == "__main__":
    main()
