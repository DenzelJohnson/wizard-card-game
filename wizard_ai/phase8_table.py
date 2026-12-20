"""An exploratory four-way table on deals untouched by the primary comparison."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .elite import CHAMPION, ROOT, parallel
from .phase25 import Engine
from .tournament import play_block, summarize

PLAYER = "move-selector"
PREVIOUS = "opponent-adaptive"
TABLE = (PLAYER, PREVIOUS, "ensemble", CHAMPION)
START = 9_800_000
BLOCKS = 210


def _play(job):
    start, indices = job
    with Engine(tool=ROOT / "research" / "policy.mjs") as engine:
        players = {k: engine.factory(k, 64) for k in TABLE}
        return [play_block(start + i, players) for i in indices]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if args.out.exists():
        parser.error("choose a fresh path")
    blocks = parallel(_play, START, BLOCKS, args.workers)
    stats = summarize(blocks)
    result = {
        "seed": START,
        "games": stats["games"],
        "samples": 64,
        "players": TABLE,
        # Store final scores in TABLE order for every deal and seat rotation.
        "scores": [
            [[g.scores[g.players.index(k)] for k in TABLE] for g in block] for block in blocks
        ],
    }
    with args.out.open("x") as out:
        json.dump(result, out)
        out.write("\n")
    print(result["games"], "verified games")
    for row in stats["standings"]:
        print(row["name"], row["win_share"])


if __name__ == "__main__":
    main()
