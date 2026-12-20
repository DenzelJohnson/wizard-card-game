import json
import tempfile
import unittest
from collections import Counter
from fractions import Fraction
from pathlib import Path

from wizard_ai.amazo_league import FINAL, HIDDEN, PANELS, ROSTERS, plan
from wizard_ai.amazo_report import REPORTS, outputs, records
from wizard_ai.gauntlet import ROOT, STYLES, block
from wizard_ai.phase25 import Engine


class AmazoEvaluation(unittest.TestCase):
    def test_named_council_players_enter_next_round_once_on_fresh_deals(self):
        for model, nickname in (("council-t", "Hiruzen"), ("council-b", "Kabuto")):
            self.assertEqual(FINAL[model], nickname)
            self.assertEqual(ROSTERS["next"].count(model), 1)
        previous = plan("phase15")
        upcoming = plan("next")
        self.assertEqual([x[1:] for x in upcoming], [x[1:] for x in previous])
        self.assertEqual(len({x[0] for x in previous + upcoming}), 2 * len(previous))

    def test_both_league_and_gauntlet_replay_the_original_council_players(self):
        wanted = {"council-t", "council-b"}
        with Engine(tool=ROOT / "research/policy.mjs") as league, Engine(
            tool=ROOT / "research/gauntletPolicy.mjs"
        ) as gauntlet:
            for line in (REPORTS / "phase15-games.jsonl").read_text().splitlines():
                seed, field, rivals, model, scores = json.loads(line)
                if field == "champions" and model in wanted:
                    for engine in (league, gauntlet):
                        self.assertEqual(block(engine, model, seed, rivals), scores)
                    wanted.remove(model)
        self.assertFalse(wanted)

    def test_disjoint_balanced_fields(self):
        development = plan("phase10")
        final = plan("phase15")
        self.assertEqual(len(FINAL), 17)
        self.assertEqual(len(development), 132)
        self.assertEqual(len(final), 194)
        self.assertEqual(len({seed for seed, _, _ in development + final}), 326)
        self.assertTrue(set(HIDDEN).isdisjoint(STYLES))
        self.assertEqual(
            Counter(target for _, target, _ in final),
            {**dict.fromkeys(STYLES, 6), **dict.fromkeys(HIDDEN, 24), "champions": 32},
        )
        for _, _, rivals in development:
            self.assertTrue(set(rivals).isdisjoint(HIDDEN))
        for k in ("phase13", "phase14a", "phase14b"):
            self.assertEqual(plan(k), development)

    def test_report_rebuilds_from_all_scores(self):
        for path, actual in outputs().items():
            self.assertEqual((REPORTS / path).read_text(), actual)
        board = json.loads((REPORTS / "amazo-results.json").read_text())["final"]
        for field, n in [("unseen", 384), ("styles", 264), ("champions", 128)]:
            rows = board[field]["standings"]
            self.assertEqual({r["name"] for r in rows}, set(FINAL))
            for r in rows:
                self.assertEqual(r["higher"] + r["equal"] + r["lower"], n)
                self.assertEqual(r["games"], n)
        self.assertEqual(sum(len(plan(k)) * len(v) * 4 for k, v in PANELS.items()), 22168)

    def test_exact_recount_for_each_finalist(self):
        total = Counter()
        for line in (REPORTS / "phase15-games.jsonl").read_text().splitlines():
            _, field, _, n, games = json.loads(line)
            if field in HIDDEN:
                for scores in games:
                    if scores[0] == max(scores):
                        total[n] += Fraction(1, scores.count(scores[0]))
        board = json.loads((REPORTS / "amazo-results.json").read_text())["final"]
        for r in board["unseen"]["standings"]:
            self.assertEqual(float(total[r["name"]] / 384), r["win_share"])

    def test_followup_keeps_the_primary_field_and_control_unchanged(self):
        report = json.loads((REPORTS / "amazo-results.json").read_text())
        for key in ("unseen", "styles", "champions"):
            original = report["final"][key]
            self.assertEqual(len(original["standings"]), 17)
            self.assertAlmostEqual(
                original["paired"][2]["gap"], report["memory"]["amazo"][key]["gap"]
            )
            for stats in report["memory"].values():
                self.assertEqual(stats[key]["games"], original["standings"][0]["games"])
        with Engine(tool=ROOT / "research/gauntletPolicy.mjs") as engine:
            lines = (REPORTS / "memory-games.jsonl").read_text().splitlines()
            for line in (lines[0], lines[-1]):
                seed, _, rivals, n, scores = json.loads(line)
                self.assertEqual(block(engine, n, seed, rivals), scores)

    def test_incomplete_or_mislabeled_panel_is_rejected(self):
        with tempfile.TemporaryDirectory() as t:
            name = "phase13-games.jsonl"
            lines = (REPORTS / name).read_text().splitlines()
            for bad in (lines[:-1], [lines[-1], *lines[1:]]):
                (Path(t) / name).write_text("\n".join(bad))
                with self.assertRaises(ValueError):
                    list(records("phase13", Path(t)))

    def test_independent_replay_including_mirrored_entrant(self):
        wanted = {"amazo", "amazo-1", "amazo-2", "move-selector"}
        with Engine(tool=ROOT / "research/gauntletPolicy.mjs") as engine:
            for line in (REPORTS / "phase15-games.jsonl").read_text().splitlines():
                seed, field, rivals, n, games = json.loads(line)
                if n in wanted and ((field == "champions") == (n == "move-selector")):
                    self.assertEqual(block(engine, n, seed, rivals), games)
                    wanted.remove(n)
        self.assertEqual(wanted, set())
