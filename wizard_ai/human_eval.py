"""Validate anonymized, volunteered Wizard score sheets and print aggregate JSON."""

from __future__ import annotations

import argparse
import json
import re
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path

from .rules import HAND_SIZES, hand_points

MODELS = ("amazo", "amazo-1", "amazo-2")
FIELDS = {"source", "match_id", "model", "humans", "expertise", "hands", "scores"}


def _object(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("duplicate JSON field")
    return obj


def valid_id(value):
    return isinstance(value, str) and re.fullmatch("[0-9a-f]{16}", value) is not None


def _four(values):
    return isinstance(values, list) and len(values) == 4


def _validate(game):
    if not isinstance(game, dict) or set(game) != FIELDS:
        raise ValueError("expected exactly the score sheet fields in reports/human-evaluation.md")
    if game["source"] != "consented-human" or not valid_id(game["match_id"]):
        raise ValueError("missing human participation declaration or invalid match ID")
    if game["model"] not in MODELS or game["expertise"] not in ("self-reported-experts", "other"):
        raise ValueError("invalid model or expertise category")
    seats = game["humans"]
    if not _four(seats) or any(s is not None and not valid_id(s) for s in seats):
        raise ValueError("expected four volunteer IDs or nulls in seat order")
    people = [s for s in seats if s is not None]
    if len(people) not in (1, 3) or len(set(people)) != len(people):
        raise ValueError("expected one or three distinct volunteers")

    hands = game["hands"]
    if not isinstance(hands, list) or len(hands) != len(HAND_SIZES):
        raise ValueError("expected thirteen completed hands")
    scores, hits = [0] * 4, [0] * 4
    for i, (hand, size) in enumerate(zip(hands, HAND_SIZES), 1):
        if not isinstance(hand, dict) or set(hand) != {"bids", "tricks"}:
            raise ValueError(f"hand {i} must contain only bids and tricks")
        for name, values in hand.items():
            if not _four(values) or any(type(v) is not int or not 0 <= v <= size for v in values):
                raise ValueError(f"hand {i} needs four integer {name} from 0 to {size}")
        if sum(hand["tricks"]) != size:
            raise ValueError(f"hand {i} must award exactly {size} tricks")
        for seat, (bid, won) in enumerate(zip(hand["bids"], hand["tricks"])):
            scores[seat] += hand_points(bid, won)
            hits[seat] += bid == won
    final = game["scores"]
    if not _four(final) or any(type(s) is not int for s in final) or final != scores:
        raise ValueError("final scores disagree with the thirteen hands")
    return people, hits


@dataclass
class _Results:
    appearances: int = 0
    outright: int = 0
    shared: int = 0
    twelfths: int = 0
    points: int = 0
    hits: int = 0

    def add(self, score, hits, credit):
        self.appearances += 1
        self.outright += credit == 12
        self.shared += 0 < credit < 12
        self.twelfths += credit
        self.points += score
        self.hits += hits

    def summary(self):
        return {
            "appearances": self.appearances,
            "outright_first": self.outright,
            "shared_first": self.shared,
            "win_share": self.twelfths / (12 * self.appearances),
            "mean_score": self.points / self.appearances,
            "bid_accuracy": self.hits / (len(HAND_SIZES) * self.appearances),
        }


@dataclass
class _Group:
    matches: int = 0
    volunteers: set = field(default_factory=set)
    seats: list = field(default_factory=lambda: [0] * 4)
    model: _Results = field(default_factory=_Results)
    human: _Results = field(default_factory=_Results)

    def add(self, game, people, hits):
        self.matches += 1
        self.volunteers.update(people)
        scores = game["scores"]
        best = max(scores)
        # Twelfths divide evenly among any number of tied winners at a four-seat table.
        share = 12 // scores.count(best)
        for i, person in enumerate(game["humans"]):
            self.seats[i] += person is None
            results = self.model if person is None else self.human
            results.add(scores[i], hits[i], share if scores[i] == best else 0)

    def summary(self, model, expertise, humans_per_match):
        bots, people = self.model.summary(), self.human.summary()
        return {
            "model": model,
            "expertise": expertise,
            "humans_per_match": humans_per_match,
            "matches": self.matches,
            "unique_volunteers": len(self.volunteers),
            "model_seat_counts": self.seats,
            "model_results": bots,
            "human_results": people,
            "share_gap": bots["win_share"] - people["win_share"],
        }


def evaluate(lines):
    """Reject the entire batch on an invalid record. Never print participant IDs."""
    matches, volunteers = set(), set()
    groups = defaultdict(_Group)
    for number, line in enumerate(lines, 1):
        try:
            game = json.loads(line, object_pairs_hook=_object)
            people, hits = _validate(game)
            if game["match_id"] in matches:
                raise ValueError("duplicate match ID")
        except ValueError as exc:
            raise ValueError(f"line {number}: {exc}") from exc
        matches.add(game["match_id"])
        volunteers.update(people)
        groups[game["model"], game["expertise"], len(people)].add(game, people, hits)
    return {
        "evidence": "Volunteer declarations only. Participation and expertise are unverified.",
        "matches": len(matches),
        "unique_volunteers": len(volunteers),
        "groups": [groups[key].summary(*key) for key in sorted(groups)],
    }


def _records(paths):
    for path in paths:
        with path.open(encoding="utf-8") as stream:
            yield from stream


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sheets", nargs="+", type=Path, help="UTF-8 JSONL score sheets")
    args = parser.parse_args()
    try:
        result = evaluate(_records(args.sheets))
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
