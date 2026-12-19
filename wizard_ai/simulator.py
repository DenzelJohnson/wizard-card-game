"""Deterministic four-seat simulator with immutable, seat-specific observations."""

from __future__ import annotations

from collections.abc import Mapping
from enum import Enum
from random import Random
from typing import Callable, NamedTuple, Sequence, Union

from .rules import (
    DECK,
    HAND_SIZES,
    WIZARD,
    Suit,
    hand_points,
    legal_plays,
    suit_of,
    winner_offset,
)

SEATS = range(4)
Action = Union[int, Suit]


class Phase(Enum):
    TRUMP = "trump"
    BID = "bid"
    PLAY = "play"


class Trick(NamedTuple):
    leader: int
    cards: tuple[int, ...]  # clockwise, starting at leader
    winner: int


class HandResult(NamedTuple):
    dealer: int
    upcard: int
    trump: Suit | None
    bids: tuple[int, ...]
    tricks: tuple[Trick, ...]
    tricks_won: tuple[int, ...]
    points: tuple[int, ...]
    scores: tuple[int, ...]


class GameResult(NamedTuple):
    hands: tuple[HandResult, ...]
    scores: tuple[int, ...]

    @property
    def winners(self) -> tuple[int, ...]:
        best = max(self.scores)
        return tuple(seat for seat in SEATS if self.scores[seat] == best)


class Observation(NamedTuple):
    """Only this object goes to a policy. Seat-indexed fields use absolute seats."""

    seat: int
    phase: Phase
    legal_actions: tuple[Action, ...]
    hand: tuple[int, ...]
    hand_number: int
    dealer: int
    upcard: int
    trump: Suit | None
    bids: tuple[int, ...] | None
    scores: tuple[int, ...]
    tricks_won: tuple[int, ...]
    leader: int
    table: tuple[int, ...]
    tricks: tuple[Trick, ...]
    history: tuple[HandResult, ...]


Policy = Callable[[Observation], Action]


class Simulation:
    """One match. Pass a seed for repeatability or supply 13 ordered full decks."""

    def __init__(
        self,
        seed: int | None = None,
        *,
        first_dealer: int | None = None,
        decks: Sequence[Sequence[int]] | None = None,
    ):
        self._rng = Random(seed)
        random_dealer = self._rng.randrange(4)
        if first_dealer is None:
            first_dealer = random_dealer
        if type(first_dealer) is not int or first_dealer not in SEATS:
            raise ValueError("first_dealer must be a seat from 0 to 3")
        self._dealer = first_dealer
        self._decks = None
        if decks is not None:
            self._decks = tuple(tuple(deck) for deck in decks)
            if len(self._decks) != len(HAND_SIZES):
                raise ValueError("expected 13 decks")
            for index, deck in enumerate(self._decks):
                if any(type(c) is not int for c in deck) or tuple(sorted(deck)) != DECK:
                    raise ValueError(f"invalid 60-card deck for hand {index + 1}")

        self._history: tuple[HandResult, ...] = ()
        self._scores: tuple[int, ...] = (0,) * 4
        self._views: tuple[Observation, ...]
        self._deal()

    def _deal(self) -> None:
        index = len(self._history)
        size = HAND_SIZES[index]
        if self._decks is None:
            deck = list(DECK)
            self._rng.shuffle(deck)
        else:
            deck = list(self._decks[index])
        self._leader = (self._dealer + 1) % 4
        self._hands = [sorted(deck[(seat - self._leader) % 4 : 4 * size : 4]) for seat in SEATS]
        self._upcard = deck[4 * size]
        self._trump = suit_of(self._upcard)
        self._bids: tuple[int, ...] | None = None
        self._won = [0] * 4
        self._tricks: tuple[Trick, ...] = ()
        self._table: tuple[int, ...] = ()
        if self._upcard == WIZARD:
            self._views = (self._view(self._dealer, Phase.TRUMP, tuple(Suit)),)
        else:
            self._request_bids()

    def _view(self, seat: int, phase: Phase, actions: tuple[Action, ...]) -> Observation:
        return Observation(
            seat,
            phase,
            actions,
            tuple(self._hands[seat]),
            len(self._history) + 1,
            self._dealer,
            self._upcard,
            self._trump,
            self._bids,
            self._scores,
            tuple(self._won),
            self._leader,
            self._table,
            self._tricks,
            self._history,
        )

    def _request_bids(self) -> None:
        actions = tuple(range(len(self._hands[0]) + 1))
        self._views = tuple(self._view(seat, Phase.BID, actions) for seat in SEATS)

    def _request_play(self) -> None:
        seat = (self._leader + len(self._table)) % 4
        actions = legal_plays(self._hands[seat], self._table)
        self._views = (self._view(seat, Phase.PLAY, actions),)

    @property
    def observations(self) -> tuple[Observation, ...]:
        """Four simultaneous bidders, one acting seat, or empty at game end."""
        return self._views

    @property
    def result(self) -> GameResult:
        if self._views:
            raise RuntimeError("game is not finished")
        return GameResult(self._history, self._scores)

    def step(self, actions: Mapping[int, Action]) -> None:
        """Commit exactly the pending decisions together, or change nothing."""
        if not self._views:
            raise RuntimeError("game has already ended")
        if (
            not isinstance(actions, Mapping)
            or len(actions) != len(self._views)
            or any(type(k) is not int for k in actions)
        ):
            raise ValueError("expected one action per acting seat")
        actor = self._views[0]
        if actor.phase is Phase.BID:
            # Evaluate and validate the whole tuple before revealing any bid.
            self._bids = tuple(self._number(view, actions) for view in self._views)
            self._request_play()
        elif actor.phase is Phase.TRUMP:
            choice = actions.get(actor.seat)
            if not isinstance(choice, Suit):
                raise ValueError("dealer must choose one of the four suits")
            self._trump = choice
            self._request_bids()
        else:
            self._play(actor.seat, self._number(actor, actions))

    @staticmethod
    def _number(view: Observation, actions: Mapping[int, Action]) -> int:
        choice = actions.get(view.seat)
        if type(choice) is not int or choice not in view.legal_actions:
            raise ValueError(f"illegal or missing {view.phase.value} for seat {view.seat}")
        return choice

    def _play(self, seat: int, card: int) -> None:
        self._hands[seat].remove(card)
        self._table += (card,)
        if len(self._table) == 4:
            winner = (self._leader + winner_offset(self._table, self._trump)) % 4
            self._tricks += (Trick(self._leader, self._table, winner),)
            self._won[winner] += 1
            self._leader = winner
            self._table = ()
            if not self._hands[seat]:
                self._finish_hand()
                return
        self._request_play()

    def _finish_hand(self) -> None:
        bids = self._bids
        assert bids is not None
        points = tuple(hand_points(bids[i], self._won[i]) for i in SEATS)
        self._scores = tuple(self._scores[i] + points[i] for i in SEATS)
        self._history += (
            HandResult(
                self._dealer,
                self._upcard,
                self._trump,
                bids,
                self._tricks,
                tuple(self._won),
                points,
                self._scores,
            ),
        )
        if len(self._history) == len(HAND_SIZES):
            self._views = ()
        else:
            self._dealer = (self._dealer + 1) % 4
            self._deal()

    def run(self, policies: Sequence[Policy]) -> GameResult:
        """Finish a match using one observation-to-action function per seat."""
        if len(policies) != 4:
            raise ValueError("expected four seat policies")
        while self._views:
            self.step({view.seat: policies[view.seat](view) for view in self._views})
        return self.result
