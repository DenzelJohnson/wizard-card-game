from collections import Counter
from itertools import combinations, permutations, product
from unittest import TestCase

from wizard_ai.paired import ANCHORS, FIELD, GAMES, SHARDS, STYLES, qualifies, schedule
from wizard_ai.phase17 import CHAMPIONS


class PairedTest(TestCase):
    def test_fields_controls_and_deal_separation(self):
        promoted = {"cell-1", "cell-2", "cell-3", "cell-8"}
        self.assertEqual(set(ANCHORS), {"league-ppo", "league-dqn"} | promoted)
        self.assertEqual(set(FIELD), set(CHAMPIONS) | promoted)
        self.assertEqual(len(FIELD), 12)
        seen = set()
        other = set()
        for half in range(2):
            mixed, elite = Counter(), Counter()
            for k in range(half * 10, (half + 1) * 10):
                rows = list(schedule(9, 42, k))
                self.assertNotEqual(rows, list(schedule(9, 43, k)))
                other.update(job[0] for _, job, _ in schedule(10, 42, k))
                for field, (seed, names, order, noise), control in rows:
                    self.assertNotIn(seed, seen)
                    seen.add(seed)
                    self.assertEqual(names[0], "cell-9")
                    self.assertEqual(control, (seed, ["cell-8", *names[1:]], order, noise))
                    self.assertEqual(sorted(order), list(range(4)))
                    self.assertIn(noise, range(2**32))
                    (mixed if field == "gauntlet" else elite)[tuple(names[1:])] += 1
            self.assertEqual(elite, dict.fromkeys(combinations(FIELD, 3), 7))
            self.assertEqual(mixed, {
                (f"{a}:{intensity}", f"{b}:0.8", anchor): 1
                for (a, b), intensity, anchor in product(
                    permutations(STYLES, 2), ("0.55", "1"), ANCHORS
                )
            })
        self.assertTrue(seen.isdisjoint(other))
        self.assertEqual(4 * len(seen), sum(GAMES.values()))
        self.assertEqual(len(seen), 5720)
        self.assertEqual(SHARDS, 20)

    def test_unrounded_targets(self):
        required = {"gauntlet": 88704, "champions": 56180}
        self.assertTrue(qualifies(required))
        for field, value in required.items():
            self.assertFalse(qualifies({**required, field: value - 1}))
