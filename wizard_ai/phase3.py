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


# Every pair meets the same two contenders. Preserve the original PPO
# and DQN schedules for reproducing the earlier comparisons.
BENCHMARK_PAIRS = (
    ("math", "flat"),
    ("stat-256", "stat-64"),
    ("statistical", "stat-4"),
    ("advanced", "intermediate"),
    ("classic-medium", "basic"),
    ("classic-easy", "random"),
)
DQN_TABLES = tuple(("dqn", *pair) for pair in BENCHMARK_PAIRS)
NEURAL_PAIR = ("ppo", "dqn")
HYBRID_PAIR = ("hybrid-ppo", "hybrid-dqn")
LEAGUE_PAIR = ("league-ppo", "league-dqn")
LEAGUE_HYBRID_PAIR = ("league-hybrid-ppo", "league-hybrid-dqn")
HYBRID_TABLES = tuple((*HYBRID_PAIR, *pair) for pair in (*BENCHMARK_PAIRS, NEURAL_PAIR))
LEAGUE_TABLES = tuple(
    (*LEAGUE_PAIR, *pair) for pair in (*BENCHMARK_PAIRS, NEURAL_PAIR, HYBRID_PAIR)
)

LEAGUE_HYBRID_TABLES = tuple(
    (*LEAGUE_HYBRID_PAIR, *pair)
    for pair in (*BENCHMARK_PAIRS, NEURAL_PAIR, HYBRID_PAIR, LEAGUE_PAIR)
)


def _batch(job):
    seeds, lineups = job
    with Engine() as engine:
        tables = []
        for table in lineups:
            roster = {p: engine.factory(p, CANDIDATES[p]) for p in table}
            tables.append([play_block(seed, roster) for seed in seeds])
        return tables


def run(
    seed: int,
    blocks: int,
    workers: int,
    *,
    dqn: bool = False,
    hybrids: bool = False,
    league: bool = False,
    league_hybrids: bool = False,
):
    if sum((dqn, hybrids, league, league_hybrids)) > 1:
        raise ValueError("choose one direct comparison")
    if league_hybrids:
        lineups, comparison = LEAGUE_HYBRID_TABLES, "league_hybrids"
    elif league:
        lineups, comparison = LEAGUE_TABLES, "league"
    elif hybrids:
        lineups, comparison = HYBRID_TABLES, "hybrids"
    else:
        lineups = tuple(("ppo", *table) for table in (DQN_TABLES if dqn else TABLES))
        comparison = "learned" if dqn else None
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
    players = {name for table in lineups for name in table}
    budgets = {name: size for name, size in CANDIDATES.items() if name in players}
    report = {
        "config": {"seed": seed, "blocks": blocks, "budgets": budgets},
        "games": sum(result["games"] for result in results),
        "tables": results,
    }
    if comparison:
        # Cluster all rotations and all lineups of one seed together.
        # Compare only the two contenders who played every game.
        contenders = tuple(sorted(lineups[0][:2]))
        pooled = summarize(
            [match for table in tables for match in table]
            for batch in batches
            for tables in zip(*batch)
        )
        report[comparison] = {
            "standings": [row for row in pooled["standings"] if row["name"] in contenders],
            "pair": next(p for p in pooled["pairs"] if (p["a"], p["b"]) == contenders),
        }
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    schedule = parser.add_mutually_exclusive_group()
    schedule.add_argument(
        "--dqn", action="store_true", help="include both DQN and PPO at every table"
    )
    schedule.add_argument(
        "--hybrids", action="store_true", help="include both hybrid players at every table"
    )
    schedule.add_argument(
        "--league", action="store_true", help="include both league players at every table"
    )
    schedule.add_argument(
        "--league-hybrids", action="store_true", help="include both league hybrids at every table"
    )
    parser.add_argument("--seed", type=int)
    parser.add_argument("--blocks", type=int, default=100)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if args.out.exists():
        parser.error("output must be a new file")
    default_seed = 530000
    if args.dqn:
        default_seed = 630000
    elif args.hybrids:
        default_seed = 650000
    elif args.league:
        default_seed = 670000
    elif args.league_hybrids:
        default_seed = 690000
    seed = args.seed if args.seed is not None else default_seed
    report = run(
        seed,
        args.blocks,
        args.workers,
        dqn=args.dqn,
        hybrids=args.hybrids,
        league=args.league,
        league_hybrids=args.league_hybrids,
    )
    with args.out.open("x") as f:
        json.dump(report, f, indent=2)
        f.write("\n")
    print(report["games"], "verified games")
    for table in report["tables"]:
        print([(r["name"], round(r["win_share"] * 100, 2)) for r in table["standings"]])
