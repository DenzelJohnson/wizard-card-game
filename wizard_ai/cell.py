"""Project Cell. Each frozen policy gets one balanced, disjoint two-field test."""

from __future__ import annotations

import argparse
import json
from itertools import combinations
from pathlib import Path
from random import Random

from .phase16 import STYLES, digest, encode, simulate
from .phase17 import CHAMPIONS

SHARDS = 20
THRESHOLDS = {"champions": 26, "gauntlet": 50}
ASCENT_TARGETS = {"champions": 35, "gauntlet": 60}
GAMES = {"champions": 8960, "gauntlet": 7040}


def schedule(candidate, shard):
    if candidate < 1 or shard not in range(SHARDS):
        raise ValueError("Bad candidate or shard")
    name = f"cell-{candidate}"
    rand = Random(f"project-cell-{candidate}-{shard}")
    seed = 38_000_000 + (candidate - 1) * 100_000 + shard * 1000
    for cycle in range(2 * shard, 2 * shard + 2):
        for group in combinations(CHAMPIONS, 3):
            yield "champions", (seed, [name, *group], rand.sample(range(4), 4))
            seed += 1
        for i, style in enumerate(STYLES):
            for j in range(4):
                other = STYLES[(i + 1 + (cycle + 3 * j) % (len(STYLES) - 1)) % len(STYLES)]
                group = [
                    style + (":1" if j % 2 else ":0.55"),
                    other + ":0.8",
                    "league-ppo" if j < 2 else "league-dqn",
                ]
                yield "gauntlet", (seed, [name, *group], rand.sample(range(4), 4))
                seed += 1


def receipt(candidate, shard, jobs, data):
    if len(data) != len(jobs) * 16:
        raise ValueError("Wrong number of scores")
    return {
        "candidate": candidate,
        "shard": shard,
        "games": len(jobs) * 4,
        "schedule": digest(encode(jobs)),
        "scores": digest(data),
    }


def stem(candidate, shard):
    return f"cell-{candidate}-{shard:02}"


def run(root, candidate, shard, workers):
    jobs = [job for field, job in schedule(candidate, shard)]
    scores = simulate(jobs, workers)
    meta = receipt(candidate, shard, jobs, scores)
    root.mkdir(parents=True, exist_ok=True)
    path = root / stem(candidate, shard)
    with path.with_suffix(".bin").open("xb") as f:
        f.write(scores)
    path.with_suffix(".json").write_bytes(encode(meta))
    print(meta, flush=True)


def records(root, candidate, shard):
    items = list(schedule(candidate, shard))
    base = stem(candidate, shard)
    data = (root / (base + ".bin")).read_bytes()
    meta = json.loads((root / (base + ".json")).read_bytes())
    if meta != receipt(candidate, shard, [job for _, job in items], data):
        raise ValueError("Invalid scores or schedule for " + base)
    values = memoryview(data).cast("b")
    for i, (field, job) in enumerate(items):
        yield (
            field,
            job,
            [tuple(x * 10 for x in values[j : j + 4]) for j in range(i * 16, i * 16 + 16, 4)],
        )


def targets(candidate):
    return THRESHOLDS if candidate == 1 else ASCENT_TARGETS


def qualifies(units, candidate=1):
    # No rounding to the displayed percentage. Each game awards 12 units.
    return all(100 * units[k] >= goal * 12 * GAMES[k] for k, goal in targets(candidate).items())


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--candidate", type=int, required=True)
    p.add_argument("--shard", type=int, required=True)
    p.add_argument("--workers", type=int, default=4)
    p.add_argument("--root", type=Path, required=True)
    args = p.parse_args()
    run(args.root, args.candidate, args.shard, args.workers)


if __name__ == "__main__":
    main()
