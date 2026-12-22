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
            self.assertEqual(
                mixed,
                {
                    (f"{a}:{intensity}", f"{b}:0.8", anchor): 1
                    for (a, b), intensity, anchor in product(
                        permutations(STYLES, 2), ("0.55", "1"), ANCHORS
                    )
                },
            )
        self.assertTrue(seen.isdisjoint(other))
        self.assertEqual(4 * len(seen), sum(GAMES.values()))
        self.assertEqual(len(seen), 5720)
        self.assertEqual(SHARDS, 20)

    def test_unrounded_targets(self):
        required = {"gauntlet": 88704, "champions": 56180}
        self.assertTrue(qualifies(required))
        for field, value in required.items():
            self.assertFalse(qualifies({**required, field: value - 1}))

    def test_paired_and_same_table_statistics(self):
        from wizard_ai.paired_report import compare

        # A split win, a loss, and two wins. Only the fourth game differs
        # between the two policies, giving the challenger a quarter-point lead.
        a = [(6, 230), (0, 130), (12, 210), (12, 190)]
        b = [(6, 230), (0, 130), (12, 210), (0, 150)]
        summary = compare([(a, b)] * 4)
        self.assertEqual(summary["first"], {"difference": 0.25, "ci95": [0.25, 0.25]})
        self.assertEqual(summary["points"]["difference"], 10)
        self.assertEqual(summary["challenger"]["first"], 0.625)
        self.assertEqual(summary["ahead"], 4)
        self.assertEqual(summary["level"], 12)
        self.assertEqual(summary["behind"], 0)

    def test_archive_and_replays_are_checked(self):
        import json
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from unittest.mock import patch

        from wizard_ai.cell import stem
        from wizard_ai.paired import jobs, records, run, samples
        from wizard_ai.paired_report import key, results

        grand_total = 0
        with TemporaryDirectory() as folder:
            root = Path(folder)
            checked = {}
            # A constant four-way tie earns 25%, independently of the seat.
            with patch(
                "wizard_ai.paired.simulate", side_effect=lambda jobs, workers: bytes(16 * len(jobs))
            ), patch("builtins.print"):
                for k in range(SHARDS):
                    run(root, 9, 42, k, 4)
                    for job in jobs(samples(9, 42, k)):
                        checked[key(job)] = [[0] * 4 for _ in range(4)]
                        grand_total += 4
            data = results(root, 9, 42, checked)
            self.assertEqual(grand_total, data["replayed"])
            self.assertEqual(data["replayed"], 320)
            self.assertEqual(data["games"], 45760)
            self.assertFalse(data["qualified"])
            for f, games in [("gauntlet", 1760), ("champions", 3080)]:
                self.assertEqual(data["same_table"][f]["katakuri"]["games"], games)
                self.assertEqual(data["fields"][f]["challenger"]["first"], 0.25)
            checked[next(iter(checked))][0][2] = 10
            with self.assertRaisesRegex(ValueError, "Replay mismatch"):
                results(root, 9, 42, checked)
            path = root / (stem(9, 0) + ".json")
            meta = json.loads(path.read_text())
            path.write_text(json.dumps({**meta, "scores": "invalid"}))
            with self.assertRaisesRegex(ValueError, "digest mismatch"):
                list(records(root, 9, 42, 0))
