"""Replay an independent selection of Phase 16 tables in the Python simulator."""

from __future__ import annotations

import argparse
import random
from contextlib import ExitStack
from pathlib import Path

from .amazo_league import TRAINED
from .phase16 import BUDGETS, CONFIG, ROOT, records, schedule, standings
from .phase16_report import sheets
from .phase25 import Engine
from .rules import DECK, HAND_SIZES
from .simulator import Phase, Simulation

MASK = (1 << 32) - 1


def mix(x):
    x &= MASK
    x = ((x ^ (x >> 16)) * 0x7FEB352D) & MASK
    x = ((x ^ (x >> 15)) * 0x846CA68B) & MASK
    return x ^ (x >> 16)


def rotl(x, k):
    return ((x << k) & MASK) | (x >> (32 - k))


def deal(seed):
    a, b, c, d = (mix(seed ^ k) for k in (0, 0x8963E10A, 0x75E421F0, 0xC7935167))

    def below(n):
        nonlocal a, b, c, d
        x = (rotl(b * 5 & MASK, 7) * 9) & MASK
        t = b << 9 & MASK
        c ^= a
        d ^= b
        b ^= c
        a ^= d
        c ^= t
        d = rotl(d, 11)
        return (x * n) >> 32

    dealer = below(4)
    decks = []
    for _ in HAND_SIZES:
        cards = list(DECK)
        for i in range(59, 0, -1):
            j = below(i + 1)
            cards[i], cards[j] = cards[j], cards[i]
        decks.append(cards)
    return dealer, decks


class DecisionSeed:
    """Supply the same per-action seed through the historical policy adapters."""

    def getrandbits(self, bits):
        if bits != 32:
            raise ValueError("Invalid seed width")
        return self.value


def replay(tasks):
    with ExitStack() as stack:
        league, gauntlet = [
            stack.enter_context(Engine(tool=ROOT / "research" / name))
            for name in ("policy.mjs", "gauntletPolicy.mjs")
        ]
        random_source = DecisionSeed()
        for seed, names, order, *extra in tasks:
            # New schedules have completely separate randomness for decisions.
            decision_seed = extra[0] if extra else seed
            dealer, decks = deal(seed)
            policies = []
            for model in names:
                engine = gauntlet if model in TRAINED or ":" in model else league
                policies.append(engine.factory(model, BUDGETS.get(model, 64))(random_source))
            games = []
            for rot in range(4):
                seats = order[rot:] + order[:rot]
                sim = Simulation(first_dealer=dealer, decks=decks)
                stream = mix(decision_seed ^ ((rot + 1) * 0x9E3779B1))
                while sim.observations:
                    actions = {}
                    for view in sim.observations:
                        key = (
                            view.hand_number * 1024
                            + list(Phase).index(view.phase) * 256
                            + len(view.tricks) * 16
                            + len(view.table) * 4
                            + view.seat
                        )
                        random_source.value = mix(stream ^ (key * 0x85EBCA6B))
                        actions[view.seat] = policies[seats[view.seat]](view)
                    sim.step(actions)
                games.append(tuple(sim.result.scores[seats.index(i)] for i in range(4)))
            yield games


def check(root, field, qualifiers, shards):
    tasks, expected = [], []
    for shard in shards:
        rows = list(records(root, field, shard, qualifiers))
        j = random.Random(f"phase16-replay-{field}-{shard}").randrange(len(rows))
        tasks.append(list(schedule(field, shard, qualifiers))[j])
        expected.append(rows[j][2])
    for i, games in enumerate(replay(tasks)):
        if games != expected[i]:
            raise ValueError(
                f"Replay mismatch for {field} seed {tasks[i][0]}. Check Node 24.24.0 x64 is on PATH."
            )
    print(field, len(tasks) * 4, "games verified independently", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    args = parser.parse_args()
    with sheets(args.root) as root:
        check_all(root)


def check_all(root):
    qualifiers = None
    for field in ("gauntlet", "open", "elite", "champions"):
        check(root, field, qualifiers, range(CONFIG[field][1]))
        if field in ("open", "elite"):
            board = standings(root, field, qualifiers)
            qualifiers = [r["name"] for r in board[: 16 if field == "open" else 8]]


if __name__ == "__main__":
    main()
