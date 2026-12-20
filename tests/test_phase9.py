import json
import unittest
from collections import Counter
from itertools import combinations
from random import Random

from wizard_ai.elite import ROOT
from wizard_ai.phase9 import CYCLES, EXISTING, NEW, ROSTER, TABLES, schedule, table
from wizard_ai.phase9_report import credits, outputs
from wizard_ai.phase25 import Engine
from wizard_ai.simulator import Simulation
from wizard_ai.validation import verify


class SpecialistLeague(unittest.TestCase):
    def test_every_pair_shares_one_table_per_cycle(self):
        self.assertEqual((len(EXISTING), len(NEW), len(ROSTER)), (44, 8, 52))
        self.assertEqual(len(set(ROSTER)), 52)
        expected = Counter(combinations(ROSTER, 2))
        for c in range(CYCLES):
            tables = [table(c * len(TABLES) + i) for i in range(len(TABLES))]
            pairs = Counter(pair for t in tables for pair in combinations(sorted(t), 2))
            self.assertEqual(pairs, expected)
        self.assertEqual(
            sorted(schedule("old") + schedule("new")), list(range(CYCLES * len(TABLES)))
        )

    def test_split_credit_is_exact_in_twelfths(self):
        for scores, expected in [
            ([40, 30, 20, 10], (12, 0, 0, 0)),
            ([30, 30, 10, 0], (6, 6, 0, 0)),
            ([20, -10, 20, 20], (4, 0, 4, 4)),
            ([0] * 4, (3, 3, 3, 3)),
        ]:
            self.assertEqual(credits(scores), expected)
        for bad in [[20, 10], [0] * 5, [1, 2, 3, 4], [820, 0, 0, 0]]:
            with self.assertRaises(ValueError):
                credits(bad)

    def test_rankings_and_matchups_rebuild_from_scores(self):
        root = ROOT / "reports"
        for path, content in outputs(root).items():
            self.assertEqual((root / path).read_text(), content)
        board = json.loads((root / "phase9-ranking.json").read_text())
        self.assertEqual(board["games"], 14144)
        self.assertEqual(board["shared_games"], 64)
        rows = board["standings"]
        self.assertEqual([r["flames"] for r in rows], [5, 4, 3, 3, 2, 2, 1, 1] + [0] * 44)
        self.assertAlmostEqual(sum(r["win_share"] for r in rows), 13)
        self.assertEqual({r["games"] for r in rows}, {1088})

    def test_each_released_policy_reproduces_its_league_play(self):
        rows = json.loads((ROOT / "reports/phase9-ranking.json").read_text())["standings"]
        with Engine() as browser, Engine(tool=ROOT / "research/policy.mjs") as research:
            for i in (0, 4):
                games = []
                for engine in (browser, research):
                    roster = [
                        engine.factory(row["name"], 64)(Random(9100 + i + j))
                        for j, row in enumerate(rows[i : i + 4])
                    ]
                    game = Simulation(seed=12000000 + i).run(roster)
                    verify(game, 12000000 + i)
                    games.append(game)
                self.assertEqual(games[0], games[1])
