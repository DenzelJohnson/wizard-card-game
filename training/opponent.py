"""Learn opponent style from per-seat public score sheets, with match-disjoint validation."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np


def load(path):
    source = json.loads(path.read_text())
    data = np.array(source.pop("records"), dtype=np.float64)
    if data.shape != (36 * source["count"], 15) or not np.isfinite(data).all():
        raise ValueError("incomplete data")
    return source, data


def logistic(z):
    return 1 / (1 + np.exp(-np.clip(z, -40, 40)))


def fit(rows):
    # Ridge-regularized Newton iterations. The first feature is sqrt(hands),
    # so we learn the evidence for an unremarkable record as well as each event.
    x, y = rows[:, 3:], rows[:, 2]
    w = np.zeros(x.shape[1])
    for _ in range(30):
        p = logistic(x @ w)
        grad = x.T @ (p - y) + 10 * w
        curvature = (x.T * (p * (1 - p))) @ x + 10 * np.eye(len(w))
        change = np.linalg.solve(curvature, grad)
        w -= change
        if np.max(np.abs(change)) < 1e-10:
            break
    return w


def validate(rows, w):
    labels = rows[:, 2]
    pred = logistic(rows[:, 3:] @ w)
    table = pred.reshape(-1, 12, 3).mean(-1)
    truth = labels.reshape(-1, 12, 3).sum(-1)
    return {
        "per_seat_log_loss": float(
            np.mean(np.logaddexp(0, rows[:, 3:] @ w) - labels * (rows[:, 3:] @ w))
        ),
        "balanced_constant_log_loss": float(np.log(2)),
        "per_seat_accuracy": float(np.mean((pred >= 0.5) == labels)),
        "table_majority_accuracy": float(np.mean((table >= 0.5) == (truth >= 2))),
        "by_completed_hands": [
            {
                "hands": i + 1,
                "table_accuracy": float(np.mean((table[:, i] >= 0.5) == (truth[:, i] >= 2))),
                "ensemble_rate_by_strong_seats": [
                    float(np.mean(table[truth[:, i] == k, i] >= 0.5)) for k in range(4)
                ],
            }
            for i in range(12)
        ],
        "switches_per_match": float(
            np.mean(
                np.sum(
                    np.diff(
                        np.column_stack((np.ones(len(table), dtype=bool), table >= 0.5)), axis=1
                    ),
                    axis=1,
                )
            )
        ),
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("data", type=Path)
    ap.add_argument("weights", type=Path)
    ap.add_argument("metrics", type=Path)
    args = ap.parse_args()
    batches = [load(args.data / f"{seed}.json") for seed in (8100000, 8102048, 8200000, 8300000)]
    training = np.vstack([a[1] for a in batches[:2]])
    ids = np.concatenate([r[::36, 0] for _, r in batches])
    if len(np.unique(ids)) != len(ids):
        raise ValueError("repeated match id")
    w = fit(training)
    metrics = {
        "batches": [b[0] for b in batches],
        "training_rows": len(training),
        "validation": validate(batches[2][1], w),
        "unseen": validate(batches[3][1], w),
    }
    for file, obj in ((args.weights, w.tolist()), (args.metrics, metrics)):
        with file.open("x") as out:
            json.dump(obj, out, indent=2, allow_nan=False)
            out.write("\n")
    for key in ("validation", "unseen"):
        print(key, {k: v for k, v in metrics[key].items() if k != "by_completed_hands"})


if __name__ == "__main__":
    main()
