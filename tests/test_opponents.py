import unittest
from collections import Counter
from random import Random

from wizard_ai import JESTER, WIZARD, Phase, Simulation, Suit, Trick
from wizard_ai.opponents import (
    _finish,
    advanced,
    basic,
    benchmarks,
    intermediate,
    known_voids,
    sample_hands,
)
from wizard_ai.rules import DECK
from wizard_ai.validation import verify


def bid_view(*cards, trump=Suit.HEARTS):
    return (
        Simulation(seed=0, decks=[DECK] * 13, first_dealer=3)
        .observations[0]
        ._replace(
            hand=cards,
            legal_actions=tuple(range(len(cards) + 1)),
            trump=trump,
        )
    )


def play_view(*cards, table=(), bid=1, tricks=()):
    return bid_view(*cards)._replace(
        phase=Phase.PLAY,
        table=table,
        legal_actions=cards,
        leader=-len(table) % 4,
        bids=(bid, 1, 1, 1),
        tricks=tricks,
    )


class OpponentTest(unittest.TestCase):
    def test_roster_and_full_games(self):
        roster = benchmarks(samples=5)
        self.assertEqual(
            set(roster), {"random", "basic", "intermediate", "advanced", "statistical"}
        )
        for name, make in roster.items():
            with self.subTest(name=name):

                def run(make=make):
                    return Simulation(seed=22).run([make(Random(i)) for i in range(4)])

                result = run()
                verify(result, seed=22)
                self.assertEqual(result, run())
        with self.assertRaises(ValueError):
            benchmarks(samples=0)

    def test_nonrandom_bots_recognize_certain_cards_and_trump(self):
        for name, make in benchmarks(samples=4).items():
            if name == "random":
                continue
            bot = make(Random(43))
            with self.subTest(name=name):
                self.assertEqual(bot(bid_view(JESTER)), 0)
                self.assertEqual(bot(bid_view(WIZARD)), 1)
                view = bid_view(13, 21, 25, 3)._replace(
                    phase=Phase.TRUMP,
                    legal_actions=tuple(Suit),
                    upcard=WIZARD,
                    trump=None,
                )
                self.assertIs(bot(view), Suit.DIAMONDS)

    def test_basic_chases_only_until_target(self):
        self.assertEqual(basic(bid_view(12, 13, WIZARD, 37, JESTER)), 3)
        view = play_view(0, WIZARD, bid=1)
        self.assertEqual(basic(view), WIZARD)
        self.assertEqual(basic(view._replace(tricks_won=(1, 0, 0, 0))), 0)

    def test_budget_winners_and_discard_dangerous_losers(self):
        for policy in [intermediate, advanced]:
            # Playing last, a 7 beats the 6 and preserves the ace.
            self.assertEqual(policy(play_view(5, 12, table=(2, 4, 0))), 5)
            # Already on target, discard the risky queen underneath an ace.
            self.assertEqual(policy(play_view(0, 10, table=(12, 5, 1), bid=0)), 10)
            # Do not throw away a wizard if unable to win the current trick.
            self.assertEqual(policy(play_view(0, WIZARD, table=(WIZARD,))), 0)

    def test_advanced_one_card_bid_uses_points_threshold(self):
        # With hearts as trump, the 3 has ten higher unseen trumps if the
        # flipped card is the ace. The 14 beaters include four Wizards.
        view = bid_view(27)._replace(upcard=38)
        self.assertEqual(advanced(view), 1)
        self.assertEqual(advanced(view._replace(hand=(26,))), 0)
        self.assertEqual(advanced(view._replace(upcard=26)), 0)
        no_trump = bid_view(3, trump=None)._replace(upcard=JESTER)
        self.assertEqual(advanced(no_trump), 1)
        self.assertEqual(advanced(no_trump._replace(leader=1)), 0)

    def test_advanced_accounts_for_length_in_trump_suit(self):
        self.assertEqual(advanced(bid_view(30, 0, 14, 40, 42)), 0)
        self.assertEqual(advanced(bid_view(30, 31, 33, 34, 0)), 3)

    def test_advanced_avoids_leading_into_a_known_void(self):
        # Seat two has shown out of clubs and still needs a trick.
        view = play_view(12, 24, tricks=(Trick(1, (1, 14, 7, 9), 0),))
        self.assertEqual(advanced(view), 24)
        self.assertEqual(advanced(view._replace(bids=(1, 0, 0, 0))), 12)

    def test_void_inference_respects_wizards_and_jesters(self):
        view = play_view(
            12,
            15,
            table=(JESTER, 4, 17),
            tricks=(
                Trick(1, (1, WIZARD, 14, JESTER), 2),
                Trick(2, (JESTER, WIZARD, 39, 13), 3),
            ),
        )
        # Only seat 3 discarded a normal off-suit card under a club lead.
        self.assertEqual(known_voids(view), (set(), set(), set(), {0}))

    def test_sampled_worlds_obey_hand_sizes_card_counts_and_voids(self):
        view = play_view(12, 15, 37, table=(1, 14), tricks=(Trick(2, (2, JESTER, 7, WIZARD), 1),))
        visible = [*view.hand, view.upcard, *view.table, *view.tricks[0].cards]
        worlds = list(sample_hands(view, Random(20), 30))
        self.assertEqual(len(worlds), 30)
        for world in worlds:
            self.assertEqual(list(map(len, world)), [3, 3, 2, 2])
            self.assertEqual(tuple(world[0]), view.hand)
            self.assertFalse(any(c < 13 for c in world[3]))
            used = Counter(visible + world[1] + world[2] + world[3])
            self.assertFalse(used - Counter(DECK))

    def test_rollout_scores_match_simulator_at_every_decision(self):
        # Only the test can reconstruct actual remaining hands after a game.
        # Use the same deterministic continuation as the rollout model.
        decisions = []

        def record(view):
            action = intermediate(view)
            if view.phase is not Phase.TRUMP:
                decisions.append((view, action))
            return action

        result = Simulation(seed=29).run([record] * 4)
        self.assertEqual(len(decisions), 272)
        for view, action in decisions:
            hand = result.hands[view.hand_number - 1]
            world = [[], [], [], []]
            for i, trick in enumerate(hand.tricks[len(view.tricks) :]):
                for offset, card in enumerate(trick.cards):
                    if i == 0 and offset < len(view.table):
                        continue
                    world[(trick.leader + offset) % 4].append(card)
            for cards in world:
                cards.sort()
            self.assertEqual(tuple(world[view.seat]), view.hand)
            first = action if view.phase is Phase.PLAY else None
            self.assertEqual(_finish(view, world, hand.bids, first), hand.points[view.seat])

    def test_statistical_bot_evaluates_actual_points(self):
        bot = benchmarks(samples=16)["statistical"](Random(71))
        # Last to act, can secure the needed trick now and keep a safe exit.
        view = play_view(27, JESTER, table=(0, 1, 2), bid=1)
        self.assertEqual(bot(view), 27)
        self.assertEqual(bot(view._replace(bids=(0, 1, 1, 1))), JESTER)


if __name__ == "__main__":
    unittest.main()
