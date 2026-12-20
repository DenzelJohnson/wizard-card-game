"""Check the batched training worker against the independent reference simulator."""

import json
import struct
import subprocess
import unittest
from pathlib import Path
from random import Random

from wizard_ai import Simulation
from wizard_ai.phase25 import Engine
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

    def test_dqn_worker_follows_same_seat_for_three_choices_and_closes_each_hand(self):
        root = Path(__file__).resolve().parents[1]
        worker = ["node", "--experimental-strip-types", str(root / "training/rollout.mjs")]
        # The audit worker deals seed 1 first, including two dealer trump decisions.
        trace = json.loads(subprocess.check_output([*worker, "--audit"]).splitlines()[0])
        actor = json.loads((root / "src/ai/engine/dqn-network.json").read_text())
        request = {"games": 1, "seed": 1, "epsilon": 0, "actor": actor}
        wire = subprocess.check_output(
            [*worker, "--dqn"], input=(json.dumps(request) + "\n").encode()
        )
        spec, stats, data = wire.split(b"\n", 2)
        spec = json.loads(spec)
        rows = list(struct.iter_unpack(f"<{spec['stride']}f", data))
        self.assertEqual(json.loads(stats)["rows"], len(rows))

        sim = Simulation(first_dealer=trace["dealer"], decks=trace["decks"])
        chains = {}
        index = 0
        with Engine() as engine:
            policy = engine.factory("dqn", 0)(Random(17))
            while sim.observations:
                decisions = {}
                for view in sim.observations:
                    actions = view.legal_actions
                    decisions[view.seat] = policy(view)
                    if len(actions) == 1:
                        continue
                    phase, count, choice = rows[index][:3]
                    self.assertEqual(spec["phases"][int(phase)], view.phase.value)
                    self.assertEqual(len(actions), count)
                    self.assertEqual(actions[int(choice)], decisions[view.seat])
                    chains.setdefault((view.hand_number, view.seat), []).append(index)
                    index += 1
                sim.step(decisions)
        self.assertEqual(index, len(rows))
        winners = sim.result.winners
        for (hand, seat), indices in chains.items():
            for i, index in enumerate(indices):
                points, credit, link = rows[index][4:7]
                self.assertEqual(points, sim.result.hands[hand - 1].points[seat])
                self.assertAlmostEqual(credit, int(seat in winners) / len(winners))
                self.assertEqual(link, indices[i + 3] - index if i + 3 < len(indices) else 0)

    def test_all_previous_models_face_ppo_directly(self):
        from wizard_ai.panel import CANDIDATES
        from wizard_ai.phase3 import TABLES

        self.assertTrue(all(len(group) == 3 for group in TABLES))
        self.assertCountEqual(
            [p for group in TABLES for p in group],
            set(CANDIDATES) - {"ppo", "dqn", "hybrid-ppo", "hybrid-dqn"},
        )

    def test_dqn_faces_ppo_alongside_every_other_model(self):
        from wizard_ai.panel import CANDIDATES
        from wizard_ai.phase3 import DQN_TABLES

        self.assertTrue(all(len(group) == 3 and group[0] == "dqn" for group in DQN_TABLES))
        self.assertCountEqual(
            [p for group in DQN_TABLES for p in group[1:]],
            set(CANDIDATES) - {"ppo", "dqn", "hybrid-ppo", "hybrid-dqn"},
        )

    def test_hybrids_face_every_previous_opponent_together(self):
        from wizard_ai.panel import CANDIDATES
        from wizard_ai.phase3 import HYBRID_TABLES, run

        hybrids = {"hybrid-ppo", "hybrid-dqn"}
        self.assertTrue(all(len(t) == 4 and set(t[:2]) == hybrids for t in HYBRID_TABLES))
        self.assertCountEqual(
            [p for table in HYBRID_TABLES for p in table[2:]], set(CANDIDATES) - hybrids
        )
        report = run(45, 1, 1, hybrids=True)
        self.assertEqual(report["games"], 4 * len(HYBRID_TABLES))
        self.assertEqual({s["name"] for s in report["hybrids"]["standings"]}, hybrids)
        pair = report["hybrids"]["pair"]
        self.assertEqual(pair["ahead"] + pair["tied"] + pair["behind"], report["games"])
        self.assertIsNone(pair["gap_ci95"])  # All rotations and tables share a single deal.
