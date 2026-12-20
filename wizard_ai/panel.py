"""Compare Hard policies on matched deals, with identical rivals for each candidate."""

from __future__ import annotations

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from itertools import combinations
from pathlib import Path
from statistics import mean
from typing import Any

from .opponents import benchmarks
from .phase25 import Engine
from .tournament import Match, _interval, play_block, summarize

CANDIDATES = {
    "random": 16,
    "classic-easy": 16,
    "classic-medium": 16,
    "basic": 16,
    "intermediate": 16,
    "advanced": 16,
    "stat-4": 4,
    "statistical": 16,
    "stat-64": 64,
    "stat-256": 256,
    "math": 64,
    "flat": 64,
    "ppo": 0,  # Neural models use no simulations at decision time.
    "dqn": 0,
    "hybrid-ppo": 64,
    "hybrid-dqn": 64,
    "league-ppo": 0,
    "league-dqn": 0,
    "league-hybrid-ppo": 64,
    "league-hybrid-dqn": 64,
    "ensemble": 64,
    "opponent-adaptive": 64,
}
REFERENCES = ["intermediate", "advanced", "statistical"]
LEAGUE = ("math", "flat", "hybrid-ppo", "hybrid-dqn")
NEURAL = ("ppo", "dqn", "league-ppo", "league-dqn")


def _run_chunk(seeds: range, *, league: bool) -> dict[str, list[list[Match]]]:
    with Engine() as engine:
        if league:
            # Hold out one of the four training rivals per seed. Reuse that
            # trio for every policy and every rotation on this deal.
            rivals = {name: engine.factory(name, CANDIDATES[name]) for name in LEAGUE}
            tables = [
                {k: v for k, v in rivals.items() if k != LEAGUE[seed % len(LEAGUE)]}
                for seed in seeds
            ]
        else:
            roster = benchmarks()
            tables = [{name: roster[name] for name in REFERENCES}] * len(seeds)
        # A constant entry name also fixes seat order and opponent random streams.
        return {
            name: [
                play_block(seed, {**table, "candidate": engine.factory(name, CANDIDATES[name])})
                for seed, table in zip(seeds, tables)
            ]
            for name in (NEURAL if league else CANDIDATES)
        }


def run(seed: int, blocks: int, workers: int, *, league: bool = False) -> dict[str, Any]:
    if min(blocks, workers) < 1 or seed < 0:
        raise ValueError("invalid seed or counts")
    step = (blocks + workers - 1) // workers
    chunks = [range(i, min(i + step, seed + blocks)) for i in range(seed, seed + blocks, step)]
    with ProcessPoolExecutor(max_workers=len(chunks)) as pool:
        results = list(pool.map(partial(_run_chunk, league=league), chunks))
    budgets = {k: CANDIDATES[k] for k in NEURAL} if league else CANDIDATES
    standings = []
    shares = {}
    for name in budgets:
        games = [block for chunk in results for block in chunk[name]]
        row = next(x for x in summarize(games)["standings"] if x["name"] == "candidate")
        row["name"] = name
        standings.append(row)

        def credit(game: Match) -> float:
            top = max(game.scores)
            return float(game.scores[game.players.index("candidate")] == top) / game.scores.count(
                top
            )

        shares[name] = [mean(map(credit, b)) for b in games]
    gaps = []
    for a, b in combinations(budgets, 2):
        delta = [x - y for x, y in zip(shares[a], shares[b])]
        gaps.append({"a": a, "b": b, "gap": mean(delta), "gap_ci95": _interval(delta, -1)})
    opponents = {"rotate": {k: CANDIDATES[k] for k in LEAGUE}} if league else {"fixed": REFERENCES}
    return {
        "config": {"seed": seed, "blocks": blocks, **opponents, "budgets": budgets},
        "games": 4 * blocks * len(budgets),
        "standings": sorted(standings, key=lambda row: -row["win_share"]),
        "pairs": gaps,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--league",
        action="store_true",
        help="compare the four neural policies against rotating search opponents",
    )
    parser.add_argument("--seed", type=int)
    parser.add_argument("--blocks", type=int, default=2)
    parser.add_argument("--workers", type=int, default=1)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if args.out.exists():
        parser.error("output must be a new file")
    seed = args.seed if args.seed is not None else (680000 if args.league else 430000)
    report = run(seed, args.blocks, args.workers, league=args.league)
    with args.out.open("x") as output:
        json.dump(report, output, indent=2)
        output.write("\n")
    for entry in report["standings"]:
        print(entry["name"], round(entry["win_share"] * 100, 2))
