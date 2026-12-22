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
            for model in (
                "statistical",
                "flat",
                "math",
                "ppo",
                "dqn",
                "hybrid-ppo",
                "hybrid-dqn",
                "league-ppo",
                "league-dqn",
                "league-hybrid-ppo",
                "league-hybrid-dqn",
                "ensemble",
                "opponent-adaptive",
            ):
                bot = engine.factory(model, 6)
                a = Simulation(seed=57).run([bot(Random(i)) for i in range(4)])
                verify(a, 57)
                self.assertEqual(a, Simulation(seed=57).run([bot(Random(i)) for i in range(4)]))

    def test_browser_retains_archived_roster_and_adds_finalists(self):
        from wizard_ai.panel import CANDIDATES

        tool = Path(__file__).resolve().parents[1] / "tools" / "policy.mjs"
        ids = subprocess.check_output(
            ["node", "--experimental-strip-types", str(tool), "--models"], text=True
        )
        rankings = Path(__file__).resolve().parents[1] / "reports/phase9-ranking.json"
        leaders = json.loads(rankings.read_text())["standings"][:8]
        additions = {"cell-8", "cell-3", "cell-2", "cell-1", "darwin-2", "amazo-2", "council-t", "council-b"}
        self.assertCountEqual(json.loads(ids), set(CANDIDATES) | {r["name"] for r in leaders} | additions)

    def test_matched_panel_rotates_the_same_schedule(self):
        from wizard_ai.panel import CANDIDATES, run

        result = run(100, 1, 1)
        self.assertEqual(result["games"], 4 * len(CANDIDATES))
        self.assertEqual(len(result["standings"]), len(CANDIDATES))
        self.assertTrue(all(row["games"] == 4 for row in result["standings"]))

    def test_rotating_league_uses_same_three_rivals_for_each_candidate(self):
        from wizard_ai.panel import LEAGUE, NEURAL, _run_chunk

        seed = 181
        results = _run_chunk(range(seed, seed + 1), league=True)
        self.assertCountEqual(results, NEURAL)
        expected = {"candidate", *LEAGUE} - {LEAGUE[seed % 4]}
        schedule = [game.players for game in results["ppo"][0]]
        for games in results.values():
            self.assertEqual([game.players for game in games[0]], schedule)
            self.assertEqual({game.players.index("candidate") for game in games[0]}, set(range(4)))
            self.assertEqual(set(games[0][0].players), expected)
