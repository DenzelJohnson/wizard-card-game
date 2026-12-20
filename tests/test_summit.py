"""Check the expanded schedule independently of any challenger."""

from collections import Counter
from itertools import combinations, permutations, product
from unittest import TestCase

from wizard_ai.summit import ANCHORS, FIELD, GAMES, SHARDS, STYLES, qualifies, schedule


class SummitTests(TestCase):
    def test_field(self):
        additions = {"cell-1", "cell-2", "cell-3"}
        self.assertEqual(set(ANCHORS), additions | {"league-ppo", "league-dqn"})
        self.assertEqual(len(set(FIELD)), 11)
        self.assertTrue(additions <= set(FIELD))
        self.assertNotIn("doctor-strange-2", FIELD)
        trios = Counter()
        styles = Counter()
        seen = set()
        for k in range(SHARDS):
            rows = list(schedule(4, 800, k))
            self.assertNotEqual(rows, list(schedule(4, 801, k)))
            for field, (seed, players, order, noise) in rows:
                self.assertEqual(players[0], "cell-4")
                self.assertNotIn(seed, seen)
                seen.add(seed)
                self.assertEqual(sorted(order), [0, 1, 2, 3])
                self.assertTrue(0 <= noise < 2**32)
                if field == "champions":
                    trios[tuple(players[1:])] += 1
                else:
                    styles[tuple(players[1:])] += 1
        self.assertEqual(trios, dict.fromkeys(combinations(FIELD, 3), 14))
        self.assertEqual(
            styles,
            {
                (f"{a}:{level}", f"{b}:0.8", anchor): 2
                for (a, b), level, anchor in product(
                    permutations(STYLES, 2), ("1", "0.55"), ANCHORS
                )
            },
        )
        self.assertEqual(sum(GAMES.values()), len(seen) * 4)
        self.assertEqual(len(seen), 4510)

    def test_exact_thresholds(self):
        required = {"gauntlet": 73920, "champions": 44352}
        self.assertTrue(qualifies(required))
        for k, value in required.items():
            self.assertFalse(qualifies({**required, k: value - 1}))
