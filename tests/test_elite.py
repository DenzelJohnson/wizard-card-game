import unittest
from collections import Counter
from itertools import combinations

from wizard_ai.challenge import paired, rivals, share
from wizard_ai.elite import CHAMPION, ELITE, division
from wizard_ai.tournament import Match


class EliteTest(unittest.TestCase):
    def test_symmetric_schedule(self):
        tables = Counter()
        for index in range(35):
            a, b = division(index)
            self.assertEqual(set(a) | set(b), set(ELITE))
            tables.update((frozenset(a), frozenset(b)))
        self.assertEqual(tables, Counter(map(frozenset, combinations(ELITE, 4))))

    def test_fields(self):
        self.assertEqual(CHAMPION, "league-hybrid-dqn")
        for panel in ("elite", "direct", "mixed", "fixed"):
            for i in range(105):
                field = rivals(panel, i)
                self.assertEqual(len(set(field)), 3)
                self.assertEqual(CHAMPION in field, panel == "direct")
        self.assertEqual(len({rivals("direct", i) for i in range(21)}), 21)

    def test_split_and_seed_paired_deltas(self):
        game = Match(("a", "b", "c", "d"), (0, 30, 30, 30), ())
        self.assertEqual(share([game], "b"), 1 / 3)
        self.assertEqual(share([game], "a"), 0)
        self.assertEqual(paired([0, 0.5], [0.5, 1]), {"gap": -0.5, "ci95": [-0.5, -0.5]})
        with self.assertRaises(ValueError):
            paired([0], [0, 1])
