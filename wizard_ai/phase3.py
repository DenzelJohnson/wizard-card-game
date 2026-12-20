"""Play the released PPO actor directly against every earlier Hard model on fresh deals."""

from __future__ import annotations

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from .panel import CANDIDATES
from .phase25 import Engine
from .tournament import play_block, summarize

# Group the 12 earlier models by their Phase 2.5 ranking. Each table has
# its own statistics, since the strength of the field changes substantially.
TABLES = (
    ("math", "flat", "stat-256"),
    ("stat-64", "statistical", "stat-4"),
    ("advanced", "intermediate", "classic-medium"),
    ("basic", "random", "classic-easy"),
)


def _batch(seeds: range):
    with Engine() as engine:
        tables = []
        for table in TABLES:
            roster = {p: engine.factory(p, CANDIDATES[p]) for p in ("ppo", *table)}
            tables.append([play_block(seed, roster) for seed in seeds])
        return tables


def run(seed: int, blocks: int, workers: int):
    if seed < 0 or min(blocks, workers) <= 0:
        raise ValueError("positive blocks and workers, nonnegative seed required")
    step = (blocks + workers - 1) // workers
    chunks = [range(i, min(i + step, seed + blocks)) for i in range(seed, seed + blocks, step)]
    with ProcessPoolExecutor(max_workers=len(chunks)) as pool:
        batches = list(pool.map(_batch, chunks))
    results = []
    for i in range(len(TABLES)):
        result = summarize(block for batch in batches for block in batch[i])
        del result["tables"]  # Each summary already describes a single table.
        results.append(result)
    return {
        "config": {"seed": seed, "blocks": blocks, "budgets": CANDIDATES},
        "games": sum(result["games"] for result in results),
        "tables": results,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=530000)
    parser.add_argument("--blocks", type=int, default=100)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if args.out.exists():
        parser.error("output must be a new file")
    report = run(args.seed, args.blocks, args.workers)
    with args.out.open("x") as f:
        json.dump(report, f, indent=2)
        f.write("\n")
    print(report["games"], "verified games")
    for table in report["tables"]:
        print([(r["name"], round(r["win_share"] * 100, 2)) for r in table["standings"]])
