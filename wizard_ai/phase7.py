"""Rotating four-seat games against every browser and research policy."""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from pathlib import Path
from random import Random
from statistics import mean

from .challenge import paired, share
from .elite import ROOT, parallel
from .panel import CANDIDATES
from .phase25 import Engine
from .research import REQUIRED
from .tournament import _interval, play_block

PLAYER = "opponent-adaptive"
RIVALS = tuple(sorted((set(CANDIDATES) | REQUIRED) - {PLAYER}))
START = 8400000


def trio(start, index):
    # Each rival plays exactly three tables per cycle, in varying company.
    cycle, j = divmod(index, len(RIVALS))
    order = list(RIVALS)
    Random(f"phase7-{start}-{cycle}").shuffle(order)
    return tuple(order[(j + d) % len(order)] for d in (0, 1, 7))


def _batch(job):
    start, indices = job
    result = []
    with Engine(tool=ROOT / "research" / "policy.mjs") as engine:
        for i in indices:
            names = (PLAYER, *trio(start, i))
            roster = {p: engine.factory(p, CANDIDATES.get(p, 64)) for p in names}
            result.append(play_block(start + i, roster))
    return result


def report(blocks, start):
    own = []
    pairs = defaultdict(list)
    # Scores are in PLAYER, trio order for all rotations. Reconstruct the
    # seat permutation for each game with tournament.lineups and its seed.
    records = []
    for i, block in enumerate(blocks):
        names = (PLAYER, *trio(start, i))
        if len(block) != 4 or any({g.players[s] for g in block} != set(names) for s in range(4)):
            raise ValueError("incomplete or mismatched seat rotation")
        scores = [[g.scores[g.players.index(n)] for n in names] for g in block]
        records.append([start + i, *names[1:], scores])
        credit = share(block, PLAYER)
        own.append(credit)
        for k, name in enumerate(names[1:], 1):
            pairs[name].append((credit, share(block, name), [s[0] - s[k] for s in scores]))
    rivals = []
    for name, rows in sorted(pairs.items()):
        a, b, diff = zip(*rows)
        gaps = [x for block in diff for x in block]
        rivals.append(
            {
                "name": name,
                "games": len(gaps),
                "player_share": mean(a),
                "rival_share": mean(b),
                "ahead": sum(x > 0 for x in gaps),
                "tied": gaps.count(0),
                "behind": sum(x < 0 for x in gaps),
                **paired(a, b),
            }
        )
    if set(pairs) != set(RIVALS) or len({r["games"] for r in rivals}) != 1:
        raise ValueError("unbalanced opponent coverage")
    return {
        "player": PLAYER,
        "start": start,
        "games": 4 * len(own),
        "win_share": mean(own),
        "ci95": _interval(own),
        "rivals": rivals,
        "scores": records,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--start", type=int, default=START)
    parser.add_argument("--cycles", type=int, default=20)
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if args.out.exists():
        parser.error("choose a fresh output path")
    blocks = parallel(_batch, args.start, len(RIVALS) * args.cycles, args.workers)
    result = report(blocks, args.start)
    with args.out.open("x") as f:
        json.dump(result, f, separators=(",", ":"))
        f.write("\n")
    print(result["games"], "verified games", len(result["rivals"]), "rivals", result["win_share"])


if __name__ == "__main__":
    main()
