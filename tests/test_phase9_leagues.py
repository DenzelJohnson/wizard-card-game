import json
import unittest
from collections import Counter
from itertools import combinations

from wizard_ai.elite import ROOT
from wizard_ai.phase9 import CYCLES, START, TABLES
from wizard_ai.phase9_league_report import evaluate, outputs
from wizard_ai.phase9_leagues import REPORTS, open_board, schedule, simulate
from wizard_ai.phase25 import Engine


class LeagueComparison(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.board = open_board()

    def test_frozen_qualifiers_and_exhaustive_coverage(self):
        used = set(range(START, START + CYCLES * len(TABLES)))
        for league, size, repeat, pair_games in (
            ("elite", 16, 1, 364),
            ("champions", 8, 13, 780),
        ):
            tasks = schedule(league, self.board)
            qualifiers = [r["name"] for r in self.board["standings"][:size]]
            self.assertEqual(
                Counter(g for _, g in tasks),
                Counter({g: repeat for g in combinations(qualifiers, 4)}),
            )
            pairs = Counter(p for _, g in tasks for p in combinations(g, 2))
            self.assertEqual({4 * c for c in pairs.values()}, {pair_games})
            seeds = {s for s, _ in tasks}
            self.assertEqual(len(seeds), len(tasks))
            self.assertTrue(used.isdisjoint(seeds))
            used.update(seeds)

    def test_each_rotation_group_is_one_observation(self):
        tasks = schedule("champions", self.board)
        scores = [[100, 100, 100, 100]] * 4
        lines = [json.dumps([s, g, scores]) for s, g in tasks]
        result = evaluate("champions", self.board, lines)
        for row in result["standings"]:
            self.assertEqual(row["games"], 1820)
            self.assertEqual(row["mean_score"], 100)
            self.assertEqual(row["win_share"], 0.25)
            self.assertEqual(row["ci95"], [0.25, 0.25])
            self.assertEqual(row["shared"], 1820)
        # One player wins all four games on a single changed deal.
        seed, group = tasks[0]
        lines[0] = json.dumps([seed, group, [[110, 100, 100, 100]] * 4])
        first = evaluate("champions", self.board, lines)["standings"][0]
        self.assertEqual(first["name"], group[0])
        self.assertAlmostEqual(first["win_share"], 0.25 + 0.75 / 455)
        self.assertAlmostEqual(first["ci95"][1] - first["win_share"], 1.96 * 0.75 / 455)

    def test_corrupt_records_fail_verification(self):
        tasks = schedule("elite", self.board)
        seed, group = tasks[0]
        scores = [[100, 90, 80, 70]] * 4
        lines = [json.dumps([s, g, scores]) for s, g in tasks]
        with self.assertRaises(ValueError):
            evaluate("elite", self.board, lines[:-1])
        for invalid in [
            [seed + 1, group, scores],
            [seed, group[::-1], scores],
            [seed, group, scores[:3]],
            [seed, group, [[10, 20, 0, 45]] * 4],
        ]:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                evaluate("elite", self.board, [json.dumps(invalid), *lines[1:]])

    def test_published_standings_and_scores(self):
        for filename, data in outputs().items():
            self.assertEqual((REPORTS / filename).read_text(), data)
        results = json.loads((REPORTS / "phase9-leagues.json").read_text())
        for league, total in (("elite", 7280), ("champions", 3640)):
            rows = results[league]["standings"]
            self.assertEqual(results[league]["games"], total)
            self.assertEqual({r["games"] for r in rows}, {1820})
            self.assertAlmostEqual(sum(r["win_share"] for r in rows), len(rows) / 4)
            self.assertEqual(
                rows, sorted(rows, key=lambda r: (-r["win_share"], -r["mean_score"], r["name"]))
            )

    def test_replay_published_deals(self):
        with Engine(tool=ROOT / "research/policy.mjs") as engine:
            for league in ("elite", "champions"):
                lines = (REPORTS / f"phase9-{league}.jsonl").read_text().splitlines()
                for line in (lines[0], lines[-1]):
                    seed, group, scores = json.loads(line)
                    self.assertEqual(simulate(seed, group, engine), [seed, group, scores])
