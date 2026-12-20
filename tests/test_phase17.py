import json
import tempfile
import unittest
from collections import Counter
from itertools import combinations
from pathlib import Path

from wizard_ai.phase16 import digest, simulate
from wizard_ai.phase16_verify import replay
from wizard_ai.phase17 import (
    CHAMPIONS,
    FIELDS,
    ORIGINAL,
    PLAYERS,
    ROOT,
    SHARDS,
    STYLES,
    read,
    schedule,
    tasks,
)


class KakashiTests(unittest.TestCase):
    def test_balanced_and_disjoint(self):
        groups, total = set(), 0
        for k in range(SHARDS):
            counts = Counter()
            rivals = Counter()
            elite = Counter()
            styles = Counter()
            for panel, group in schedule(k):
                seed, names, seats = group[0]
                self.assertNotIn(seed, groups)
                self.assertEqual(sorted(seats), list(range(4)))
                groups.add(seed)
                counts[panel] += 4
                total += 4 * len(group)
                if panel in FIELDS:
                    self.assertEqual([g[1][0] for g in group], list(PLAYERS))
                    for job in group:
                        self.assertEqual((job[0], job[1][1:], job[2]), (seed, names[1:], seats))
                else:
                    self.assertEqual(len(group), 1)
                    self.assertEqual(len(set(names)), 4)
                if panel == "mixed":
                    rivals.update(names[1:])
                if panel == "champions":
                    elite[tuple(names[1:])] += 1
                if panel == "gauntlet":
                    styles[names[1].split(":")[0]] += 1
            self.assertEqual(rivals, dict.fromkeys(ORIGINAL, 2))
            self.assertEqual(elite, dict.fromkeys(combinations(CHAMPIONS, 3), 1))
            self.assertEqual(styles, dict.fromkeys(STYLES, 4))
            self.assertEqual(
                counts,
                {
                    "mixed": 160,
                    "champions": 224,
                    "gauntlet": 176,
                    "head-to-head": 120,
                    "parents": 60,
                    "parents-2": 60,
                },
            )
        self.assertEqual(total, 48640)

    def test_replay_new_models_through_both_engines(self):
        selected = tasks(0)[-1:] + tasks(0)[480:482]
        self.assertEqual([j[1][0] for j in selected[1:]], list(PLAYERS[:2]))
        actual = simulate(selected, 2)
        expected = bytes(
            x // 10 % 256 for games in replay(selected) for game in games for x in game
        )
        self.assertEqual(expected, actual)

    def test_frozen_weights_and_training_split(self):
        report = json.loads((ROOT / "reports/phase17-training.json").read_text())
        self.assertEqual(
            digest((ROOT / "research/weights/kakashi.json").read_bytes()), report["weights_sha256"]
        )
        self.assertEqual(sum(x["games"] for x in report["shards"]), 4096)
        for j, model in enumerate(PLAYERS[:2]):
            info = report["models"][model]
            self.assertEqual(sum(info["rows"]), sum(x["rows"][j] for x in report["shards"]))
            self.assertEqual(info["selected"], max(info["validation"], key=info["validation"].get))
            checked = info["holdout"]
            for p in ("chose_hiruzen", "chose_darwin"):
                self.assertGreater(checked[p], 0)

    def test_reject_corrupt_shard(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "phase17-00.bin").write_bytes(b"")
            (root / "phase17-00.json").write_text("{}")
            with self.assertRaises(ValueError):
                read(root, 0)
