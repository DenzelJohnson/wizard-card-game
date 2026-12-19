"""Pure rule functions for the four-seat training environment.

Suited card IDs are suit * 13 + rank - 2. Special cards share an ID
across copies, so policies cannot distinguish otherwise identical cards.
"""

from __future__ import annotations

from enum import Enum
from typing import Sequence


class Suit(Enum):
    CLUBS = 0
    DIAMONDS = 1
    HEARTS = 2
    SPADES = 3


JESTER = 52
WIZARD = 53
DECK = tuple(range(52)) + (JESTER,) * 4 + (WIZARD,) * 4
HAND_SIZES = (7, 6, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6, 7)
_SUITS = tuple(suit for suit in Suit for _ in range(13)) + (None, None)


def _check_card(card: int) -> None:
    if type(card) is not int or not 0 <= card <= WIZARD:
        raise ValueError("card must be an integer ID from 0 to 53")


def suit_of(card: int) -> Suit | None:
    _check_card(card)
    return _SUITS[card]


def rank_of(card: int) -> int | None:
    _check_card(card)
    return card % 13 + 2 if card < JESTER else None


def legal_plays(hand: Sequence[int], table: Sequence[int]) -> tuple[int, ...]:
    """Return unique legal actions for the next seat in play order."""
    choices = tuple(dict.fromkeys(hand))
    for card in table:
        if card == JESTER:
            continue
        # A wizard before any suited card frees everyone. A later wizard
        # cannot cancel the obligation created by a suited card.
        if card == WIZARD:
            break
        lead = _SUITS[card]
        if any(_SUITS[c] is lead for c in hand):
            return tuple(c for c in choices if c >= JESTER or _SUITS[c] is lead)
        break
    return choices


def winner_offset(cards: Sequence[int], trump: Suit | None) -> int:
    """Return the winner's position relative to the leader of a full trick."""
    best = 0  # Stays at the first jester if all four are jesters.
    for pos, card in enumerate(cards):
        if card == WIZARD:
            return pos
        if card == JESTER:
            continue
        current = cards[best]
        if current == JESTER:
            best = pos
        elif _SUITS[card] is _SUITS[current]:
            if card > current:
                best = pos
        elif _SUITS[card] is trump:
            best = pos
    return best


def hand_points(bid: int, won: int) -> int:
    return 20 + 10 * won if bid == won else -10 * abs(won - bid)
