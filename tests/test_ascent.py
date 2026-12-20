import json
import subprocess
import unittest
from collections import Counter

from wizard_ai.cell import GAMES, SHARDS, qualifies, records, schedule
from wizard_ai.cell_report import REPORTS, render, results, sheets, verify
from wizard_ai.phase16 import ROOT, digest


class AscentTests(unittest.TestCase):
    def test_exact_targets(self):
        required = {"champions": 37632, "gauntlet": 50688}
        self.assertTrue(qualifies(required, 2))
        for field, value in required.items():
            short = {**required, field: value - 1}
            self.assertFalse(qualifies(short, 2))
            self.assertTrue(qualifies(short, 1))

    def test_independent_decisions(self):
        for version in (2, 3):
            subprocess.run(
                [
                    "node",
                    "--experimental-strip-types",
                    "research/ascent/check.mjs",
                    f"cell-{version}",
                ],
                cwd=ROOT,
                check=True,
            )

    def test_follow_up(self):
        previous = {seed for k in range(SHARDS) for _, (seed, _, _) in schedule(1, k)}
        attempts = json.loads((REPORTS / "ascent-runs.json").read_text())
        self.assertTrue(attempts)
        self.assertEqual(len(attempts), len(list(REPORTS.glob("ascent-*-scores.zip"))))
        for n, meta in enumerate(attempts, 2):
            self.assertEqual(meta["candidate"], n)
            self.assertEqual(meta["replayed_games"], 160)
            for file, checksum in meta["sha256"].items():
                self.assertEqual(digest((ROOT / file).read_bytes()), checksum)
            base = f"ascent-{n}"
            archive = REPORTS / f"{base}-scores.zip"
            self.assertEqual(digest(archive.read_bytes()), meta["archive_sha256"])
            with sheets(archive) as root:
                counted = results(root, n)
                verify(root, n, json.loads((REPORTS / f"{base}-replay.json").read_text()))
                units = Counter()
                lineups = Counter()
                for k in range(SHARDS):
                    for field, (seed, names, order), games in records(root, n, k):
                        self.assertNotIn(seed, previous)
                        previous.add(seed)
                        self.assertEqual(sorted(order), list(range(4)))
                        self.assertEqual(names[0], f"cell-{n}")
                        self.assertEqual(len(games), 4)
                        lineups[field, tuple(names[1:])] += 1
                        for scores in games:
                            if scores[0] == max(scores):
                                units[field] += 12 // scores.count(scores[0])
            self.assertEqual(len(lineups), 56 + 11 * 10 * 4)
            for (field, _), count in lineups.items():
                self.assertEqual(count, 40 if field == "champions" else 4)
            self.assertEqual(counted, json.loads((REPORTS / f"{base}.json").read_text()))
            self.assertEqual(render(counted), (REPORTS / f"{base}.md").read_text())
            for field in GAMES:
                self.assertEqual(units[field], counted["fields"][field]["units"])
                self.assertAlmostEqual(
                    counted["fields"][field]["first"], units[field] / (12 * GAMES[field])
                )
            self.assertEqual(qualifies(units, n), counted["qualified"])
            self.assertEqual(meta["qualified"], counted["qualified"])
            if counted["qualified"]:
                self.assertEqual(n, len(attempts) + 1)
