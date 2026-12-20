"""Fit an adaptive linear combination of legal expert proposals."""

import argparse
import json
from pathlib import Path

import numpy as np


def load(path):
    with path.open("rb") as f:
        spec = json.loads(f.readline())
        data = np.fromfile(f, np.float32).astype(float)
    width, channels = spec["width"], spec["channels"]
    rows = data.reshape(-1, 2 + width + 4 * channels + 8)
    game, hand = rows[:, 0].astype(int), rows[:, 1]
    context = rows[:, 2 : 2 + width]
    support = rows[:, 2 + width : -8].reshape(-1, 4, channels)
    points, change = rows[:, -8:].reshape(-1, 4, 2).transpose(2, 0, 1)
    # Give the match objective more influence in rounds 12 and 13.
    weight = np.where(hand >= 12, 0.6, 0.25)[:, None]
    utility = (1 - weight) * points + weight * change
    return spec, game, context, support, points, change, utility


def fit(context, support, utility, penalties):
    # Center all four proposals within each position to remove the shared
    # value of the hand. A duplicate proposal gets exactly the same features.
    support = support - support.mean(axis=1, keepdims=True)
    target = utility - utility.mean(axis=1, keepdims=True)
    x = (context[:, None, :, None] * support[:, :, None, :]).reshape(target.size, -1)
    gram = x.T @ x
    rhs = x.T @ target.ravel()
    return {
        penalty: np.linalg.solve(gram + penalty * np.eye(len(gram)), rhs).reshape(
            context.shape[1], support.shape[2]
        )
        for penalty in penalties
    }


def select(model, context, support):
    weights = context @ model
    return (weights[:, None, :] * support).sum(axis=2).argmax(axis=1)


def train(train_path, out, validation):
    spec, game, context, support, _, _, utility = load(train_path)
    dev = game >= spec["games"] - validation
    if not dev.any() or dev.all():
        raise ValueError("Expected independent training and validation matches")
    penalties = [8, 32, 128, 512, 2048]
    candidates = fit(context[~dev], support[~dev], utility[~dev], penalties)
    scores = {}
    for penalty, model in candidates.items():
        choices = select(model, context[dev], support[dev])
        scores[penalty] = utility[dev][np.arange(len(choices)), choices].mean()
    best = max(scores, key=scores.get)
    model = fit(context, support, utility, [best])[best]
    static = fit(context[:, :1], support, utility, [best])[best]
    report = {
        "data": spec,
        "decisions": len(game),
        "dev_games": validation,
        "dev_decisions": int(dev.sum()),
        "dev_scores": scores,
        "penalty": best,
        "static": static.tolist(),
    }
    (out / "training.json").write_text(json.dumps(report, indent=2, allow_nan=False) + "\n")
    (out / "ensemble.json").write_text(
        json.dumps(model.tolist(), separators=(",", ":"), allow_nan=False) + "\n"
    )
    print(f"Refit on {len(game)} decisions with penalty {best} after validation {scores}")


def paired(values, game):
    """Cluster the standard error by game while averaging across decisions."""
    delta = values.mean()
    totals = np.bincount(game, weights=values - delta)
    se = np.sqrt(len(totals) / (len(totals) - 1) * (totals @ totals)) / len(values)
    return {"delta": delta, "low": delta - 1.96 * se, "high": delta + 1.96 * se}


def evaluate(test_path, out):
    report = json.loads((out / "training.json").read_text())
    model = np.array(json.loads((out / "ensemble.json").read_text()))
    spec, game, context, support, points, change, utility = load(test_path)
    training = report["data"]
    if not (
        spec["firstId"] >= training["firstId"] + training["games"]
        or training["firstId"] >= spec["firstId"] + spec["games"]
    ):
        raise ValueError("Overlapping test IDs")
    experts = spec["experts"]
    votes = support[:, :, :4]
    indices = np.arange(len(game))
    decisions = {k: np.full(len(game), i) for i, k in enumerate(experts)}
    decisions.update(
        majority=votes.sum(axis=2).argmax(axis=1),
        static=select(np.array(report.pop("static")), context[:, :1], support),
        adaptive=select(model, context, support),
    )
    stats = {}
    results = utility[indices, decisions["adaptive"]]
    for name, picks in decisions.items():
        metric = utility[indices, picks]
        stats[name] = {
            "hand_points": points[indices, picks].mean(),
            "scaled_credit_change": change[indices, picks].mean(),
            "utility": metric.mean(),
            "adaptive_gap": paired(results - metric, game),
            "agrees_with_adaptive": votes[indices, picks, decisions["adaptive"]].mean(),
        }
    report["test"] = {"data": spec, "decisions": len(game), "scores": stats}
    print(json.dumps(report, indent=2, allow_nan=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["fit", "evaluate"])
    parser.add_argument("data", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--validation", type=int, default=128)
    args = parser.parse_args()
    if args.mode == "fit":
        train(args.data, args.out, args.validation)
    else:
        evaluate(args.data, args.out)
