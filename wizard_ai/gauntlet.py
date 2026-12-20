"""Matched four-seat Wizard evaluation on identical deals and opposing seats."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from random import Random

from .elite import ROOT, parallel
from .phase25 import Engine
from .simulator import Simulation
from .validation import verify

COUNCIL_VARIANTS = {"council-t": "Hiruzen", "council-b": "Kabuto"}
NAMES = {
    "ensemble": "Council of Wells",
    "roles-bp": "Shikamaru",
    "zero-2": "Doctor Strange",
    "roles-t": "Trafalgar Law",
    "opponent-adaptive": "Doomsday",
    "move-selector": "Darwin",
    "roles-b": "The Penguin",
    "roles-tb": "Blackbeard",
    "ppo": "Naruto",
    **COUNCIL_VARIANTS,
}
STYLES = [
    "gambler",
    "coward",
    "bully",
    "saboteur",
    "hoarder",
    "sprinter",
    "accountant",
    "wildcard",
    "chameleon",
    "beginner",
    "opportunist",
]
REFERENCE = ("league-ppo", "league-dqn", "league-hybrid-dqn")
BASE = 16_000_000


def schedule():
    for i, style in enumerate(STYLES):
        for k in range(10):
            side = (STYLES[(i + 1 + k) % 11] + ":0.8", REFERENCE[k % 2])
            yield (BASE + 10 * i + k, style, (style + (":1" if k % 2 else ":0.55"), *side))
    for k in range(22):
        yield (BASE + 110 + k, "reference", REFERENCE)


def block(engine, candidate, seed, rivals):
    # Keep search randomness independent of deal randomness and of model identity.
    players = (candidate, *rivals)
    # Seat indices remain unique when a challenger also appears as an opponent.
    lineup = [0, *Random(f"seats-{seed}").sample([1, 2, 3], 3)]
    result = []
    for index in range(4):
        seats = lineup[index:] + lineup[:index]
        policies = [
            engine.factory(players[idx], 64)(Random(f"agent-{seed}-{index}-{s}"))
            for s, idx in enumerate(seats)
        ]
        game = Simulation(seed=seed).run(policies)
        verify(game, seed)
        result.append([game.scores[seats.index(n)] for n in range(4)])
    return result


def _batch(job):
    _, indices, tasks = job
    rows = []
    with Engine(tool=ROOT / "research/gauntletPolicy.mjs") as engine:
        for i in indices:
            seed, field, rivals, candidate = tasks[i]
            games = block(engine, candidate, seed, rivals)
            rows.append([seed, field, rivals, candidate, games])
            if len(rows) % 12 == 0 or i + 1 == indices.stop:
                print(indices.start, len(rows), len(indices), flush=True)
    return rows


def run(plan, players, workers, out):
    tasks = [(seed, field, rivals, name) for seed, field, rivals in plan for name in players]
    Random("gauntlet-work").shuffle(tasks)
    rows = parallel(_batch, 0, len(tasks), workers, tasks)
    with out.open("x") as f:
        for row in sorted(rows):
            print(json.dumps(row, separators=(",", ":")), file=f)
    print(len(rows) * 4, "verified games")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()
    if args.out.exists():
        parser.error("select a fresh output path")
    run(schedule(), NAMES, args.workers, args.out)


if __name__ == "__main__":
    main()
