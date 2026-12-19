import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from wizard_ai import JESTER, Phase, Simulation
from wizard_ai.validation import verify


class BatchTest(unittest.TestCase):
    def test_verifier_detects_bad_deal_play_winner_and_scoring(self):
        result = Simulation(seed=1).run([lambda v: v.legal_actions[-1]] * 4)
        verify(result, seed=1)
        with self.assertRaises(ValueError):
            verify(result, seed=2)
        hand = result.hands[0]
        trick = hand.tricks[0]
        for bad in [
            hand._replace(upcard=-1),
            hand._replace(bids=(0, 0, 0, 8)),
            hand._replace(tricks=(trick._replace(cards=(1, 1, 1, 1)),) + hand.tricks[1:]),
            hand._replace(
                tricks=(trick._replace(winner=(trick.winner + 1) % 4),) + hand.tricks[1:]
            ),
            hand._replace(scores=(123,) * 4),
        ]:
            with self.assertRaises(ValueError):
                verify(result._replace(hands=(bad,) + result.hands[1:]), seed=1)

    def test_randomized_full_games(self):
        from random import Random

        for seed in range(100):
            rng = Random(str(seed))
            result = Simulation(seed=seed).run([lambda v, rng=rng: rng.choice(v.legal_actions)] * 4)
            verify(result, seed=seed)

    def test_replay_all_jesters(self):
        # Seed 102 gives each player a jester in the opening hand.
        def lead_jesters(view):
            if view.phase == Phase.PLAY and JESTER in view.hand:
                return JESTER
            return view.legal_actions[0]

        result = Simulation(seed=102).run([lead_jesters] * 4)
        trick = result.hands[0].tricks[0]
        self.assertEqual(trick.cards, (JESTER,) * 4)
        self.assertEqual(trick.winner, trick.leader)
        verify(result, seed=102)

    def test_single_game_cli(self):
        output = subprocess.check_output([sys.executable, "-m", "wizard_ai"], text=True)
        self.assertIn("1 game simulated", output)
        self.assertIn("55 tricks", output)

    def test_reproducible_cli_batch_and_history(self):
        with tempfile.TemporaryDirectory() as directory:
            command = [sys.executable, "-m", "wizard_ai", "--games", "3", "--seed", "8", "--verify"]
            paths = [Path(directory) / name for name in ("a.jsonl", "b.jsonl")]
            for path in paths:
                output = subprocess.check_output(command + ["--history", str(path)], text=True)
                self.assertIn("3 games", output)
                self.assertIn("165 tricks", output)
                self.assertIn("660 plays", output)
                self.assertIn("156 bids", output)
                self.assertIn("verified", output)
            self.assertEqual(paths[0].read_bytes(), paths[1].read_bytes())
            records = [json.loads(line) for line in paths[0].read_text().splitlines()]
            self.assertEqual([r["seed"] for r in records], [8, 9, 10])
            for record in records:
                self.assertEqual(len(record["hands"]), 13)
                self.assertEqual(record["hands"][-1]["scores"], record["scores"])
                self.assertEqual(len(record["hands"][0]["tricks"][0]["cards"]), 4)
                self.assertTrue(record["winners"])
            existing = subprocess.run(
                command + ["--history", str(paths[0])], check=False, capture_output=True
            )
            self.assertNotEqual(existing.returncode, 0)
            self.assertEqual(paths[0].read_bytes(), paths[1].read_bytes())

    def test_rejects_invalid_batch_size(self):
        run = subprocess.run(
            [sys.executable, "-m", "wizard_ai", "--games", "0"], check=False, capture_output=True
        )
        self.assertEqual(run.returncode, 2)


if __name__ == "__main__":
    unittest.main()
