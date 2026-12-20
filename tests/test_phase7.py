import unittest
from collections import Counter
from random import Random

from wizard_ai.panel import CANDIDATES
from wizard_ai.phase7 import PLAYER, RIVALS, START, report, trio
from wizard_ai.research import REQUIRED
from wizard_ai.tournament import Match, lineups


class OpponentTournament(unittest.TestCase):
    def test_covers_every_browser_and_research_policy(self):
        self.assertEqual(len(RIVALS), 40)
        self.assertEqual(set(RIVALS), (set(CANDIDATES) | REQUIRED) - {PLAYER})
        for cycle in range(2):
            counts = Counter()
            for j in range(len(RIVALS)):
                rivals = trio(START, cycle * len(RIVALS) + j)
                self.assertEqual(len(set(rivals)), 3)
                counts.update(rivals)
            self.assertEqual(counts, Counter({name: 3 for name in RIVALS}))

    def test_shared_tables_and_credit(self):
        blocks = []
        for i in range(len(RIVALS)):
            names = (PLAYER, *trio(START, i))
            # Splitting every first place four ways gives each player 25%.
            blocks.append([Match(group, (20,) * 4, ()) for group in lineups(names, START + i)])
        summary = report(blocks, START)
        self.assertEqual(summary["win_share"], 0.25)
        self.assertEqual(summary["games"], 160)
        for row in summary["rivals"]:
            self.assertEqual(row["tied"], 12)
            self.assertEqual(row["gap"], 0)
            self.assertEqual(row["ci95"], [0, 0])
        with self.assertRaises(ValueError):
            report(blocks[:-1], START)

    def test_browser_and_tournament_execute_the_same_player(self):
        from wizard_ai.elite import ROOT
        from wizard_ai.phase25 import Engine
        from wizard_ai.simulator import Simulation
        from wizard_ai.validation import verify

        games = []
        for tool in ("tools", "research"):
            with Engine(tool=ROOT / tool / "policy.mjs") as engine:
                players = [
                    engine.factory(model, 8)(Random(190 + s))
                    for s, model in enumerate((PLAYER, "ensemble", "league-hybrid-dqn", "advanced"))
                ]
                result = Simulation(seed=8300555).run(players)
                verify(result, 8300555)
                games.append(result)
        self.assertEqual(games[0], games[1])


class PublishedResults(unittest.TestCase):
    def test_full_roster_and_published_tables(self):
        import json

        from wizard_ai.elite import ROOT
        from wizard_ai.phase7_report import render

        root = ROOT / "reports"
        results = json.loads((root / "phase7-direct.json").read_text())
        self.assertEqual(results["games"], 3200)
        self.assertEqual(len(results["rivals"]), len(RIVALS))
        self.assertEqual({p["games"] for p in results["rivals"]}, {240})
        self.assertEqual(render(root), (root / "phase7.md").read_text())

    def test_historical_browser_scores_are_preserved(self):
        import json

        from wizard_ai.elite import ROOT

        def shares(stem):
            data = json.loads((ROOT / "reports" / f"{stem}-panel.json").read_text())
            self.assertEqual(data["config"]["seed"], 430000)
            self.assertEqual(data["config"]["blocks"], 200)
            return {row["name"]: row["win_share"] for row in data["standings"]}

        previous = shares("league-hybrids")
        current = shares("phase7")
        self.assertEqual(set(current) - set(previous), {"ensemble", PLAYER})
        for name, old in previous.items():
            self.assertAlmostEqual(current[name], old)
