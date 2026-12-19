"""Observation-only benchmark policies. Each factory gets a private RNG."""

from __future__ import annotations

from random import Random
from typing import Callable, Iterator, Sequence, cast

from .rules import DECK, JESTER, WIZARD, Suit, hand_points, legal_plays, winner_offset
from .simulator import Action, Observation, Phase, Policy

Factory = Callable[[Random], Policy]
_TRUMPS = (None, *Suit)
# Card strength when choosing which resources to spend or preserve.
_POWER = {
    trump: tuple(c % 13 + (13 if trump and c // 13 == trump.value else 0) for c in range(52))
    + (-1, 26)
    for trump in _TRUMPS
}


def _suit(hand: Sequence[int]) -> Suit:
    weights = [0] * 4
    for c in hand:
        if c < JESTER:
            weights[c // 13] += 13 + c % 13
    return Suit(max(range(len(weights)), key=weights.__getitem__))


def basic(view: Observation) -> Action:
    """Count likely winners. Spend the strongest card until the target is met."""
    if view.phase is Phase.TRUMP:
        return _suit(view.hand)
    power = _POWER[view.trump]
    if view.phase is Phase.BID:
        return sum(power[c] >= 23 or power[c] == 12 for c in view.hand)
    assert view.bids is not None
    choose = max if view.bids[view.seat] > view.tricks_won[view.seat] else min
    return choose(cast("tuple[int, ...]", view.legal_actions), key=power.__getitem__)


def _weight(strength: int, no_trump: bool) -> float:
    if strength == 26:
        return 1.0
    if strength == -1:
        return 0.0
    if strength >= 13:
        return 0.22 + (strength - 13) * 0.05
    return (0.63 if no_trump else 0.36) * (strength / 12) ** 4


_WEIGHTS = {t: tuple(_weight(p, t is None) for p in _POWER[t]) for t in _TRUMPS}


def _estimate(hand: Sequence[int], trump: Suit | None, leads: bool) -> int:
    weights = _WEIGHTS[trump]
    return int(sum(weights[c] for c in hand) + (0.67 if leads else 0.46))


def _tactic(choices: Sequence[int], table: tuple[int, ...], trump: Suit | None, need: int) -> int:
    """Take a trick economically when possible, shed dangerous cards when safe."""
    power = _POWER[trump].__getitem__
    if len(choices) == 1:
        return choices[0]
    if not table:
        return (max if need > 0 else min)(choices, key=power)
    winners = [c for c in choices if winner_offset(table + (c,), trump) == len(table)]
    if need > 0:
        if not winners:
            return min(choices, key=power)
        return (min if len(table) == 3 else max)(winners, key=power)
    losers = [c for c in choices if c not in winners]
    return max(losers, key=power) if losers else min(choices, key=power)


def intermediate(view: Observation) -> Action:
    """Estimate fractional winners and react to the current trick."""
    if view.phase is Phase.TRUMP:
        return _suit(view.hand)
    if view.phase is Phase.BID:
        return _estimate(view.hand, view.trump, view.seat == view.leader)
    assert view.bids is not None
    return _tactic(
        cast("tuple[int, ...]", view.legal_actions),
        view.table,
        view.trump,
        view.bids[view.seat] - view.tricks_won[view.seat],
    )


def known_voids(view: Observation) -> tuple[set[int], ...]:
    """Suits a player has proved missing, including on the unfinished trick."""
    voids: tuple[set[int], ...] = (set(), set(), set(), set())

    def observe(leader: int, cards: tuple[int, ...]) -> None:
        suit = None
        for index, card in enumerate(cards):
            if card == WIZARD and suit is None:
                return
            if card >= JESTER:
                continue
            if suit is None:
                suit = card // 13
            elif card // 13 != suit:
                voids[(leader + index) % 4].add(suit)

    for trick in view.tricks:
        observe(trick.leader, trick.cards)
    observe(view.leader, view.table)
    return voids


def _unseen(view: Observation) -> list[int]:
    cards = list(DECK)
    cards.remove(view.upcard)
    for c in view.hand + view.table:
        cards.remove(c)
    for trick in view.tricks:
        for c in trick.cards:
            cards.remove(c)
    return cards


def _advanced_bid(view: Observation) -> int:
    hand = view.hand
    leads = view.seat == view.leader
    if len(hand) == 1:
        card = hand[0]
        if card >= JESTER:
            return int(card == WIZARD)
        if view.trump is None:
            if not leads:
                return 0
        elif card // 13 != view.trump.value:
            return 0
        # For a trump or a no-trump lead, any higher suited card or Wizard
        # beats us. Under a uniform hidden deal the points threshold is
        # P(win) > 3/7, equivalent to at most 14 beaters among 58 unseen.
        higher = 12 - card % 13
        if view.upcard // 13 == card // 13 and view.upcard > card:
            higher -= 1
        return int(higher + 4 - (view.upcard == WIZARD) <= 14)

    if view.trump is None:
        return _estimate(hand, None, leads)
    trumps = [c for c in hand if c // 13 == view.trump.value]
    # Long trump suits have control after the other trumps are exhausted.
    # A lone medium trump is more disposable in a longer hand.
    length = len(trumps)
    bonus = min(0.18, 0.10 * (length - 1))
    if length == 1 and len(hand) >= 4:
        bonus = -0.17
    value = sum(min(1.0, 0.27 + (c % 13) * 0.05 + bonus) for c in trumps)
    value += hand.count(WIZARD)
    value += sum(0.27 * ((c % 13) / 12) ** 4 for c in hand if c < JESTER and c not in trumps)
    return int(value + (0.58 if leads else 0.46))


def advanced(view: Observation) -> Action:
    """Track outstanding high cards, proven voids and opponents still chasing."""
    if view.phase is Phase.BID:
        return _advanced_bid(view)
    if view.phase is not Phase.PLAY or len(view.legal_actions) == 1:
        return intermediate(view)
    assert view.bids is not None
    need = view.bids[view.seat] - view.tricks_won[view.seat]
    choices = cast("tuple[int, ...]", view.legal_actions)
    future = [(view.leader + i) % 4 for i in range(len(view.table) + 1, 4)]
    if not future or WIZARD in view.table:
        return intermediate(view)
    chasing = [s for s in future if view.bids[s] > view.tricks_won[s]]
    voids = known_voids(view)
    unseen = set(_unseen(view))
    trump = view.trump.value if view.trump else -1

    def danger(c: int) -> float:
        if c >= JESTER:
            return 100.0 if c == WIZARD else -100.0
        suit = c // 13
        higher = sum(x in unseen for x in range(c + 1, 13 * (suit + 1)))
        if suit == trump:
            return 22 - higher
        # Prefer suits that active opponents cannot easily trump.
        exposed = sum(suit in voids[s] and trump not in voids[s] for s in chasing)
        return 12 - higher - (5 * exposed if trump >= 0 else 0)

    if not view.table:
        if need <= 0:
            return min(choices, key=danger)
        if need <= view.hand.count(WIZARD):
            return WIZARD
        # Lead a vulnerable high card first and retain a guaranteed entry.
        ordinary = [c for c in choices if c != WIZARD]
        return max(ordinary, key=danger)
    winning = [
        c for c in choices if winner_offset(view.table + (c,), view.trump) == len(view.table)
    ]
    losing = [c for c in choices if c not in winning]
    if need <= 0:
        if losing:
            return max(losing, key=danger)
        return min(winning, key=danger) if chasing else max(winning, key=danger)
    if not winning:
        return min(losing, key=danger)
    if chasing:
        return max(winning, key=danger)
    return min(winning, key=danger)


def sample_hands(view: Observation, rng: Random, samples: int) -> Iterator[list[list[int]]]:
    """Draw possible remaining hands without replacement, leaving stock undealt.

    Reject allocations inconsistent with proven voids. Bound retries so a
    heavily constrained endgame can always fall back to the heuristic.
    """
    pool = _unseen(view)
    voids = known_voids(view)
    seats = [(view.seat + i) % 4 for i in range(1, 4)]
    sizes = [len(view.hand) - int(i >= 3 - len(view.table)) for i in range(3)]
    count = sum(sizes)
    accepted = 0
    for _ in range(samples * 12):
        draw = rng.sample(pool, count)
        hands = [[], [], [], []]  # type: list[list[int]]
        hands[view.seat] = list(view.hand)
        start = 0
        for s, size in zip(seats, sizes):
            cards = draw[start : start + size]
            if voids[s] and any(c // 13 in voids[s] for c in cards):
                break
            hands[s] = cards
            start += size
        else:
            yield hands
            accepted += 1
            if accepted == samples:
                return


def _finish(
    view: Observation, world: list[list[int]], bids: Sequence[int], first: int | None
) -> int:
    """Simulate to hand end. Each simulated actor uses only its own cards and public play."""
    hands = [hand.copy() for hand in world]
    won = list(view.tricks_won)
    table = view.table
    leader = view.leader
    while hands[view.seat] or table:
        seat = (leader + len(table)) % 4
        hand = hands[seat]
        if first is not None:
            card = first
            first = None
        elif len(hand) == 1:
            card = hand[0]
        else:
            legal = legal_plays(hand, table) if table else hand
            card = _tactic(legal, table, view.trump, bids[seat] - won[seat])
        hand.remove(card)
        table += (card,)
        if len(table) == 4:
            leader = (leader + winner_offset(table, view.trump)) % 4
            won[leader] += 1
            table = ()
    return hand_points(bids[view.seat], won[view.seat])


def statistical(view: Observation, rng: Random, samples: int) -> Action:
    """Compare bids and short endgames by simulated hand points."""
    fallback = advanced(view)
    if view.phase is Phase.TRUMP or len(view.hand) == 1 or len(view.legal_actions) == 1:
        return fallback
    assert isinstance(fallback, int)
    bidding = view.phase is Phase.BID
    if not bidding and len(view.hand) > 3:
        return fallback
    if bidding:
        choices = list(range(max(0, fallback - 1), min(len(view.hand), fallback + 1) + 1))
    else:
        choices = list(cast("tuple[int, ...]", view.legal_actions))
    # Reuse the same worlds for every candidate. Shrink noisy estimates toward
    # the reference tactic by a small, fixed point bonus in the aggregate.
    totals = {c: 0 for c in choices}
    totals[fallback] = 20
    for world in sample_hands(view, rng, samples):
        if bidding:
            bids = [_estimate(hand, view.trump, s == view.leader) for s, hand in enumerate(world)]
            for bid in choices:
                bids[view.seat] = bid
                totals[bid] += _finish(view, world, bids, None)
        else:
            assert view.bids is not None
            for card in choices:
                totals[card] += _finish(view, world, view.bids, card)
    return max(totals, key=totals.__getitem__)


def benchmarks(samples: int = 16) -> dict[str, Factory]:
    if type(samples) is not int or samples < 1:
        raise ValueError("samples must be a positive integer")
    return {
        "random": lambda rng: lambda view: rng.choice(view.legal_actions),
        "basic": lambda rng: basic,
        "intermediate": lambda rng: intermediate,
        "advanced": lambda rng: advanced,
        "statistical": lambda rng: lambda view: statistical(view, rng, samples),
    }
