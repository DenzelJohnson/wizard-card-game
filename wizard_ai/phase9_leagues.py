"""Run all four-player combinations of the Phase 9 Open or Elite qualifiers."""

from __future__ import annotations

import argparse
import json
from itertools import combinations
from pathlib import Path
from random import Random

from .elite import ROOT, parallel
from .gauntlet import COUNCIL_VARIANTS
from .phase9 import BUDGETS
from .phase9_report import results
from .phase25 import Engine
from .tournament import play_block

REPORTS = ROOT / "reports"
LEAGUE_BUDGETS = {**BUDGETS, **dict.fromkeys(COUNCIL_VARIANTS, 64)}
# Qualifying cutoff, full passes over every lineup, first seed.
FIELDS = {
    "elite": (16, 1, 13_000_000),
    "champions": (8, 13, 14_000_000),
    "elite-champions": (8, 13, 15_000_000),
}


def open_board(root=REPORTS):
    board, detail = results(root)
    if board != json.loads((root / "phase9-ranking.json").read_text()):
        raise ValueError("Open rankings differ from the score sheets")
    if detail["budgets"] != json.loads((root / "phase9-credit.json").read_text())["budgets"]:
        raise ValueError("Open search budgets changed")
    return board


def qualifying_board(league, root=REPORTS):
    board = open_board(root)
    if league != "elite-champions":
        return board
    return json.loads((root / "phase9-leagues.json").read_text())["elite"]


def schedule(league, board):
    size, passes, start = FIELDS[league]
    names = [row["name"] for row in board["standings"][:size]]
    groups = list(combinations(names, 4)) * passes
    return [(start + index, group) for index, group in enumerate(groups)]


def simulate(seed, group, engine):
    factories = {name: engine.factory(name, LEAGUE_BUDGETS[name]) for name in group}
    block = play_block(seed, factories)
    scores = [[g.scores[g.players.index(n)] for n in group] for g in block]
    return [seed, list(group), scores]


def _batch(job):
    _, indices, tasks = job
    rows = []
    with Engine(tool=ROOT / "research" / "policy.mjs") as engine:
        for i in indices:
            seed, group = tasks[i]
            rows.append(simulate(seed, group, engine))
            if len(rows) % 20 == 0 or i == indices.stop - 1:
                print(f"worker {indices.start}: {len(rows)} / {len(indices)}", flush=True)
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("league", choices=FIELDS)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    if args.out.exists():
        parser.error("choose a fresh output path")
    tasks = schedule(args.league, qualifying_board(args.league))
    # Spread the more expensive opponents across workers without changing any seed.
    Random("phase9-work").shuffle(tasks)
    rows = parallel(_batch, 0, len(tasks), args.workers, tasks)
    with args.out.open("x") as f:
        for row in sorted(rows):
            print(json.dumps(row, separators=(",", ":")), file=f)
    print(args.league, len(rows) * 4, "verified matches")


if __name__ == "__main__":
    main()
