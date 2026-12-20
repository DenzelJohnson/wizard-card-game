import unittest

from wizard_ai.research import extend, promotion, rank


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
