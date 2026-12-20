"""Tensor-level checks with the optional training dependencies installed."""

import unittest

import torch
from torch import nn

from .dqn import Replay, targets, transitions


class DQNTests(unittest.TestCase):
    def test_double_q_uses_online_choice_and_frozen_value_and_masks_padding(self):
        spec = {"context": 1, "action": 1, "options": 3}
        # Executed state/action, points, win credit, count, next state, options.
        batch = torch.tensor(
            [
                [0, 0, 90, 1, 2, 0, 1, 2, 99],
                [0, 0, 30, 0.5, 0, 0, 1, 2, 99],
            ],
            dtype=torch.float,
        )
        online = nn.Linear(2, 1, bias=False)
        frozen = nn.Linear(2, 1, bias=False)
        with torch.no_grad():
            online.weight.copy_(torch.tensor([[0.0, 1.0]]))
            frozen.weight.copy_(torch.tensor([[0.0, -3.0]]))
        # Online prefers move 2, frozen prefers move 1. At terminal the
        # fractional win reward is blended with the hand payoff exactly once.
        actual = targets(batch, online, frozen, spec, 0.4)
        torch.testing.assert_close(actual, torch.tensor([-6.0, 0.8]))

    def test_relative_links_skip_other_seats_and_zero_is_terminal(self):
        spec = {"context": 1, "action": 1, "options": 2, "phases": ["trump", "bid", "play"]}
        rows = torch.tensor(
            [
                [1, 2, 1, 0, 20, 0, 2, 7, 3, 4],
                [2, 2, 0, 0, 10, 0, 0, 8, 5, 6],
                [2, 2, 0, 0, 20, 0, 0, 9, 7, 8],
            ],
            dtype=torch.float,
        )
        packed = transitions(rows, spec)
        self.assertEqual(packed[0].tolist(), [7, 4, 20, 0, 2, 9, 7, 8])
        self.assertEqual(packed[1:, 4].tolist(), [0, 0])
        rows[2, 0] = 1
        with self.assertRaises(ValueError):
            transitions(rows, spec)

    def test_replay_wraps_without_stale_or_borrowed_rows(self):
        replay = Replay(4, 1)
        rows = torch.arange(6, dtype=torch.float).reshape(6, 1)
        replay.extend(rows[:3])
        replay.extend(rows[3:])
        rows.zero_()
        self.assertEqual(replay.size, 4)
        self.assertEqual(sorted(replay.data.flatten().tolist()), [2, 3, 4, 5])
        self.assertGreaterEqual(replay.sample(16).min().item(), 2)
