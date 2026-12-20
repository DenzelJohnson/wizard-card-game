import unittest
from collections import Counter
from itertools import combinations

from wizard_ai.cell import CHAMPIONS, GAMES, SHARDS, STYLES, qualifies, schedule
from wizard_ai.phase16 import simulate
from wizard_ai.phase16_verify import replay


class CellTests(unittest.TestCase):
    def test_schedule(self):
        for candidate in [1]:
            ids = set()
            counts = Counter()
            groups = Counter()
            styles = Counter()
            for shard in range(SHARDS):
                for field, (seed, names, seats) in schedule(candidate, shard):
                    self.assertNotIn(seed, ids)
                    ids.add(seed)
                    self.assertEqual(sorted(seats), list(range(4)))
                    self.assertEqual(names[0], f"cell-{candidate}")
                    counts[field] += 4
                    if field == "champions":
                        groups[tuple(names[1:])] += 1
                    else:
                        self.assertNotEqual(names[1].split(":")[0], names[2].split(":")[0])
                        styles[tuple(names[1:])] += 1
            self.assertEqual(counts, GAMES)
            self.assertEqual(groups, dict.fromkeys(combinations(CHAMPIONS, 3), 40))
            self.assertEqual(len(styles), len(STYLES) * (len(STYLES) - 1) * 4)
            self.assertEqual(set(styles.values()), {4})

    def test_no_rounding_or_averaging(self):
        required = {"champions": (8960 * 12 * 26 + 99) // 100, "gauntlet": 7040 * 6}
        self.assertTrue(qualifies(required))
        for field, value in required.items():
            self.assertFalse(qualifies({**required, field: value - 1}))

    def test_replay(self):
        games = list(schedule(1, 0))
        selected = [(37_001_000 + i, *games[i][1][1:]) for i in [0, 56]]
        scores = simulate(selected, 2)
        self.assertEqual(
            scores,
            bytes(x // 10 % 256 for block in replay(selected) for game in block for x in game),
        )

    def test_published_results(self):
        import json

        from wizard_ai.cell import records
        from wizard_ai.cell_report import REPORTS, render, results, sheets
        from wizard_ai.phase16 import digest

        training = json.loads((REPORTS / "cell-training.json").read_text())
        self.assertEqual(
            digest((REPORTS.parent / "research/weights/cell.json").read_bytes()), training["sha256"]
        )
        archives = sorted(
            REPORTS.glob("cell-*-scores.zip"), key=lambda p: int(p.name.split("-")[1])
        )
        self.assertTrue(archives)
        for candidate, path in enumerate(archives, 1):
            self.assertEqual(path.name, f"cell-{candidate}-scores.zip")
            with sheets(path) as root:
                counted = results(root, candidate)
                independent = Counter()
                for k in range(SHARDS):
                    for field, _, games in records(root, candidate, k):
                        for row in games:
                            if row[0] == max(row):
                                independent[field] += 12 // row.count(row[0])
            self.assertEqual(counted, json.loads((REPORTS / f"cell-{candidate}.json").read_text()))
            self.assertEqual(render(counted), (REPORTS / f"cell-{candidate}.md").read_text())
            self.assertEqual(counted["qualified"], qualifies(independent))
            if counted["qualified"]:
                self.assertEqual(candidate, len(archives))
            for field, r in counted["fields"].items():
                self.assertEqual(independent[field], r["units"])
                self.assertAlmostEqual(r["first"], independent[field] / (12 * GAMES[field]))
            self.assertEqual(len(counted["by_triple"]), 56)
            self.assertEqual(len(counted["by_style"]), 11)
