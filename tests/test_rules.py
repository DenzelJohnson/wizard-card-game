import os
import unittest
from collections import Counter
from itertools import product

from wizard_ai import rules


class RulesTest(unittest.TestCase):
    def test_deck_and_ranks(self):
        self.assertEqual(len(rules.DECK), 60)
        self.assertEqual(len(rules.Suit), 4)
        self.assertEqual(
            Counter(rules.DECK),
            Counter(list(range(52)) + [rules.JESTER] * 4 + [rules.WIZARD] * 4),
        )
        for index, suit in enumerate(rules.Suit):
            for rank in range(2, 15):
                card = index * 13 + rank - 2
                self.assertIs(rules.suit_of(card), suit)
                self.assertEqual(rules.rank_of(card), rank)
        for special in (rules.JESTER, rules.WIZARD):
            self.assertIsNone(rules.suit_of(special))
            self.assertIsNone(rules.rank_of(special))

    def test_card_lookup_rejects_invalid_ids(self):
        for lookup in (rules.suit_of, rules.rank_of):
            for value in (-1, 54, True, 1.0):
                with self.assertRaises(ValueError):
                    lookup(value)

    def test_scoring_every_possible_bid_and_result(self):
        for bid, won in product(range(8), repeat=2):
            expected = (20 + 10 * bid) if bid == won else -10 * abs(bid - won)
            self.assertEqual(rules.hand_points(bid, won), expected)

    def test_follow_suit_including_after_a_wizard(self):
        j, w = rules.JESTER, rules.WIZARD
        hand = (0, 4, 13, 39, j, w, w)
        for table in ((1,), (1, w), (1, j), (j, 1, w), (j, j, 1)):
            with self.subTest(table=table):
                self.assertEqual(rules.legal_plays(hand, table), (0, 4, j, w))

    def test_no_suit_required_on_wizard_lead_only_jesters_or_void(self):
        j, w = rules.JESTER, rules.WIZARD
        hand = (0, 13, 39, j, j, w)
        for table in ((), (j,), (j, j), (w,), (w, 1), (j, w, 1), (26,)):
            with self.subTest(table=table):
                self.assertEqual(rules.legal_plays(hand, table), (0, 13, 39, j, w))

    def test_first_wizard_or_first_of_four_jesters_wins(self):
        j, w = rules.JESTER, rules.WIZARD
        for cards, offset in [
            ((j, j, j, j), 0),
            ((j, j, w, w), 2),
            ((2, w, w, 12), 1),
            ((w, w, w, w), 0),
            ((j, j, j, 0), 3),
        ]:
            self.assertEqual(rules.winner_offset(cards, rules.Suit.CLUBS), offset)

    def test_legal_options_for_every_suit_and_special_pattern(self):
        # The ranks are irrelevant to following suit. Vary which suits the
        # player holds and every possible sequence of up to three lead cards.
        j, w = rules.JESTER, rules.WIZARD
        for size in range(4):
            for pattern in product((0, 13, 26, 39, j, w), repeat=size):
                table = tuple(c + i if c < 52 else c for i, c in enumerate(pattern))
                first = next((c for c in pattern if c != j), w)
                for mask in range(16):
                    hand = [13 * s + 12 for s in range(4) if mask & (1 << s)] + [j, w]
                    follows = [c for c in hand if c < 52 and c // 13 == first // 13]
                    expected = follows + [j, w] if follows else hand
                    self.assertEqual(rules.legal_plays(hand, table), tuple(expected))

    def test_trick_winners_against_independent_oracle(self):
        # Independent oracle: find the first wizard, then filter by suit
        # and take a maximum. Include lows, middles and aces in every suit.
        j, w = rules.JESTER, rules.WIZARD
        ranks = range(13) if os.environ.get("WIZARD_ALL_RANKS") == "1" else (0, 6, 12)
        sample = [j, w] + [13 * s + r for s in range(4) for r in ranks]
        for cards in product(sample, repeat=4):
            normal = [c for c in cards if c < 52]
            if len(set(normal)) != len(normal):
                continue
            for trump in (None, *rules.Suit):
                if w in cards:
                    expected = cards.index(w)
                elif not normal:
                    expected = 0
                else:
                    trumps = [c for c in normal if trump and c // 13 == trump.value]
                    follows = [c for c in normal if c // 13 == normal[0] // 13]
                    expected = cards.index(max(trumps or follows))
                self.assertEqual(rules.winner_offset(cards, trump), expected, (cards, trump))


if __name__ == "__main__":
    unittest.main()
