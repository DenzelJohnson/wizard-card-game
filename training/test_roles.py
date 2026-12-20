import unittest

import numpy as np

from training.roles import WIDTH, groups, selected, targets


class RoleTests(unittest.TestCase):
    def setUp(self):
        self.data = np.zeros((6, 6 + WIDTH))
        self.data[:, 0] = [10, 10, 11, 11, 11, 11]
        self.data[:, 5] = [20, 60, 1, 3, 9, 7]
        self.data[:, -1] = [1, 0, 0, 0, 0, 1]

    def test_centers_only_within_a_decision(self):
        d = self.data
        d[:, 4] = 1000
        np.testing.assert_allclose(targets(d), np.array([-20, 20, -4, -2, 4, 2]) / 40)
        # No influence from the absolute level of a different hand's outcome.
        d[2:, 5] += 20
        np.testing.assert_allclose(targets(d)[:2], [-0.5, 0.5])

    def test_argmax_excludes_padding_and_breaks_ties_by_legal_order(self):
        np.testing.assert_equal(selected(self.data, [-4, -2, -2, -1, -1, -2]), [1, 3])

    def test_incomplete_examples_and_ambiguous_references_fail(self):
        with self.assertRaises(ValueError):
            groups(self.data[1:])
        self.data[1, -1] = 1
        with self.assertRaises(ValueError):
            groups(self.data)
