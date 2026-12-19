import unittest
from collections import Counter
from random import Random

from wizard_ai import Phase, Simulation, Suit
from wizard_ai.rules import DECK, HAND_SIZES, JESTER, WIZARD


def stack(*prefix):
    remaining = list(DECK)
    for card in prefix:
        remaining.remove(card)
    return tuple(prefix) + tuple(remaining)


def flip(card, size=7):
    remaining = list(DECK)
    remaining.remove(card)
    remaining.insert(4 * size, card)
    return tuple(remaining)


def fixed(first_deck, dealer=3):
    return Simulation(first_dealer=dealer, decks=[first_deck] + [DECK] * 12)


def first(view):
    return view.legal_actions[0]


def advance(game):
    game.step({obs.seat: first(obs) for obs in game.observations})


class SimulatorTest(unittest.TestCase):
    def test_deal_left_of_dealer_clockwise_and_flip_next(self):
        game = fixed(DECK, dealer=1)
        self.assertEqual(len(game.observations), 4)
        for seat, obs in enumerate(game.observations):
            self.assertEqual(obs.seat, seat)
            self.assertEqual(obs.hand_number, 1)
            self.assertEqual(obs.dealer, 1)
            self.assertEqual(obs.hand, tuple(range((seat - 2) % 4, 28, 4)))
            self.assertEqual(obs.upcard, 28)
            self.assertIs(obs.trump, Suit.HEARTS)
            self.assertEqual(obs.scores, (0,) * 4)
            self.assertEqual(obs.history, ())
            self.assertIs(obs.phase, Phase.BID)
            self.assertIsNone(obs.bids)
            self.assertEqual(obs.legal_actions, tuple(range(8)))

    def test_wizard_flip_only_dealer_chooses_after_seeing_hand(self):
        for suit in Suit:
            game = fixed(flip(WIZARD), dealer=1)
            (dealer,) = game.observations
            self.assertIs(dealer.phase, Phase.TRUMP)
            self.assertEqual(dealer.seat, 1)
            self.assertEqual(dealer.hand, tuple(range(3, 28, 4)))
            self.assertEqual(dealer.legal_actions, tuple(Suit))
            for action in (None, suit.value, "hearts"):
                with self.assertRaises(ValueError):
                    game.step({1: action})
                self.assertEqual(game.observations, (dealer,))
            game.step({1: suit})
            self.assertEqual(len(game.observations), 4)
            for obs in game.observations:
                self.assertIs(obs.trump, suit)
                self.assertEqual(obs.upcard, WIZARD)
                self.assertIs(obs.phase, Phase.BID)

    def test_jester_flip_goes_directly_to_bids_without_trump(self):
        game = fixed(flip(JESTER))
        self.assertEqual(len(game.observations), 4)
        self.assertIsNone(game.observations[0].trump)
        self.assertIs(game.observations[0].phase, Phase.BID)

    def test_one_card_hand_and_final_hand_get_normal_flips(self):
        for upcard, trump in [(WIZARD, Suit.CLUBS), (JESTER, None), (51, Suit.SPADES)]:
            decks = [flip(upcard, n) for n in HAND_SIZES]
            game = Simulation(first_dealer=0, decks=decks)
            while game.observations:
                view = game.observations[0]
                if view.hand_number in (7, 13) and view.phase is Phase.BID:
                    size = 1 if view.hand_number == 7 else 7
                    self.assertEqual(len(view.hand), size)
                    self.assertEqual(view.legal_actions, tuple(range(size + 1)))
                advance(game)
            for hand in game.result.hands:
                self.assertEqual(hand.upcard, upcard)
                self.assertIs(hand.trump, trump)

    def test_bids_are_atomic_and_totals_unrestricted(self):
        for bids in [(0, 0, 0, 0), (1, 2, 3, 1), (7, 7, 7, 7)]:
            game = fixed(DECK)
            bid_views = game.observations
            self.assertTrue(all(view.bids is None for view in bid_views))
            game.step(dict(reversed(list(enumerate(bids)))))
            self.assertTrue(all(view.bids is None for view in bid_views))
            for seat in range(4):
                (obs,) = game.observations
                self.assertEqual(obs.seat, seat)
                self.assertIs(obs.phase, Phase.PLAY)
                self.assertEqual(obs.bids, bids)
                advance(game)

    def test_malformed_actions_do_not_advance(self):
        game = fixed(DECK)
        before = game.observations
        for actions in [
            {},
            {0: 0},
            {0: 0, 1: 0, 2: 0, 4: 0},
            {False: 0, 1: 0, 2: 0, 3: 0},
            *[{0: 0, 1: 0, 2: 0, 3: x} for x in (-1, 8, 1.0, True, Suit.CLUBS)],
        ]:
            with self.assertRaises(ValueError):
                game.step(actions)
            self.assertEqual(game.observations, before)
        advance(game)
        before = game.observations
        for actions in ([0], {1: 1}, {0: 1}, {0: 28}, {0: 0, 1: 1}, {0: False}):
            with self.assertRaises(ValueError):
                game.step(actions)
            self.assertEqual(game.observations, before)

    def test_follow_suit_and_trick_winner_leads(self):
        game = fixed(stack(0, WIZARD, 1, 12, 4, 5, 26, 13))
        advance(game)
        game.step({0: 0})
        game.step({1: WIZARD})
        (view,) = game.observations
        self.assertEqual(view.table, (0, WIZARD))
        self.assertNotIn(26, view.legal_actions)
        with self.assertRaises(ValueError):
            game.step({2: 26})
        game.step({2: 1})
        game.step({3: 12})
        (view,) = game.observations
        self.assertEqual((view.leader, view.seat), (1, 1))
        self.assertEqual(view.tricks_won, (0, 1, 0, 0))
        self.assertEqual(view.table, ())
        self.assertEqual(view.tricks[0].cards, (0, WIZARD, 1, 12))
        self.assertEqual(view.tricks[0].leader, 0)
        self.assertEqual(view.tricks[0].winner, 1)

    def test_multiple_special_copies_are_playable_once_each(self):
        game = fixed(stack(JESTER, JESTER, JESTER, JESTER, WIZARD, 2, 3, 4, WIZARD))
        advance(game)
        for seat in range(4):
            game.step({seat: JESTER})
        (view,) = game.observations
        self.assertEqual(view.seat, 0)
        self.assertEqual(view.hand.count(WIZARD), 2)
        self.assertEqual(view.legal_actions.count(WIZARD), 1)
        game.step({0: WIZARD})
        for _ in range(3):
            advance(game)
        (view,) = game.observations
        self.assertEqual(view.hand.count(WIZARD), 1)
        game.step({0: WIZARD})

    def test_public_views_do_not_depend_on_hidden_cards_or_deal_order(self):
        original = list(DECK)
        altered = original.copy()
        altered[1], altered[40] = altered[40], altered[1]  # Opponent and stock.
        altered[0], altered[4] = altered[4], altered[0]  # Same private hand.
        a, b = fixed(original), fixed(altered)
        self.assertNotEqual(a.observations[1].hand, b.observations[1].hand)
        self.assertEqual(a.observations[0], b.observations[0])
        advance(a)
        advance(b)
        self.assertEqual(a.observations, b.observations)
        (view,) = a.observations
        with self.assertRaises(AttributeError):
            view.seat = 2
        with self.assertRaises(TypeError):
            view.hand[1] = 3
        advance(a)
        self.assertEqual(view.table, ())
        self.assertEqual(len(view.hand), 7)

    def test_full_game_history_scoring_and_terminal_state(self):
        game = Simulation(seed=963, first_dealer=2)
        calls = Counter()
        with self.assertRaises(RuntimeError):
            _ = game.result
        while game.observations:
            for obs in game.observations:
                calls[obs.phase] += 1
                self.assertEqual(len(obs.history), obs.hand_number - 1)
                if obs.history:
                    self.assertEqual(obs.scores, obs.history[-1].scores)
            advance(game)
        self.assertEqual(calls[Phase.BID], 52)
        self.assertEqual(calls[Phase.PLAY], 220)
        result = game.result
        self.assertEqual(len(result.hands), 13)
        scores = [0] * 4
        for i, hand in enumerate(result.hands):
            self.assertEqual(hand.dealer, (2 + i) % 4)
            self.assertEqual(len(hand.tricks), (7, 6, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6, 7)[i])
            leader = (hand.dealer + 1) % 4
            won = [0] * 4
            for trick in hand.tricks:
                self.assertEqual(trick.leader, leader)
                leader = trick.winner
                won[leader] += 1
            self.assertEqual(hand.tricks_won, tuple(won))
            self.assertEqual(hand.bids, (0,) * 4)
            points = tuple(-10 * n if n else 20 for n in won)
            self.assertEqual(hand.points, points)
            scores = [s + p for s, p in zip(scores, points)]
            self.assertEqual(hand.scores, tuple(scores))
        self.assertEqual(result.scores, tuple(scores))
        self.assertEqual(result.winners, tuple(s for s in range(4) if scores[s] == max(scores)))
        with self.assertRaises(RuntimeError):
            game.step({})

    def test_shared_first_place_including_four_way_tie(self):
        # Replay the same deterministic cards. Make every bid miss by one
        # except the seats selected to make their exact bid on the one-card hand.
        original = Simulation(seed=17).run([first] * 4)
        counts = original.hands[6].tricks_won
        pair = tuple(i for i, n in enumerate(counts) if n == 0)[:2]
        for exact in ((), pair):

            def scripted(view, exact=exact):
                if view.phase != Phase.BID:
                    return first(view)
                won = original.hands[view.hand_number - 1].tricks_won[view.seat]
                if view.hand_number == 7 and view.seat in exact:
                    return won
                return won - 1 if won else 1

            result = Simulation(seed=17).run([scripted] * 4)
            if not exact:
                self.assertEqual(result.scores, (-130,) * 4)
                self.assertEqual(result.winners, (0, 1, 2, 3))
            else:
                self.assertEqual(result.winners, exact)

    def test_same_seed_same_result_and_isolated_randomness(self):
        def simulate(seed):
            rng = Random(41)

            def decide(obs):
                return rng.choice(obs.legal_actions)

            return Simulation(seed=seed).run([decide] * 4)

        self.assertEqual(simulate(1), simulate(1))
        self.assertNotEqual(simulate(1), simulate(2))

    def test_invalid_deal_configuration(self):
        for dealer in (-1, 4, True, 0.0):
            with self.assertRaises(ValueError):
                Simulation(first_dealer=dealer)
        for bad in (
            [DECK] * 12,
            [DECK] * 14,
            [DECK] * 12 + [(0,) * 60],
            [DECK[:-1]] * 13,
            [(False,) + DECK[1:]] * 13,
        ):
            with self.assertRaises(ValueError):
                Simulation(decks=bad)
        with self.assertRaises(ValueError):
            Simulation().run([first] * 3)


if __name__ == "__main__":
    unittest.main()
