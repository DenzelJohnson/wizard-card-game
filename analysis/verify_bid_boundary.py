"""Exact Wizard bid examples. Run from the project root with
python3 -m analysis.verify_bid_boundary

Seat 0 leads, seat 3 deals. Maximize own expected points for this hand.
No sampling, no knowledge of hidden cards when choosing a bid or lead.
"""
from fractions import Fraction
from itertools import combinations_with_replacement, permutations, product
from math import comb, prod

from wizard_ai.rules import (
    DECK, JESTER, WIZARD, Suit, hand_points, legal_plays, suit_of, winner_offset,
)


def heart(rank):
    return 13 * Suit.HEARTS.value + rank - 2


def hidden_deals(size):
    return prod(comb(59 - size - i * size, size) for i in range(3))


def one_card():
    # A Wizard is up. With special cards the matching dealer calls spades.
    # Condition on hearing hearts. Seat 3 plays last.
    unseen = list(DECK)
    unseen.remove(WIZARD)
    unseen.remove(heart(7))
    totals = [0, 0]
    wins = [0, 0]
    for others in permutations(unseen, 3):
        won = winner_offset((heart(7),) + others, Suit.HEARTS) == 0
        totals[0] += 1
        wins[0] += won
        if suit_of(others[-1]) == Suit.HEARTS:
            totals[1] += 1
            wins[1] += won
    assert totals[0] == hidden_deals(1)
    for i, policy in enumerate(('Always hearts', 'Match suit, else spades')):
        p = Fraction(wins[i], totals[i])
        assert p == (Fraction(comb(48, 3), comb(58, 3)),
                     Fraction(5 * comb(47, 2), 12 * comb(57, 2)))[i]
        print(f'{policy}: P(win) = {p} = {float(p):.4%}, bid {int(p > Fraction(3, 7))}')


# A heart on both tricks means only Wizards and hearts can beat us.
# The exact order within 5-K can change the opposing leader, but never
# whether we win. The second trick is forced and we always play trump.
GROUPS = (
    [JESTER] * 4,
    [c for c in DECK if suit_of(c) not in (None, Suit.HEARTS)],
    [heart(3)],
    [heart(r) for r in range(5, 14)],
    [WIZARD] * 4,
)


def weighted_deals():
    # Unordered pair per opponent, distinct seats. Count physical copies.
    pairs = list(combinations_with_replacement(range(len(GROUPS)), 2))
    for seats in product(pairs, repeat=3):
        left = list(map(len, GROUPS))
        weight = 1
        hands = []
        for a, b in seats:
            ways = comb(left[a], 2) if a == b else left[a] * left[b]
            if not ways:
                break
            weight *= ways
            hand = []
            for group in (a, b):
                left[group] -= 1
                hand.append(GROUPS[group][left[group]])
            hands.append(hand)
        else:
            yield hands, weight


def priority(card):
    if card == WIZARD:
        return 100
    if card == JESTER:
        return -1
    return card if suit_of(card) == Suit.HEARTS else 0


def count_wins(lead, saved, opponents, choose):
    table = [lead]
    last = [saved]
    for hand in opponents:
        card = choose(legal_plays(hand, table), key=priority)
        table.append(card)
        last.append(hand[1] if hand[0] == card else hand[0])
    leader = winner_offset(table, Suit.HEARTS)
    second = (leader + winner_offset(last[leader:] + last[:leader], Suit.HEARTS)) % 4
    return int(leader == 0) + int(second == 0)


def two_cards():
    assert sorted(sum(GROUPS, []) + [heart(2), heart(4), heart(14)]) == sorted(DECK)
    for label, choose in [('Strong first', max), ('Weak first', min)]:
        best = {}
        for lead, saved in permutations((heart(4), heart(14))):
            counts = [0] * 3
            for hands, weight in weighted_deals():
                counts[count_wins(lead, saved, hands, choose)] += weight
            assert sum(counts) == hidden_deals(2)
            name = '4H' if lead == heart(4) else 'AH'
            print(f'{label}, lead {name}, deals winning 0/1/2: {counts}')
            for bid in range(3):
                total = sum(n * hand_points(bid, w) for w, n in enumerate(counts))
                ev = Fraction(total, sum(counts))
                if bid not in best or ev > best[bid][0]:
                    best[bid] = (ev, name)
        for bid, (ev, name) in best.items():
            print(f'  Bid {bid}, best lead {name}, expected points {float(ev):+.6f}')
        print('  Optimal bid:', max(best, key=lambda bid: best[bid][0]))


if __name__ == '__main__':
    for h in range(1, 8):
        print(f'{h} card(s): {hidden_deals(h):,} possible physical deals')
    one_card()
    two_cards()
