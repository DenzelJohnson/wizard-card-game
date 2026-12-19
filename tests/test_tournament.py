import json
import subprocess
import sys
import tempfile
import unittest
from collections import Counter, defaultdict
from itertools import combinations
from pathlib import Path

from wizard_ai.opponents import benchmarks
from wizard_ai.tournament import Match, lineups, play_block, run_tournament, summarize


class TournamentTest(unittest.TestCase):
    def test_equal_tables_seats_and_opposition(self):
        names = tuple(benchmarks())
        schedule = list(lineups(names, 18))
        self.assertEqual(len(schedule), 20)
        self.assertEqual(schedule, list(lineups(names, 18)))
        self.assertNotEqual(schedule, list(lineups(names, 19)))
        seats = defaultdict(Counter)
        pairs = Counter()
        for group in schedule:
            self.assertEqual(len(set(group)), 4)
            for seat, name in enumerate(group):
                seats[name][seat] += 1
            pairs.update(combinations(sorted(group), 2))
        self.assertEqual(len(pairs), 10)
        self.assertEqual(set(pairs.values()), {12})
        for name in names:
            self.assertEqual(seats[name], {0: 4, 1: 4, 2: 4, 3: 4})

    def test_each_rotation_reuses_deals_and_resets_policies(self):
        instances = []

        def make(rng):
            calls = []
            instances.append(calls)

            def decide(view):
                if view.bids is None and view.phase.value == "bid":
                    calls.append((view.seat, view.dealer, view.hand, view.upcard))
                return view.legal_actions[0]

            return decide

        block = play_block(32, {name: make for name in "ABCD"})
        self.assertEqual(len(block), 4)
        self.assertEqual(len(instances), 16)
        for i, calls in enumerate(instances):
            self.assertEqual(len(calls), 13)
            self.assertEqual(calls, instances[i % 4])

    def test_ties_points_bid_rates_and_paired_comparisons(self):
        # Hand size one appears once per game. All other sizes appear twice.
        hits = ((1, 2, 0, 1, 0, 1, 0),) * 4
        one = Match(("a", "b", "c", "d"), (30, 30, 0, -10), hits)
        two = Match(("a", "b", "c", "d"), (50, 20, 20, 20), hits)
        report = summarize([[one, one], [two, two]])
        rows = report["standings"]
        self.assertEqual(report["games"], 4)
        self.assertEqual(report["ties"], 2)
        self.assertEqual(rows[0]["name"], "a")
        self.assertEqual(rows[0]["games"], 4)
        self.assertEqual(rows[0]["win_share"], 0.75)
        self.assertEqual(rows[0]["outright"], 2)
        self.assertEqual(rows[0]["shared"], 2)
        self.assertEqual(rows[0]["mean_score"], 40)
        self.assertEqual(rows[0]["mean_rank"], 1.25)
        self.assertEqual(rows[0]["bid_accuracy"], 5 / 13)
        self.assertEqual(rows[0]["accuracy_by_size"], [1, 1, 0, 0.5, 0, 0.5, 0])
        self.assertAlmostEqual(sum(row["win_share"] for row in rows), 1)
        self.assertAlmostEqual(sum(row["mean_rank"] for row in rows), 10)
        self.assertAlmostEqual(rows[0]["win_share_ci95"][0], 0.26)
        self.assertEqual(rows[0]["win_share_ci95"][1], 1.0)
        pair = report["pairs"][0]
        self.assertEqual((pair["a"], pair["b"]), ("a", "b"))
        self.assertEqual((pair["ahead"], pair["tied"], pair["behind"]), (2, 2, 0))
        self.assertAlmostEqual(pair["gap"], 0.5)
        self.assertAlmostEqual(pair["gap_ci95"][0], -0.48)

    def test_four_way_tie_with_single_seed(self):
        match = Match(tuple("abcd"), (-10,) * 4, ((0,) * 7,) * 4)
        report = summarize([[match]])
        for row in report["standings"]:
            self.assertEqual(row["win_share"], 0.25)
            self.assertEqual(row["mean_rank"], 2.5)
            self.assertIsNone(row["win_share_ci95"])

    def test_parallel_matches_serial_and_cli(self):
        expected = run_tournament(blocks=2, seed=91, samples=2)
        actual = run_tournament(blocks=2, seed=91, samples=2, workers=2)
        self.assertEqual(actual, expected)
        self.assertEqual(actual["games"], 40)
        self.assertEqual(len(actual["tables"]), 5)
        self.assertTrue(all(s["games"] == 32 for s in actual["standings"]))
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "scores.json"
            command = [
                sys.executable,
                "-m",
                "wizard_ai.tournament",
                "--blocks",
                "2",
                "--seed",
                "91",
                "--samples",
                "2",
                "--out",
                str(path),
            ]
            output = subprocess.check_output(command, text=True)
            self.assertIn("40 games", output)
            self.assertEqual(json.loads(path.read_text()), expected)
            error = subprocess.run(command, capture_output=True, check=False)
            self.assertNotEqual(error.returncode, 0)
            self.assertEqual(json.loads(path.read_text()), expected)

    def test_four_player_subset_and_invalid_configs(self):
        names = ["basic", "random", "advanced", "intermediate"]
        self.assertEqual(run_tournament(blocks=1, players=names)["games"], 4)
        for bad in (
            {"blocks": 0},
            {"seed": -1},
            {"workers": 0},
            {"samples": 0},
            {"players": names[:3]},
            {"players": names + ["basic"]},
            {"players": names + ["missing"]},
        ):
            with self.assertRaises(ValueError):
                run_tournament(**bad)
