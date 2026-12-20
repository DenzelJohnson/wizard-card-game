"""Fit separate Hiruzen vs Darwin and Hiruzen vs Darwin II selectors."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import torch

from .selector import STRIDE, fit, normalized, paired, predict

START = 34_000_000
SHARD = 1024
MODELS = ("kakashi", "kakashi-2")


def collect(root):
    manifest, loaded = [], []
    for i in range(4):
        seed = START + SHARD * i
        prefix = root / str(seed)
        raw = prefix.with_suffix(".bin").read_bytes()
        info = json.loads(prefix.with_suffix(".json").read_text())
        rows = np.frombuffer(raw, "<f4").reshape(-1, STRIDE).astype(float)
        if (
            info["start"] != seed
            or info["games"] != SHARD
            or info["samples"] != 64
            or info["width"] != STRIDE
            or not np.isfinite(rows).all()
            or not np.all(np.isin(rows[:, 1], [0, 1]))
            or not np.all((rows[:, 0] >= 0) & (rows[:, 0] < SHARD))
            or not np.all(rows[:, 0] == np.floor(rows[:, 0]))
            or info["rows"] != [int(sum(rows[:, 1] == j)) for j in range(2)]
            or not max(info["rows"]) <= info["checks"] <= min(len(rows), info["decisions"])
        ):
            raise ValueError(f"Incomplete or inconsistent data at {seed}")
        rows[:, 0] += i * SHARD
        loaded.append(rows)
        manifest.append({**info, "sha256": hashlib.sha256(raw).hexdigest()})
    return np.concatenate(loaded), manifest


def train(data, index):
    rows = data[data[:, 1] == index]
    game = rows[:, 0]
    train, dev, test = rows[game < 3072], rows[(game >= 3072) & (game < 3584)], rows[game >= 3584]
    net, validation = fit(train, dev)
    forecast = predict(net["nets"], normalized(test, net))
    select = forecast > 0
    chosen = np.where(select, test[:, 5], test[:, 3])
    parity = np.arange(min(3, len(test)))
    metrics = {
        "rows": [len(train), len(dev), len(test)],
        "validation": validation,
        "selected": net["kind"],
        "holdout": {
            "chose_darwin": int(select.sum()),
            "chose_hiruzen": int((~select).sum()),
            "by_phase": {
                phase: {
                    "chose_hiruzen": int(((test[:, col] == 1) & ~select).sum()),
                    "chose_darwin": int(((test[:, col] == 1) & select).sum()),
                }
                for phase, col in [("bid", 7), ("play", 8)]
            },
            "vs_hiruzen": paired(chosen - test[:, 3], test[:, 0]),
            "vs_darwin": paired(chosen - test[:, 5], test[:, 0]),
            "features": test[parity, 6:].tolist(),
            "predictions": forecast[parity].tolist(),
        },
    }
    return net, metrics


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("directory", type=Path)
    args = ap.parse_args()
    torch.set_num_threads(1)
    data, shards = collect(args.directory)
    weights, results = {}, {}
    for i, model in enumerate(MODELS):
        weights[model], results[model] = train(data, i)
        r = results[model]
        print(model, r["selected"], r["rows"], r["holdout"]["chose_darwin"], "Darwin choices")
    raw = (json.dumps(weights, separators=(",", ":"), allow_nan=False) + "\n").encode()
    Path("research/weights/kakashi.json").write_bytes(raw)
    report = {
        "shards": shards,
        "models": results,
        "weights_sha256": hashlib.sha256(raw).hexdigest(),
    }
    Path("reports/phase17-training.json").write_text(
        json.dumps(report, indent=2, allow_nan=False) + "\n"
    )


if __name__ == "__main__":
    main()
