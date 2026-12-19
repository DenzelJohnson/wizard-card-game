"""Independent replay checks for games dealt with Simulation(seed=...)."""

from __future__ import annotations

from random import Random

from .rules import Suit
from .simulator import GameResult


def verify(result: GameResult, seed: int) -> None:
    """Re-deal a normal seeded match and check its public log from scratch.

    Intentionally does not call simulator rule functions or share its deck
    and schedule constants. A forced first dealer or custom decks are outside
    this check. Raise ValueError at the first inconsistency.
    """
    rng = Random(seed)
    dealer = rng.randrange(4)
    scores = [0] * 4
    hand_number = 0

    def check(ok: bool, detail: str) -> None:
        if not ok:
            raise ValueError(f"seed {seed}, hand {hand_number}: {detail}")

    check(len(result.hands) == 13, "wrong hand count")
    for hand_number, hand in enumerate(result.hands, 1):
        size = abs(7 - hand_number) + 1
        check(hand.dealer == dealer, "wrong dealer")
        check(len(hand.tricks) == size, "wrong trick count")
        deck = list(range(52)) + [52] * 4 + [53] * 4
        rng.shuffle(deck)
        remaining: list[list[int]] = [[], [], [], []]
        for i in range(size * 4):
            remaining[(dealer + 1 + i) % 4].append(deck[i])
        upcard = deck[size * 4]
        check(hand.upcard == upcard, "wrong upcard")
        if upcard == 53:
            check(isinstance(hand.trump, Suit), "dealer must choose a suit")
        elif upcard == 52:
            check(hand.trump is None, "jester requires no trump")
        else:
            check(hand.trump == Suit(upcard // 13), "wrong trump")
        trump = -1 if hand.trump is None else hand.trump.value
        check(
            len(hand.bids) == 4 and all(type(b) is int and 0 <= b <= size for b in hand.bids),
            "invalid bids",
        )

        leader = (dealer + 1) % 4
        won = [0] * 4
        for trick in hand.tricks:
            cards = trick.cards
            check(trick.leader == leader and len(cards) == 4, "invalid trick or lead")
            # First non-jester establishes the suit, unless it is a wizard.
            opening = next((c for c in cards if c != 52), 53)
            lead = opening // 13 if opening < 52 else -1
            for offset, card in enumerate(cards):
                holding = remaining[(leader + offset) % 4]
                check(card in holding, "card not held")
                if card < 52 and card // 13 != lead:
                    check(all(c // 13 != lead for c in holding), "failed to follow suit")
                holding.remove(card)

            if 53 in cards:
                best = cards.index(53)
            elif opening == 53:  # all jesters
                best = 0
            else:
                trumps = [c for c in cards if c // 13 == trump]
                follows = [c for c in cards if c // 13 == lead]
                best = cards.index(max(trumps or follows))
            leader = (leader + best) % 4
            check(trick.winner == leader, "wrong winner")
            won[leader] += 1

        check(tuple(won) == hand.tricks_won, "wrong trick totals")
        points = []
        for seat, bid in enumerate(hand.bids):
            error = abs(bid - won[seat])
            points.append(-10 * error if error else (2 + bid) * 10)
            scores[seat] += points[-1]
        check(tuple(points) == hand.points, "wrong points")
        check(tuple(scores) == hand.scores, "wrong running scores")
        dealer = (dealer + 1) % 4

    check(tuple(scores) == result.scores, "wrong final totals")
    check(
        tuple(i for i, s in enumerate(scores) if s == max(scores)) == result.winners,
        "wrong final winners",
    )
