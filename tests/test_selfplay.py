"""Check the batched training worker against the independent reference simulator."""

import json
import subprocess
import unittest
from pathlib import Path

from wizard_ai import Simulation
from wizard_ai.rules import Suit
from wizard_ai.simulator import Phase


class RolloutTests(unittest.TestCase):
    def test_worker_matches_reference(self):
        worker = Path(__file__).resolve().parents[1] / "training" / "rollout.mjs"
        lines = subprocess.check_output(
            ["node", "--experimental-strip-types", str(worker), "--audit"], text=True
        ).splitlines()
        self.assertEqual(len(lines), 16)
        phases = set()
        for line in lines:
            trace = json.loads(line)
            sim = Simulation(first_dealer=trace["dealer"], decks=trace["decks"])
            actions = iter(trace["actions"])
            while sim.observations:
                decisions = {}
                for view in sim.observations:
                    seat, phase, legal, choice, scores, bids = next(actions)
                    phases.add(phase)
                    self.assertEqual((seat, phase), (view.seat, view.phase.value))
                    self.assertEqual(scores, list(view.scores))
                    self.assertEqual(bids, list(view.bids or []))
                    if view.phase is Phase.TRUMP:
                        legal = list(map(Suit, legal))
                        choice = Suit(choice)
                    self.assertEqual(legal, list(view.legal_actions))
                    decisions[seat] = choice
                sim.step(decisions)
            self.assertIsNone(next(actions, None))
            self.assertEqual(trace["scores"], list(sim.result.scores))
            self.assertEqual(trace["points"], [list(hand.points) for hand in sim.result.hands])
        self.assertEqual(phases, {"trump", "bid", "play"})

    def test_all_previous_models_face_ppo_directly(self):
        from wizard_ai.panel import CANDIDATES
        from wizard_ai.phase3 import TABLES

        self.assertTrue(all(len(group) == 3 for group in TABLES))
        self.assertCountEqual([p for group in TABLES for p in group], set(CANDIDATES) - {"ppo"})
