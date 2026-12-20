"""Play the released neural models directly against the other Hard models on fresh deals."""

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


# Both learned players face every previous bot in paired groups ordered by
# the original non-learning benchmark, including the two mathematical leaders.
DQN_TABLES = (
    ("dqn", "math", "flat"),
    ("dqn", "stat-256", "stat-64"),
    ("dqn", "statistical", "stat-4"),
    ("dqn", "advanced", "intermediate"),
    ("dqn", "classic-medium", "basic"),
    ("dqn", "classic-easy", "random"),
)


def _batch(job):
    seeds, lineups = job
    with Engine() as engine:
        tables = []
        for table in lineups:
            roster = {p: engine.factory(p, CANDIDATES[p]) for p in ("ppo", *table)}
            tables.append([play_block(seed, roster) for seed in seeds])
        return tables


def run(seed: int, blocks: int, workers: int, *, dqn: bool = False):
    lineups = DQN_TABLES if dqn else TABLES
    if seed < 0 or min(blocks, workers) <= 0:
        raise ValueError("positive blocks and workers, nonnegative seed required")
    step = (blocks + workers - 1) // workers
    chunks = [range(i, min(i + step, seed + blocks)) for i in range(seed, seed + blocks, step)]
    with ProcessPoolExecutor(max_workers=len(chunks)) as pool:
        batches = list(pool.map(_batch, [(chunk, lineups) for chunk in chunks]))
    results = []
    for i in range(len(lineups)):
        result = summarize(block for batch in batches for block in batch[i])
        del result["tables"]  # Each summary already describes a single table.
        results.append(result)
    players = {"ppo"} | {name for table in lineups for name in table}
    budgets = {name: size for name, size in CANDIDATES.items() if name in players}
    report = {
        "config": {"seed": seed, "blocks": blocks, "budgets": budgets},
        "games": sum(result["games"] for result in results),
        "tables": results,
    }
    if dqn:
        # Cluster all rotations AND all lineups of one seed together. Only
        # DQN and PPO play every lineup, so only they can be compared here.
        pooled = summarize(
            [match for table in tables for match in table]
            for batch in batches
            for tables in zip(*batch)
        )
        report["learned"] = {
            "standings": [
                row for row in pooled["standings"] if row["name"] in ("dqn", "ppo")
            ],
            "pair": next(
                p for p in pooled["pairs"] if (p["a"], p["b"]) == ("dqn", "ppo")
            ),
        }
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--dqn", action="store_true", help="include both DQN and PPO at every table"
    )
    parser.add_argument("--seed", type=int)
    parser.add_argument("--blocks", type=int, default=100)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if args.out.exists():
        parser.error("output must be a new file")
    seed = args.seed if args.seed is not None else (630000 if args.dqn else 530000)
    report = run(seed, args.blocks, args.workers, dqn=args.dqn)
    with args.out.open("x") as f:
        json.dump(report, f, indent=2)
        f.write("\n")
    print(report["games"], "verified games")
    for table in report["tables"]:
        print([(r["name"], round(r["win_share"] * 100, 2)) for r in table["standings"]])
