import unittest

import numpy as np

from training.selector import START, STRIDE, labels, paired, predict, split


class SelectorTrainingTest(unittest.TestCase):
    def test_every_decision_from_each_deal_stays_in_one_split(self):
        rows = np.zeros((12, STRIDE))
        rows[:, 0] = START + np.repeat([0, 6143, 6144, 7167, 7168, 8191], 2)
        train, dev, test = split(rows)
        self.assertEqual((len(train), len(dev), len(test)), (4, 4, 4))
        self.assertLess(max(train[:, 0]), min(dev[:, 0]))
        self.assertLess(max(dev[:, 0]), min(test[:, 0]))
        rows[0, 0] = START + 8192
        with self.assertRaises(ValueError):
            split(rows)

    def test_labels_ignore_the_raw_hand_points(self):
        rows = np.zeros((3, STRIDE))
        rows[:, [2, 4]] = 100
        rows[:, [3, 5]] = [(0, 40), (40, 0), (10, 10)]
        np.testing.assert_equal(labels(rows), [1, -1, 0])

    def test_repeated_decisions_do_not_shrink_clustered_uncertainty(self):
        d = np.array([2.0, -1.0, 1.0])
        g = np.array([7, 8, 9])
        a, b = paired(d, g), paired(d.repeat(4), g.repeat(4))
        np.testing.assert_allclose(a["ci95"], b["ci95"])

    def test_network_evaluation_includes_linear_models(self):
        inputs = np.array([[2.0, 4.0]])
        nets = [[[[[1, 0]], [0]]], [[[[0, 1]], [0]]]]
        self.assertAlmostEqual(predict(nets, inputs)[0], 3.0)
