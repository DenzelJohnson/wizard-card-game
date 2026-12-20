"""Compare every selectable Hard policy on identical deals against three fixed opponents."""

from __future__ import annotations

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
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
}
REFERENCES = ["intermediate", "advanced", "statistical"]


def _run_chunk(seeds: range) -> dict[str, list[list[Match]]]:
    roster = benchmarks()
    fixed = {name: roster[name] for name in REFERENCES}
    with Engine() as engine:
        # A constant entry name also fixes seat order and opponent random streams.
        return {
            name: [
                play_block(seed, {**fixed, "candidate": engine.factory(name, budget)})
                for seed in seeds
            ]
            for name, budget in CANDIDATES.items()
        }


def run(seed: int, blocks: int, workers: int) -> dict[str, Any]:
    if min(blocks, workers) < 1 or seed < 0:
        raise ValueError("invalid seed or counts")
    step = (blocks + workers - 1) // workers
    chunks = [range(i, min(i + step, seed + blocks)) for i in range(seed, seed + blocks, step)]
    with ProcessPoolExecutor(max_workers=len(chunks)) as pool:
        results = list(pool.map(_run_chunk, chunks))
    standings = []
    shares = {}
    for name in CANDIDATES:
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
    for a, b in combinations(CANDIDATES, 2):
        delta = [x - y for x, y in zip(shares[a], shares[b])]
        gaps.append({"a": a, "b": b, "gap": mean(delta), "gap_ci95": _interval(delta, -1)})
    return {
        "config": {"seed": seed, "blocks": blocks, "fixed": REFERENCES, "budgets": CANDIDATES},
        "games": 4 * blocks * len(CANDIDATES),
        "standings": sorted(standings, key=lambda row: -row["win_share"]),
        "pairs": gaps,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=430000)
    parser.add_argument("--blocks", type=int, default=2)
    parser.add_argument("--workers", type=int, default=1)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if args.out.exists():
        parser.error("output must be a new file")
    report = run(args.seed, args.blocks, args.workers)
    with args.out.open("x") as output:
        json.dump(report, output, indent=2)
        output.write("\n")
    for entry in report["standings"]:
        print(entry["name"], round(entry["win_share"] * 100, 2))
