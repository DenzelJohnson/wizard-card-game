"""Frozen, matched tests of Kakashi and Kakashi II on fresh Phase 17 deals."""

from __future__ import annotations

import argparse
import json
from itertools import combinations
from pathlib import Path
from random import Random

from .phase16 import NAMES as ORIGINAL
from .phase16 import ROOT, STYLES, digest, encode, simulate

NEW = ("kakashi", "kakashi-2")
PARENTS = ("council-t", "move-selector", "darwin-2")
PLAYERS = NEW + PARENTS
NAMES = {**ORIGINAL, "kakashi": "Kakashi", "kakashi-2": "Kakashi II"}
CHAMPIONS = tuple(
    row["name"]
    for row in json.loads((ROOT / "reports/phase16.json").read_text())["champions"]["standings"]
)
FIELDS = ("mixed", "champions", "gauntlet")
DIRECT = ("head-to-head", "parents", "parents-2")
SHARDS = 16
SEED = 35_000_000


def schedule(shard):
    if shard not in range(SHARDS):
        raise ValueError("Bad shard number")
    rand = Random(f"phase17-{shard}")
    seed = SEED + 1000 * shard

    def matched(rivals):
        nonlocal seed
        order = rand.sample(range(4), 4)
        for name in PLAYERS:
            yield seed, [name, *rivals], order
        seed += 1

    for _ in range(2):
        roster = rand.sample(sorted(ORIGINAL), len(ORIGINAL))
        for k in range(0, len(roster), 3):
            yield "mixed", list(matched(roster[k : k + 3]))
    for group in combinations(CHAMPIONS, 3):
        yield "champions", list(matched(group))
    for i, style in enumerate(STYLES):
        for j in range(4):
            second = STYLES[(i + 1 + (shard * 4 + j) % (len(STYLES) - 1)) % len(STYLES)]
            opponents = [
                style + (":1" if j % 2 else ":0.55"),
                second + ":0.8",
                "league-ppo" if j < 2 else "league-dqn",
            ]
            yield "gauntlet", list(matched(opponents))

    # Both challengers at one table. No duplicate model in these direct tests.
    roster = rand.sample(sorted(ORIGINAL), len(ORIGINAL))
    for k in range(0, len(roster), 2):
        yield "head-to-head", [(seed, [*NEW, *roster[k : k + 2]], rand.sample(range(4), 4))]
        seed += 1
    for panel, rival in zip(DIRECT[1:], PARENTS[1:]):
        for _ in range(15):
            yield panel, [(seed, [*NEW, PARENTS[0], rival], rand.sample(range(4), 4))]
            seed += 1


def tasks(shard):
    return [task for _, group in schedule(shard) for task in group]


def run(root, shard, workers):
    jobs = tasks(shard)
    scores = simulate(jobs, workers)
    root.mkdir(parents=True, exist_ok=True)
    path = root / f"phase17-{shard:02}.bin"
    meta = {
        "shard": shard,
        "games": len(jobs) * 4,
        "schedule": digest(encode(jobs)),
        "scores": digest(scores),
    }
    with path.open("xb") as f:
        f.write(scores)
    path.with_suffix(".json").write_bytes(encode(meta))
    print(path, meta, flush=True)


def read(root, shard):
    jobs = tasks(shard)
    path = root / f"phase17-{shard:02}.bin"
    data = path.read_bytes()
    meta = json.loads((root / f"phase17-{shard:02}.json").read_bytes())
    if len(data) != len(jobs) * 16 or meta != {
        "shard": shard,
        "games": len(jobs) * 4,
        "schedule": digest(encode(jobs)),
        "scores": digest(data),
    }:
        raise ValueError(f"Damaged score file or wrong schedule at shard {shard}")
    values = memoryview(data).cast("b")
    return [
        [tuple(10 * x for x in values[i : i + 4]) for i in range(k, k + 16, 4)]
        for k in range(0, len(data), 16)
    ]


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root", type=Path, required=True)
    p.add_argument("--shard", type=int, required=True)
    p.add_argument("--workers", type=int, default=4)
    args = p.parse_args()
    run(args.root, args.shard, args.workers)


if __name__ == "__main__":
    main()
