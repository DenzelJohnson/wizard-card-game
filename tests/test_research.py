import hashlib
import json
import unittest
from pathlib import Path

from wizard_ai.research import extend, promotion, rank, write_report


def report(elite, direct, mixed):
    return {"panels": {"elite": {"gap": elite}, "direct": {"gap": direct}, "mixed": {"gap": mixed}}}


class DecisionRules(unittest.TestCase):
    def test_rank_uses_both_fields_then_mixed_as_tiebreaker(self):
        models = {
            "first": report(0.02, 0.02, -0.04),
            "second": report(0.04, 0, -0.05),
            "third": report(0.05, -0.03, 0.3),
        }
        self.assertEqual(rank(models), ["first", "second", "third"])

    def test_extra_training_requires_sustained_positive_progress(self):
        self.assertFalse(extend([-0.04, -0.02, -0.01]))
        self.assertFalse(extend([0.01, 0.05, 0.04]))
        self.assertTrue(extend([-0.02, 0.01, 0.02]))

    def test_promotion_requires_positive_lower_bounds_and_guardrails(self):
        panels = {
            "elite": {"ci95": [0.01, 0.1]},
            "direct": {"ci95": [0.03, 0.2]},
            "mixed": {"gap": -0.01},
            "fixed": {"gap": 0.02},
        }
        self.assertTrue(promotion(panels))
        for field in ("elite", "direct"):
            self.assertFalse(promotion({**panels, field: {"ci95": [-0.01, 0.2]}}))
        for field in ("mixed", "fixed"):
            self.assertFalse(promotion({**panels, field: {"gap": -0.04}}))


ROOT = Path(__file__).resolve().parents[1]


class ArchivedExperiment(unittest.TestCase):
    def test_validation_and_checkpoint_hashes(self):
        def read(name):
            return json.loads((ROOT / "reports" / f"{name}.json").read_text())

        def check(name, expected):
            data = (ROOT / "research" / "weights" / name).read_bytes()
            self.assertEqual(hashlib.sha256(data).hexdigest(), expected, name)

        check("transformer.json", read("transformer-validation")["weights_sha256"])
        for i in (1, 2, 3):
            check(f"zero-{i}.json", read(f"zero-{i}")["sha256"])
        runs = read("scale-training")["runs"]
        self.assertEqual({r["config"]["learner"] for r in runs}, {"dqn", "ppo"})
        for run in runs:
            self.assertEqual(
                [c["matches"] for c in run["checkpoints"]][:4], [8192, 250000, 500000, 1000000]
            )
            for c in run["checkpoints"]:
                check(c["file"], c["sha256"])

    def test_standings_recomputed_from_rotated_deals(self):
        self.assertEqual(
            write_report(ROOT / "reports"), (ROOT / "reports" / "elite-results.md").read_text()
        )
