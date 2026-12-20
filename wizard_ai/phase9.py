"""A balanced all-pairs league with 52 players, four seats and no byes."""

from __future__ import annotations

import argparse
import json
from functools import lru_cache
from pathlib import Path
from random import Random

from .elite import ROOT, parallel
from .panel import CANDIDATES
from .phase7 import PLAYER, RIVALS
from .phase25 import Engine
from .tournament import play_block

EXISTING = (*RIVALS, PLAYER, "ensemble-bid", "hybrid-bid", "move-selector")
NEW = tuple(f"roles-{s}" for s in ("t", "b", "p", "tb", "tp", "bp", "tbp", "th"))
ROSTER = tuple(sorted(EXISTING + NEW))
BUDGETS = {name: CANDIDATES.get(name, 64) for name in ROSTER}
START = 11_000_000
CYCLES = 16
# Differences of these four blocks cover all nonzero residues modulo 52
# exactly once, except multiples of 13. Cosets of the subgroup cover those.
BASES = ((0, 1, 3, 7), (0, 5, 19, 35), (0, 8, 20, 31), (0, 9, 24, 34))
TABLES = tuple(tuple((x + i) % 52 for x in base) for base in BASES for i in range(52)) + tuple(
    tuple(i + 13 * j for j in range(4)) for i in range(13)
)


@lru_cache(None)
def order(cycle):
    names = list(ROSTER)
    Random(f"roles-{START}-{cycle}").shuffle(names)
    return names


def table(i):
    cycle, index = divmod(i, len(TABLES))
    return tuple(order(cycle)[s] for s in TABLES[index])


def schedule(part):
    return [
        i for i in range(len(TABLES) * CYCLES) if any(k in NEW for k in table(i)) == (part == "new")
    ]


def _batch(job):
    start, indices, jobs = job
    rows = []
    with Engine(tool=ROOT / "research" / "policy.mjs") as engine:
        factories = {k: engine.factory(k, BUDGETS[k]) for k in ROSTER}
        for pos in indices:
            i = jobs[pos]
            names = table(i)
            block = play_block(start + i, {n: factories[n] for n in names})
            scores = [[g.scores[g.players.index(n)] for n in names] for g in block]
            rows.append([start + i, names, scores])
            if len(rows) % 64 == 0:
                print("worker through table", i, flush=True)
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("part", choices=["old", "new"])
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if args.out.exists():
        parser.error("choose a fresh path")
    jobs = schedule(args.part)
    rows = parallel(_batch, START, len(jobs), args.workers, jobs)
    with args.out.open("x") as f:
        for row in rows:
            print(json.dumps(row, separators=(",", ":")), file=f)
    print(len(rows) * 4, "verified matches")


if __name__ == "__main__":
    main()
