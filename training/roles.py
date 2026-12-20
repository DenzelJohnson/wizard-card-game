"""Fit an independent counterfactual action-value network for each Wizard role."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn

from .selector import layer, paired, predict

START, SHARD, WIDTH = 10_100_000, 2048, 71
PHASES = ("trump", "bid", "play")
EPOCHS = (2, 5, 9)


def datasets(directory):
    shards, manifest = [], []
    for start in range(START, START + 8192, SHARD):
        p = directory / f"{start}.bin"
        spec = json.loads(p.with_suffix(".log").read_text().splitlines()[-1])
        rows = np.memmap(p, dtype=np.float32, mode="r").reshape(-1, WIDTH + 6)
        if (
            spec["start"] != start
            or spec["games"] != SHARD
            or spec["width"] != WIDTH
            or spec["rows"] != len(rows)
            or spec["verified"] + 4 * SHARD != sum(spec["decisions"])
            or not np.array_equal(np.unique(rows[:, 0]), np.arange(start, start + SHARD))
            or not np.isfinite(rows).all()
        ):
            raise ValueError(f"Invalid shard {p}")
        with p.open("rb") as source:
            spec["sha256"] = hashlib.file_digest(source, "sha256").hexdigest()
        manifest.append(spec)
        shards.append(rows)
    return shards, manifest


def groups(data):
    starts = np.flatnonzero(np.r_[True, np.any(data[1:, :2] != data[:-1, :2], axis=1)])
    counts = np.diff(np.r_[starts, len(data)])
    if (
        counts.min() < 2
        or counts.max() > 8
        or not np.all(np.add.reduceat(data[:, -1], starts) == 1)
    ):
        raise ValueError("Invalid legal moves or reference action")
    return starts, counts


def targets(data):
    starts, counts = groups(data)
    values = data[:, 5]
    means = np.add.reduceat(values, starts) / counts
    return (values - np.repeat(means, counts)) / 40


def selected(data, pred):
    starts, counts = groups(data)
    scores = np.full((len(starts), 8), -np.inf)
    scores[np.arange(8) < counts[:, None]] = pred
    return starts + scores.argmax(1)


def norm(data, fit):
    return np.clip((data[:, 6:] - np.asarray(fit["mean"])) / np.asarray(fit["scale"]), -5, 5)


def fit_role(train, dev):
    fit = {
        "mean": train[:, 6:].mean(0, dtype=float).tolist(),
        "scale": np.maximum(0.1, train[:, 6:].std(0, dtype=float)).tolist(),
    }
    x = torch.tensor(norm(train, fit), dtype=torch.float32)
    y = torch.tensor(targets(train), dtype=torch.float32)
    models = {e: [] for e in EPOCHS}
    for seed in (91, 92):
        torch.manual_seed(seed)
        net = nn.Sequential(
            nn.Linear(WIDTH, 32), nn.Tanh(), nn.Linear(32, 16), nn.Tanh(), nn.Linear(16, 1)
        )
        opt = torch.optim.AdamW(net.parameters(), lr=0.002, weight_decay=0.01)
        for epoch in range(1, max(EPOCHS) + 1):
            for idx in torch.randperm(len(x)).split(1024):
                err = net(x[idx]).flatten() - y[idx]
                loss = err.square().mean()
                opt.zero_grad()
                loss.backward()
                nn.utils.clip_grad_norm_(net.parameters(), 1, error_if_nonfinite=True)
                opt.step()
            if epoch in models:
                models[epoch].append([layer(net[i]) for i in (0, 2, 4)])
    metrics = {}
    z = norm(dev, fit)
    for epoch, nets in models.items():
        pick = selected(dev, predict(nets, z))
        metrics[epoch] = float(dev[pick, 5].mean(dtype=float))
    best = max(metrics, key=metrics.get)
    return {**fit, "epoch": best, "nets": models[best]}, metrics


def evaluate(test, fit):
    pred = predict(fit["nets"], norm(test, fit))
    pick = selected(test, pred)
    base = np.flatnonzero(test[:, -1])
    changed = pick != base
    starts, counts = groups(test)
    idx = np.flatnonzero(changed)[0] if changed.any() else 0
    example = slice(starts[idx], starts[idx] + counts[idx])
    return {
        "changes": int(changed.sum()),
        "decisions": len(pick),
        "forecast_gain": paired(test[pick, 5].astype(float) - test[base, 5], test[pick, 0]),
        "point_gain": paired(test[pick, 4].astype(float) - test[base, 4], test[pick, 0]),
        "parity": {"features": test[example, 6:].tolist(), "values": pred[example].tolist()},
    }


def train_role(shards, phase, expected):
    data = np.concatenate([s[s[:, 2] == phase] for s in shards])
    ids = data[:, 0] - START
    train, dev, test = data[ids < 6144], data[(ids >= 6144) & (ids < 7168)], data[ids >= 7168]
    counts = [len(groups(x)[0]) for x in (train, dev, test)]
    if sum(counts) != expected:
        raise ValueError("Lost decisions")
    fit, metrics = fit_role(train, dev)
    return fit, {
        "counts": counts,
        "actions": len(data),
        "selected": fit["epoch"],
        "validation": metrics,
        "holdout": evaluate(test, fit),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("weights", type=Path)
    parser.add_argument("report", type=Path)
    args = parser.parse_args()
    if args.weights.exists() or args.report.exists():
        parser.error("choose new paths")
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    shards, manifest = datasets(args.directory)
    report = {"games": [6144, 1024, 1024], "shards": manifest, "roles": {}}
    weights = {}
    for i, name in enumerate(PHASES):
        fit, stats = train_role(shards, i, sum(s["decisions"][i] for s in manifest))
        weights[name] = fit
        report["roles"][name] = stats
        print(
            name, stats["counts"], stats["selected"], stats["holdout"]["forecast_gain"], flush=True
        )
    with args.weights.open("x") as f:
        json.dump(weights, f, allow_nan=False, separators=(",", ":"))
        f.write("\n")
    report["sha256"] = hashlib.sha256(args.weights.read_bytes()).hexdigest()
    with args.report.open("x") as f:
        json.dump(report, f, allow_nan=False, indent=2)
        f.write("\n")


if __name__ == "__main__":
    main()
