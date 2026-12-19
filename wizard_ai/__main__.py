"""Batch smoke tests with random legal decisions, no learned strategy."""

from __future__ import annotations

import argparse
import json
from contextlib import nullcontext
from pathlib import Path
from random import Random
from time import perf_counter

from .simulator import Action, GameResult, Observation, Simulation
from .validation import verify


def simulate(seed: int) -> GameResult:
    # Keep the shuffle stream independent of how many decisions are sampled.
    rng = Random(f"actions-{seed}")

    def sample(view: Observation) -> Action:
        return rng.choice(view.legal_actions)

    return Simulation(seed=seed).run([sample] * 4)


def history_line(seed: int, result: GameResult) -> str:
    hands = []
    for hand in result.hands:
        record = hand._asdict()
        record["trump"] = hand.trump.name if hand.trump else None
        record["tricks"] = [trick._asdict() for trick in hand.tricks]
        hands.append(record)
    return json.dumps(
        {"seed": seed, "hands": hands, "scores": result.scores, "winners": result.winners},
        separators=(",", ":"),
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--games", type=int, default=1, help="number of complete matches")
    parser.add_argument("--seed", type=int, default=0, help="first seed, incremented once per game")
    parser.add_argument("--verify", action="store_true", help="independently replay every match")
    parser.add_argument("--history", type=Path, help="new JSON Lines file for completed games")
    args = parser.parse_args()
    if args.games < 1 or args.seed < 0:
        parser.error("games must be positive and seed must be nonnegative")

    hands = tricks = bids = plays = ties = 0
    start = perf_counter()
    try:
        with args.history.open("x", encoding="utf-8") if args.history else nullcontext() as log:
            for seed in range(args.seed, args.seed + args.games):
                result = simulate(seed)
                if args.verify:
                    verify(result, seed)
                if log is not None:
                    print(history_line(seed, result), file=log)
                hands += len(result.hands)
                ties += len(result.winners) > 1
                for hand in result.hands:
                    bids += len(hand.bids)
                    tricks += len(hand.tricks)
                    plays += sum(len(trick.cards) for trick in hand.tricks)
    except OSError as error:
        parser.error(str(error))
    elapsed = perf_counter() - start
    status = "verified" if args.verify else "simulated"
    unit = "game" if args.games == 1 else "games"
    tie_unit = "tie" if ties == 1 else "ties"
    print(f"{args.games:,} {unit} {status} in {elapsed:.3f}s ({args.games / elapsed:,.0f} games/s)")
    print(
        f"{hands:,} hands, {tricks:,} tricks, {plays:,} plays, {bids:,} bids, {ties:,} {tie_unit}"
    )


if __name__ == "__main__":
    main()
