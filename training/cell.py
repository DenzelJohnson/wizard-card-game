"""Fit fast internal rollout predictors to generic PPO self-play."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from sklearn.tree import DecisionTreeClassifier


def fit(root, name, width, depth):
    parts = [
        np.fromfile(root / f"{k}-{name}.bin", dtype="<i2").reshape(-1, width + 1) for k in range(4)
    ]
    train = np.concatenate(parts[:3])
    test = parts[3]
    if name == "bid" and any(len(p) != 2048 * 13 * 4 for p in parts):
        raise ValueError("Incomplete self-play run")
    model = DecisionTreeClassifier(max_depth=depth, min_samples_leaf=32, random_state=42)
    model.fit(train[:, :-1], train[:, -1])
    tree = model.tree_
    # Four integers per node. Leaves use a negative feature and store the action.
    flat = []
    for i in range(tree.node_count):
        if tree.children_left[i] < 0:
            flat.extend([-1, int(model.classes_[np.argmax(tree.value[i, 0])]), 0, 0])
        else:
            flat.extend(
                [
                    int(tree.feature[i]),
                    int(np.floor(tree.threshold[i])),
                    int(tree.children_left[i]) * 4,
                    int(tree.children_right[i]) * 4,
                ]
            )
    report = {
        "train": len(train),
        "holdout": len(test),
        "nodes": tree.node_count,
        "agreement": float(model.score(test[:, :-1], test[:, -1])),
        "examples": [
            [r[:-1].tolist(), int(y)] for r, y in zip(test[:12], model.predict(test[:12, :-1]))
        ],
    }
    print(name, report["train"], report["nodes"], report["agreement"], flush=True)
    return flat, report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    args = parser.parse_args()
    weights, report = {}, {}
    for name, width, depth in [("bid", 19, 14), ("play", 35, 16)]:
        weights[name], report[name] = fit(args.root, name, width, depth)
    raw = (json.dumps(weights, separators=(",", ":")) + "\n").encode()
    Path("research/weights/cell.json").write_bytes(raw)
    report["sha256"] = hashlib.sha256(raw).hexdigest()
    Path("reports/cell-training.json").write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    main()
