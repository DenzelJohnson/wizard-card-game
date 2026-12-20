"""Run one consented, pass-and-play Wizard match in a private, moderated terminal."""

from __future__ import annotations

import argparse
import getpass
import json
import os
import secrets
import sys
from contextlib import contextmanager
from pathlib import Path
from random import Random

from .human_eval import MODELS, evaluate, valid_id
from .phase25 import Engine
from .rules import JESTER, WIZARD, Suit, rank_of, suit_of
from .simulator import SEATS, Observation, Phase, Simulation
from .validation import verify

ROOT = Path(__file__).resolve().parents[1]


@contextmanager
def _private_screen(seat):
    input(f"Seat {seat} only. Press Enter when no one else can see the screen. ")
    print("\x1b[?1049h\x1b[2J\x1b[H", end="", flush=True)
    try:
        yield
    finally:
        print("\x1b[2J\x1b[H\x1b[?1049l", end="", flush=True)


def check_in(seats):
    humans = [None] * 4
    experts = True
    for seat in seats:
        with _private_screen(seat):
            print("This study saves your random volunteer code, the table's self-reported")
            print("experience category, bids, trick counts and scores for aggregate analysis.")
            print("No names. You can stop before the end with Ctrl+C and no sheet is saved.")
            if input("Type YES to participate, or press Enter to decline. ") != "YES":
                raise ValueError("participation declined")
            code = getpass.getpass("Returning volunteer code (Enter for a new one) ").strip()
            if not code:
                code = secrets.token_hex(8)
                input(f"Keep your code for later games in this study. {code}  Press Enter. ")
            if not valid_id(code) or code in humans:
                raise ValueError("invalid or repeated volunteer code")
            humans[seat] = code
            answer = input("Do you consider yourself an expert Wizard player? [y/N] ")
            experts = experts and answer.lower() in ("y", "yes")
    return humans, "self-reported-experts" if experts else "other"


def _card(card):
    if card == WIZARD:
        return "Wizard"
    if card == JESTER:
        return "Jester"
    rank, suit = rank_of(card), suit_of(card)
    assert rank is not None and suit is not None
    label = {11: "J", 12: "Q", 13: "K", 14: "A"}.get(rank, str(rank))
    return label + "CDHS"[suit.value]


def _plays(leader, cards):
    return " ".join(f"{(leader + i) % 4}={_card(c)}" for i, c in enumerate(cards))


def _tricks(tricks):
    return [
        f"Trick {i}   {_plays(t.leader, t.cards)}   won by {t.winner}"
        for i, t in enumerate(tricks, 1)
    ]


def display(view: Observation):
    """Format one player's own cards and public information only."""
    trump = view.trump.name.lower() if view.trump else "none"
    if view.phase is Phase.TRUMP:
        trump = "dealer to choose"
    lines = [
        f"Hand {view.hand_number}/13   Seat {view.seat}   Dealer {view.dealer}",
        f"Upcard {_card(view.upcard)}   Trump {trump}",
        f"Scores {view.scores}   Seat order 0, 1, 2, 3",
        f"Bids {view.bids or 'sealed'}   Won {view.tricks_won}",
    ]
    if view.history:
        last = view.history[-1]
        lines.append(f"Last hand   bids {last.bids}   tricks {last.tricks_won}")
    lines.extend(_tricks(view.tricks))
    if view.phase is Phase.PLAY:
        lines.append(f"Lead {view.leader}   Table {_plays(view.leader, view.table)}")
    lines.append("Your cards   " + " ".join(map(_card, view.hand)))

    def label(action):
        if isinstance(action, Suit):
            return action.name.lower()
        return _card(action) if view.phase is Phase.PLAY else str(action)

    lines.append("  ".join(f"[{i}] {label(a)}" for i, a in enumerate(view.legal_actions)))
    return "\n".join(lines)


def private_choice(view: Observation):
    with _private_screen(view.seat):
        print(display(view))
        choices = {str(i): action for i, action in enumerate(view.legal_actions)}
        while True:
            option = getpass.getpass(
                f"Choose {view.phase.value} by number, S for scores or H1, H2… for a past hand. "
            ).lower()
            if option in choices:
                return choices[option]
            if option == "s":
                for i, hand in enumerate(view.history, 1):
                    print(f"Hand {i}   bids {hand.bids}   won {hand.tricks_won}   {hand.scores}")
            elif option in {f"h{i}" for i in range(1, view.hand_number)}:
                hand = view.history[int(option[1:]) - 1]
                trump = hand.trump.name.lower() if hand.trump else "none"
                print(f"Hand {option[1:]}   Trump {trump}   Bids {hand.bids}")
                print("\n".join(_tricks(hand.tricks)))
            else:
                print("Use one of the bracketed numbers.")
                continue
            input("Press Enter to return to this turn. ")
            print(display(view))


def _valid_seats(seats):
    return (
        len(seats) in (1, 3)
        and all(type(s) is int and s in SEATS for s in seats)
        and len(set(seats)) == len(seats)
    )


def play(model, seats, choose):
    if model not in MODELS or not _valid_seats(seats):
        raise ValueError("choose one Amazo variant and one or three distinct human seats")
    seed = secrets.randbits(128)
    with Engine(tool=ROOT / "research/gauntletPolicy.mjs") as engine:
        policies = [
            choose if seat in seats else engine.factory(model, 64)(Random(secrets.randbits(128)))
            for seat in SEATS
        ]
        result = Simulation(seed).run(policies)
    verify(result, seed)
    return result


def score_sheet(result, model, humans, expertise):
    return {
        "source": "consented-human",
        "match_id": secrets.token_hex(8),
        "model": model,
        "humans": humans,
        "expertise": expertise,
        "hands": [{"bids": list(h.bids), "tricks": list(h.tricks_won)} for h in result.hands],
        "scores": list(result.scores),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", required=True, choices=MODELS)
    parser.add_argument("--humans", required=True, nargs="+", type=int, choices=SEATS)
    parser.add_argument("--out", type=Path, default=Path("runs/human"), help="study directory")
    args = parser.parse_args()
    seats = args.humans
    if not _valid_seats(seats):
        parser.error("specify one or three distinct human seats")
    if not (sys.stdin.isatty() and sys.stdout.isatty()) or os.getenv("TERM") == "dumb":
        parser.error("use an interactive terminal with alternate-screen support")
    for name in sorted({"amazo", args.model}):
        checkpoint = ROOT / "research" / "weights" / (name + ".json")
        if not checkpoint.is_file():
            parser.error(f"missing research weights at {checkpoint}")
    try:
        args.out.mkdir(mode=0o700, parents=True, exist_ok=True)
        print("Human seats", seats, "  Computer seats", sorted(set(SEATS) - set(seats)))
        humans, expertise = check_in(seats)
        result = play(args.model, seats, private_choice)
        record = score_sheet(result, args.model, humans, expertise)
        line = json.dumps(record, separators=(",", ":"))
        evaluate([line])
        path = args.out / (record["match_id"] + ".jsonl")
        with open(path, "x", encoding="utf-8", opener=lambda p, f: os.open(p, f, 0o600)) as out:
            print(line, file=out)
        print("Final scores", result.scores, "  Winning seats", result.winners)
        print("Saved", path)
    except (EOFError, KeyboardInterrupt):
        parser.exit(1, "\nSession stopped.\n")
    except (OSError, ValueError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
