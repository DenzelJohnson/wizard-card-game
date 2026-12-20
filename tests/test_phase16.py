import json
import tempfile
import unittest
from collections import Counter
from itertools import combinations, islice
from pathlib import Path
from unittest.mock import patch

from wizard_ai.phase16 import (
    CONFIG,
    NAMES,
    cycle,
    digest,
    encode,
    records,
    roster,
    schedule,
    simulate,
    standings,
)
from wizard_ai.phase16_report import (
    EARLY,
    add,
    compare,
    pack,
    rank,
    sheets,
    stability,
    totals,
)
from wizard_ai.phase16_verify import replay


class Phase16(unittest.TestCase):
    def test_targets_and_rosters(self):
        total = 0
        for field, expected in (
            ("open", 100000),
            ("elite", 25000),
            ("champions", 50000),
            ("gauntlet", 100000),
        ):
            n, shards, size, start = CONFIG[field]
            players = sorted(NAMES)[:n] if field in ("elite", "champions") else None
            if not players:
                for model in ("council-b", "council-t"):
                    self.assertEqual(roster(field).count(model), 1)
            self.assertEqual(4 * shards * size, expected)
            for i in (0, shards - 1):
                rows = list(schedule(field, i, players))
                self.assertEqual(sum(len(r[2]) for r in rows), 4 * len(rows))
                entrants = Counter()
                for _, names, seats in rows:
                    self.assertEqual(sorted(seats), list(range(4)))
                    self.assertEqual(len(set(names)), 4)
                    entrants.update(names[:1] if field == "gauntlet" else names)
                self.assertEqual(entrants, dict.fromkeys(roster(field, players), size))
                self.assertGreaterEqual(min(r[0] for r in rows), start)
                self.assertLess(max(r[0] for r in rows), start + 1_000_000)
            total += len(rows) * shards * 4
        self.assertEqual(total, 3_400_000)
        self.assertEqual(NAMES["council-t"], "Hiruzen")
        self.assertEqual(NAMES["council-b"], "Kabuto")

    def test_cycles_are_exactly_balanced_and_qualifiers_must_be_distinct(self):
        for n in (8, 16, 60):
            pairs = Counter(pair for t in cycle(n) for pair in combinations(sorted(t), 2))
            self.assertEqual(pairs, dict.fromkeys(combinations(range(n), 2), 3))
        for players in (None, ["ppo"] * 8, sorted(NAMES)[:7], [*sorted(NAMES)[:7], "unknown"]):
            with self.assertRaises(ValueError):
                roster("champions", players)

    def test_gauntlet_all_seats_and_deals_are_paired(self):
        rows = list(islice(schedule("gauntlet", 31), 34))
        for part in (rows[:17], rows[17:]):
            self.assertEqual(
                len({(seed, tuple(names[1:]), tuple(order)) for seed, names, order in part}), 1
            )
            self.assertEqual(len({names[0] for _, names, _ in part}), 17)
        self.assertNotEqual(rows[0][0], rows[-1][0])

    def test_independent_four_rotation_replay(self):
        tasks = [
            (51_000_021, ["council-t", "council-b", "move-selector", "amazo-2"], [3, 0, 2, 1]),
            next(schedule("gauntlet", 93)),
            (51_000_022, ["classic-easy", "win-ppo", "ppo", "zero-2"], [2, 1, 3, 0]),
        ]
        expected = bytes(x // 10 % 256 for games in replay(tasks) for g in games for x in g)
        self.assertEqual(simulate(tasks, 2), expected)

    def test_rank_turnover_and_tiebreak(self):
        a, b = totals(), totals()
        for i, name in enumerate("abcd"):
            add(a, name, 4, 24, 40 - i)
            add(b, name, 4, 24 + i, 40 - i)
        self.assertEqual(rank(a), list("abcd"))
        summary = stability([a, b], 2)
        self.assertEqual(summary["same_leader"], 0)
        self.assertEqual(summary["common"], 0)
        self.assertEqual(summary["rho"], -1)

    def test_archive_and_tie_credits_with_declared_small_fixture(self):
        names = sorted(NAMES)[:8]
        config = {"champions": (8, 10, 7, 81000000)}
        with tempfile.TemporaryDirectory() as folder, patch.dict(
            CONFIG, config, clear=True
        ), patch.dict(EARLY, {"champions": 7}):
            root = Path(folder)
            for i in range(10):
                jobs = list(schedule("champions", i, names))
                raw = bytes([8, 8, 8, 8] * 4 * len(jobs))
                path = root / f"champions-{i:03}.bin"
                path.write_bytes(raw)
                path.with_suffix(".json").write_text(
                    json.dumps(
                        {
                            "schedule": digest(encode(jobs)),
                            "scores": digest(raw),
                            "games": 4 * len(jobs),
                        }
                    )
                )
            packed = root / "packed.zip"
            pack(root, packed)
            with sheets(packed) as archive:
                stats = compare(archive, "champions", names)
            original = standings(root, "champions", names)
            for a, b in zip(stats["standings"], original):
                self.assertEqual(a["credit12"], b["credit12"])
                self.assertEqual(a["first"], 0.25)
                self.assertEqual(a["rank_range"], [1, 8])
                self.assertEqual(a["mean"], 80)
            self.assertEqual(stats["pairs"][0]["simultaneous"], [0, 0])
            with self.assertRaises(ValueError):
                list(records(root, "champions", 9, names[::-1]))
            path.write_bytes(raw[:-1])
            with self.assertRaises(ValueError):
                list(records(root, "champions", 9, names))
