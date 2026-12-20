"""Recount the archived follow-up series, independently of the policy code."""

import json
import subprocess
import unittest
from collections import Counter

from wizard_ai.phase16 import ROOT, digest
from wizard_ai.summit import GAMES, REPORTS, SHARDS, records, render, results, sheets
from wizard_ai.summit_comparison import interval
from wizard_ai.summit_comparison import render as render_comparison
from wizard_ai.summit_series import render as render_series


class SummitResults(unittest.TestCase):
    def test_score_comparison(self):
        entries = json.loads((REPORTS / "summit-runs.json").read_text())
        self.assertEqual(render_comparison(entries), (REPORTS / "summit-comparison.md").read_text())
        # One row per deal, so no sampling variance for equal block means.
        self.assertEqual(interval([[0, 0, 0, 40], [10, 10, 10, 10]]), (10, 10, 10))

    def test_series(self):
        entries = json.loads((REPORTS / "summit-runs.json").read_text())
        self.assertTrue(entries)
        self.assertEqual(render_series(entries), (REPORTS / "summit.md").read_text())
        self.assertEqual(len(entries), len(list(REPORTS.glob("summit-*-scores.zip"))))
        seen = set()
        for n, entry in enumerate(entries, 4):
            trial = entry["trial"]
            self.assertEqual(n, entry["candidate"])
            base = f"summit-{n}"
            archive = REPORTS / f"{base}-scores.zip"
            independent = REPORTS / f"{base}-replay.json"
            self.assertEqual(digest(archive.read_bytes()), entry["archive_sha256"])
            self.assertEqual(digest(independent.read_bytes()), entry["replay_sha256"])
            checks = json.loads(independent.read_text())
            self.assertEqual(len(checks), 40)
            units = Counter()
            present = Counter()
            with sheets(archive) as root:
                summary = results(root, n, trial, checks)
                for k in range(SHARDS):
                    for field, (seed, players, _, _), games in records(root, n, trial, k):
                        self.assertNotIn(seed, seen)
                        seen.add(seed)
                        for p in players[1:]:
                            present[field, p] += len(games)
                        for game in games:
                            if game[0] == max(game):
                                units[field] += 12 // game.count(game[0])
            for opponent in ("cell-1", "cell-2", "cell-3"):
                self.assertEqual(present["gauntlet", opponent], 1760)
                self.assertEqual(present["champions", opponent], 2520)
            self.assertEqual(summary["replayed"], 160)
            self.assertEqual(summary, json.loads((REPORTS / f"{base}.json").read_text()))
            self.assertEqual(render(summary), (REPORTS / f"{base}.md").read_text())
            for key, total in GAMES.items():
                self.assertEqual(units[key], summary["fields"][key]["units"])
                self.assertAlmostEqual(units[key] / (total * 12), summary["fields"][key]["first"])
            passed = units["gauntlet"] >= 73920 and units["champions"] >= 44352
            self.assertEqual(passed, entry["qualified"])
            self.assertEqual(passed, summary["qualified"])
            if passed:
                self.assertEqual(n, len(entries) + 3)
            subprocess.run(
                ["node", "--experimental-strip-types", "research/ascent/check.mjs", f"cell-{n}"],
                cwd=ROOT,
                check=True,
            )
