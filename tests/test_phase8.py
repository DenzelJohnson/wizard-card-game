import copy
import json
import unittest

from wizard_ai.elite import ROOT
from wizard_ai.phase8_report import (
    FIELDS,
    audit_fit,
    compare,
    criteria,
    four_way,
    render,
)
from wizard_ai.phase8_table import BLOCKS, PLAYER, START, TABLE


class SelectorComparison(unittest.TestCase):
    def test_independent_fields_and_paired_deals(self):
        # The first field contributes two paired differences of 0 and 1.
        # Other fields contribute constant zero differences, despite variable shares.
        base = {f: {"blocks": [0.75, 0]} for f in FIELDS}
        player = copy.deepcopy(base)
        player[FIELDS[0]]["blocks"][1] = 1
        paired = compare(player, base)
        self.assertAlmostEqual(paired["gap"], 0.5 / 3)
        self.assertAlmostEqual(paired["ci95"][0], (0.5 - 1.96 * 0.5) / 3)
        self.assertAlmostEqual(paired["ci95"][1], (0.5 + 1.96 * 0.5) / 3)
        player[FIELDS[-1]]["blocks"].pop()
        with self.assertRaises(ValueError):
            compare(player, base)

    def test_all_four_predeclared_requirements_must_hold(self):
        ok = [{"ci95": [0.01, 0.05]}] * 2 + [{"gap": -0.03}] * 2
        self.assertTrue(all(criteria(*ok).values()))
        for i in range(4):
            bad = ok.copy()
            bad[i] = {"ci95": [0, 0.05]} if i < 2 else {"gap": -0.031}
            self.assertEqual(sum(criteria(*bad).values()), 3)

    def test_four_way_ties_and_missing_rotations(self):
        raw = {
            "seed": START,
            "games": 4 * BLOCKS,
            "samples": 64,
            "players": TABLE,
            "scores": [[[30, 30, 10, 20]] * 4 for _ in range(BLOCKS)],
        }
        shares = four_way(raw)
        self.assertEqual(shares[PLAYER], [0.5] * BLOCKS)
        self.assertEqual(shares[TABLE[-1]], [0] * BLOCKS)
        raw["scores"][-1].pop()
        with self.assertRaises(ValueError):
            four_way(raw)

    def test_published_scores_and_frozen_selector(self):
        root = ROOT / "reports"
        fit = json.loads((root / "phase8-training.json").read_text())
        with self.assertRaises(ValueError):
            audit_fit(fit, b"changed weights")
        self.assertEqual(render(root), (root / "phase8.md").read_text())
