"""Train three separate decision models on matched continuation returns."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn

ROOT = Path(__file__).resolve().parents[1]
WEIGHTS = ROOT / "research" / "weights"
FIRST = 18_000_000
SHARD = 768
COLUMNS = 184
WIDTH = 82
VOTES = 75


def replay(directory):
    parts, manifest = [], []
    for index in range(8):
        start = FIRST + index * SHARD
        path = directory / f"{start}.bin"
        spec = json.loads(path.with_suffix(".log").read_text().splitlines()[-1])
        rows = np.fromfile(path, np.float32).reshape(-1, COLUMNS)
        if (
            spec["start"] != start
            or spec["games"] != SHARD
            or spec["width"] != COLUMNS
            or spec["checked"] != spec["decisions"]
            or spec["rows"] != len(rows)
            or not np.isfinite(rows).all()
            or rows[:, 5].sum() != spec["checked"]
            or not np.array_equal(np.unique(rows[:, 0]), np.arange(SHARD))
        ):
            raise ValueError("replay mismatch")
        rows[:, 0] += index * SHARD
        parts.append(rows)
        manifest.append({**spec, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()})
    return np.concatenate(parts), manifest


def segments(data):
    idx = np.r_[0, np.flatnonzero(np.any(np.diff(data[:, :2], axis=0), axis=1)) + 1]
    counts = np.diff(np.r_[idx, len(data)])
    if not (
        np.all((counts >= 2) & (counts <= 7)) and np.all(np.add.reduceat(data[:, 5], idx) == 1)
    ):
        raise ValueError("each decision needs a unique observed action and alternatives")
    return idx, counts


def chosen(scores, starts):
    best = np.maximum.reduceat(scores, starts)
    hits = scores == np.repeat(best, np.diff(np.r_[starts, len(scores)]))
    return np.minimum.reduceat(np.where(hits, np.arange(len(scores)), len(scores)), starts)


def net(width):
    return nn.Sequential(
        nn.Linear(width, 48), nn.Tanh(), nn.Linear(48, 16), nn.Tanh(), nn.Linear(16, 1)
    )


def export(model):
    return [[model[i].weight.detach().tolist(), model[i].bias.detach().tolist()] for i in (0, 2, 4)]


def restore(spec):
    model = net(len(spec["mean"]))
    with torch.no_grad():
        for i, (weights, bias) in zip((0, 2, 4), spec["nets"][0]):
            model[i].weight.copy_(torch.tensor(weights))
            model[i].bias.copy_(torch.tensor(bias))
    return model


def normalize(x, spec):
    return torch.from_numpy(
        np.clip(
            (x - np.asarray(spec["mean"], np.float32)) / np.asarray(spec["scale"], np.float32),
            -5,
            5,
        ).astype(np.float32)
    )


def fit(rows, design, train_lo, train_hi, dev_hi, seed):
    torch.manual_seed(seed)
    a, b, c = np.searchsorted(rows[:, 0], [train_lo, train_hi, dev_hi])
    train = design[a:b]
    spec = {
        "mean": train.mean(0, dtype=float).tolist(),
        "scale": np.maximum(0.05, train.std(0, dtype=float)).tolist(),
    }
    x = normalize(design[a:c], spec)
    idx, counts = segments(rows[a:b])
    values = rows[a:b, 4]
    target = (values - np.repeat(np.add.reduceat(values, idx) / counts, counts)) / 40
    y = torch.tensor(target, dtype=torch.float32)
    model = net(design.shape[1])
    opt = torch.optim.AdamW(model.parameters(), lr=0.002)
    dev = rows[b:c]
    groups, _ = segments(dev)
    validation = {}
    for epoch in range(1, 11):
        model.train()
        for ids in torch.randperm(len(y)).split(512):
            loss = (model(x[ids]).flatten() - y[ids]).square().mean()
            opt.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1, error_if_nonfinite=True)
            opt.step()
        if epoch in (2, 5, 10):
            with torch.no_grad():
                pred = model(x[b - a :]).flatten().numpy()
            metric = float(dev[chosen(pred, groups), 4].mean())
            if not validation or metric > max(validation.values()):
                spec.update(epoch=epoch, nets=[export(model)])
            validation[epoch] = metric
    return spec, validation


def predict(spec, x):
    with torch.no_grad():
        return restore(spec)(normalize(x, spec)).flatten().numpy()


def train(directory):
    torch.set_num_threads(2)
    rows, manifest = replay(directory)
    stats = {
        "shards": manifest,
        "decisions": sum(s["checked"] for s in manifest),
        "proposals": len(rows),
        "splits": [3584, 512, 1280, 256, 512],
        "validation": {},
        "heldout": {},
    }
    x = rows[:, 6:]
    inputs = {"darwin": x[:, :WIDTH], "doomsday": np.column_stack([x[:, :3], x[:, VOTES:]])}
    models = {}
    preds = {}
    for i, key in enumerate(inputs):
        models[key], stats["validation"][key] = fit(rows, inputs[key], 0, 3584, 4096, 43 + i)
        preds[key] = predict(models[key], inputs[key])
    # Only the next independent slice trains the combined model.
    fusion = np.column_stack([x, preds["darwin"], preds["doomsday"]])
    models["amazo"], stats["validation"]["amazo"] = fit(rows, fusion, 4096, 5376, 5632, 45)
    preds["amazo"] = predict(models["amazo"], fusion)
    test = rows[:, 0] >= 5632
    held = rows[test]
    starts, _ = segments(held)
    orig = chosen(x[test, VOTES + 2], starts)
    stats["test_decisions"] = len(starts)
    for name, pred in preds.items():
        actions = chosen(pred[test], starts)
        stats["heldout"][name] = {
            "epoch": models[name]["epoch"],
            "changed_vs_darwin": int(np.sum(actions != orig)),
            "forecast_delta_vs_darwin": float((held[actions, 4] - held[orig, 4]).mean()),
        }
    path = WEIGHTS / "amazo.json"
    path.write_text(json.dumps(models, separators=(",", ":"), allow_nan=False) + "\n")
    stats["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
    (ROOT / "reports/phase13-training.json").write_text(json.dumps(stats, indent=2) + "\n")
    print(stats["decisions"], stats["proposals"], stats["heldout"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    train(parser.parse_args().directory)
