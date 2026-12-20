"""Balanced, seed-paired evaluation of policies on the four-seat 13-hand schedule."""

from __future__ import annotations

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from itertools import combinations
from pathlib import Path

from .panel import CANDIDATES
from .phase25 import Engine
from .tournament import play_block, summarize

ROOT = Path(__file__).resolve().parents[1]
PANEL = json.loads((ROOT / "reports/league-hybrids-panel.json").read_text())
ELITE = tuple(row["name"] for row in PANEL["standings"][:8])
CHAMPION = ELITE[0]
RIVALS = ELITE[1:]
# A table and its complement cover every player exactly once. Vary the
# combination by seed, then replay each seating in all four positions.
PARTITIONS = tuple(combinations(RIVALS, 3))
PAIRS = tuple(combinations(RIVALS, 2))
BASE = 4_000_000


def division(index):
    table = (CHAMPION, *PARTITIONS[index % len(PARTITIONS)])
    return table, tuple(player for player in ELITE if player not in table)


def lineup(engine, names):
    return {p: engine.factory(p, CANDIDATES[p]) for p in names}


def _season(job):
    start, indices = job
    with Engine() as engine:
        return [
            [game for group in division(i) for game in play_block(start + i, lineup(engine, group))]
            for i in indices
        ]


def parallel(fn, start, blocks, workers, *extra):
    if min(blocks, workers) < 1 or start < 0:
        raise ValueError("need positive counts and non-negative seed")
    step = (blocks + workers - 1) // workers
    tasks = [(start, range(i, min(i + step, blocks)), *extra) for i in range(0, blocks, step)]
    with ProcessPoolExecutor(max_workers=len(tasks)) as pool:
        return [row for batch in pool.map(fn, tasks) for row in batch]


def season(start, blocks, workers):
    if blocks % len(PARTITIONS):
        raise ValueError("season must complete cycles of 35 complementary table pairs")
    result = summarize(parallel(_season, start, blocks, workers))
    # Comparisons in the division table use both complementary tables per seed.
    # Keep the distinct shared-table head-to-heads separate.
    return {
        "config": {"seed": start, "blocks": blocks, "elite": ELITE, "cycles": blocks // 35},
        "games": result["games"],
        "standings": result["standings"],
        "tables": result["tables"],
        "comparisons": result["pairs"],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=BASE)
    parser.add_argument("--blocks", type=int, default=210)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    if args.out.exists():
        parser.error("output file already exists")
    report = season(args.seed, args.blocks, args.workers)
    with args.out.open("x") as output:
        json.dump(report, output, indent=2)
        output.write("\n")
    print(report["games"], "verified games")
    for row in report["standings"]:
        print(row["name"], row["games"], row["win_share"])


if __name__ == "__main__":
    main()
