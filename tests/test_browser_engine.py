import json
import subprocess
import unittest
from pathlib import Path
from random import Random

from wizard_ai import Simulation
from wizard_ai.opponents import benchmarks
from wizard_ai.phase25 import Engine
from wizard_ai.validation import verify


class EngineTests(unittest.TestCase):
    def test_deterministic_ports_match_reference(self):
        with Engine() as engine:
            for model in ("basic", "intermediate", "advanced"):
                policy = benchmarks()[model](Random(0))
                browser = engine.factory(model, 8)(Random(1))
                for seed in range(8):
                    game = Simulation(seed=seed)
                    while game.observations:
                        decisions = {}
                        for view in game.observations:
                            action = browser(view)
                            self.assertEqual(action, policy(view), (model, view))
                            decisions[view.seat] = action
                        game.step(decisions)
                    verify(game.result, seed)

    def test_search_and_learned_models_replay_verified_games(self):
        with Engine() as engine:
            for model in ("statistical", "flat", "math", "ppo", "dqn", "hybrid-ppo", "hybrid-dqn"):
                bot = engine.factory(model, 6)
                a = Simulation(seed=57).run([bot(Random(i)) for i in range(4)])
                verify(a, 57)
                self.assertEqual(a, Simulation(seed=57).run([bot(Random(i)) for i in range(4)]))

    def test_matched_panel_covers_browser_dropdown(self):
        from wizard_ai.panel import CANDIDATES

        tool = Path(__file__).resolve().parents[1] / "tools" / "policy.mjs"
        ids = subprocess.check_output(
            ["node", "--experimental-strip-types", str(tool), "--models"], text=True
        )
        self.assertCountEqual(json.loads(ids), CANDIDATES.keys())

    def test_matched_panel_rotates_the_same_schedule(self):
        from wizard_ai.panel import CANDIDATES, run

        result = run(100, 1, 1)
        self.assertEqual(result["games"], 4 * len(CANDIDATES))
        self.assertEqual(len(result["standings"]), len(CANDIDATES))
        self.assertTrue(all(row["games"] == 4 for row in result["standings"]))
