"""Synthetic score sheets exercise the importer only. They are never study evidence."""

import json
import unittest
from io import StringIO
from unittest.mock import patch

from wizard_ai import human_trial
from wizard_ai.human_eval import evaluate
from wizard_ai.rules import HAND_SIZES
from wizard_ai.simulator import Phase, Simulation


def sheet(number=1):
    return {
        "source": "consented-human",
        "match_id": f"{number:016x}",
        "model": "amazo",
        "humans": [None, "a" * 16, "b" * 16, "c" * 16],
        "expertise": "self-reported-experts",
        "hands": [{"bids": [0] * 4, "tricks": [size, 0, 0, 0]} for size in HAND_SIZES],
        "scores": [-550, 260, 260, 260],
    }


def report(*games):
    return evaluate(map(json.dumps, games))


class HumanEvaluation(unittest.TestCase):
    def test_repeated_volunteers_and_tie_credit(self):
        first, second = sheet(), sheet(2)
        second["humans"].reverse()
        result = report(first, second)
        self.assertEqual(result["matches"], 2)
        self.assertEqual(result["unique_volunteers"], 3)
        self.assertNotIn(first["humans"][1], json.dumps(result))
        (group,) = result["groups"]
        self.assertEqual(group["unique_volunteers"], 3)
        self.assertEqual(group["model_seat_counts"], [1, 0, 0, 1])
        model, people = group["model_results"], group["human_results"]
        self.assertEqual(model["appearances"], 2)
        self.assertEqual(model["shared_first"], 1)
        self.assertEqual(model["win_share"], 1 / 6)
        self.assertEqual(model["bid_accuracy"], 0.5)
        self.assertEqual(model["mean_score"], -145)
        self.assertEqual(people["appearances"], 6)
        self.assertEqual(people["win_share"], 5 / 18)
        self.assertAlmostEqual(group["share_gap"], -1 / 9)

    def test_solo_three_model_seats_are_one_match(self):
        game = sheet()
        game["humans"] = [None, None, None, "d" * 16]
        for hand in game["hands"]:
            hand["bids"] = hand["tricks"]
        game["scores"][0] = 810
        (group,) = report(game)["groups"]
        self.assertEqual(group["matches"], 1)
        self.assertEqual(group["humans_per_match"], 1)
        self.assertEqual(group["model_results"]["win_share"], 1 / 3)
        self.assertEqual(group["model_results"]["outright_first"], 1)
        self.assertEqual(group["human_results"]["win_share"], 0)

    def test_all_miss_and_split_credit_four_ways(self):
        game = sheet()
        for hand in game["hands"]:
            hand["bids"] = [hand["tricks"][0] - 1, 1, 1, 1]
        game["scores"] = [-130] * 4
        (group,) = report(game)["groups"]
        self.assertEqual(group["model_results"]["win_share"], 0.25)
        self.assertEqual(group["human_results"]["win_share"], 0.25)
        self.assertEqual(group["human_results"]["bid_accuracy"], 0)
        self.assertEqual(group["share_gap"], 0)

    def test_groups_separate_versions_formats_and_expertise(self):
        games = [sheet(n) for n in range(5)]
        games[1]["model"] = "amazo-1"
        games[2]["model"] = "amazo-2"
        games[3]["humans"][2:] = [None, None]
        games[4]["expertise"] = "other"
        result = report(*games)
        self.assertEqual(result["unique_volunteers"], 3)
        self.assertEqual([g["matches"] for g in result["groups"]], [1] * 5)
        self.assertEqual(report()["groups"], [])

    def test_reject_invalid_scores_hands_and_unattested_games(self):
        for update in [
            {"scores": [-550, 260, 260, 270]},
            {"scores": [-550, 260, 260, 260.0]},
            {"hands": sheet()["hands"][:-1]},
            {"humans": [None] * 4},
            {"humans": [None, None, "a" * 16, "b" * 16]},
            {"humans": [None, "a" * 16, "b" * 16, "a" * 16]},
            {"humans": ["name", None, None, None]},
            {"match_id": "personal-identifier"},
            {"expertise": "verified"},
            {"source": "simulated"},
            {"model": "other"},
            {"notes": "private"},
        ]:
            with self.subTest(update=update), self.assertRaisesRegex(ValueError, "line 2"):
                report(sheet(), {**sheet(2), **update})
        for field, values in [
            ("bids", [False, 0, 0, 0]),
            ("bids", [1, 2, 0, 0]),
            ("tricks", [1, 1, 0, 0]),
            ("tricks", [1, 0, 0]),
            ("tricks", [1, -1, 1, 0]),
            ("extra", []),
        ]:
            game = sheet()
            game["hands"][6][field] = values
            with self.subTest(values=values), self.assertRaisesRegex(ValueError, "hand 7"):
                report(game)

    def test_duplicates_and_malformed_json_abort_import(self):
        with self.assertRaisesRegex(ValueError, "line 2.*duplicate match"):
            report(sheet(), sheet())
        for line in ["{", "[]", '{"model":"amazo",' + json.dumps(sheet())[1:]]:
            with self.subTest(line=line), self.assertRaisesRegex(ValueError, "line 1"):
                evaluate([line])


class TrialRunner(unittest.TestCase):
    def test_real_amazo_completes_match_with_three_mock_players(self):
        result = human_trial.play("amazo", (0, 1, 2), lambda view: view.legal_actions[0])
        self.assertEqual(len(result.hands), 13)

    def test_mock_seats_use_sealed_bids_and_real_policy_bridge(self):
        observed = []
        requests = []
        factory = human_trial.Engine.factory

        def stand_in(engine, model, samples):
            requests.append((model, samples))
            return factory(engine, "advanced", samples)

        def mock_choice(view):
            observed.append(view)
            return view.legal_actions[0]

        for volunteers in [(0,), (1, 2, 3)]:
            observed.clear()
            requests.clear()
            with patch.object(human_trial.Engine, "factory", stand_in):
                result = human_trial.play("amazo-2", volunteers, mock_choice)
            self.assertEqual(requests, [("amazo-2", 64)] * (4 - len(volunteers)))
            self.assertEqual({v.seat for v in observed}, set(volunteers))
            bids = [v for v in observed if v.phase is Phase.BID]
            self.assertEqual(len(bids), 13 * len(volunteers))
            self.assertTrue(all(v.bids is None for v in bids))
            self.assertTrue(all(v.bids is not None for v in observed if v.phase is Phase.PLAY))
            self.assertTrue(all("sealed" in human_trial.display(v) for v in bids))
            humans = [f"{i:016x}" if i in volunteers else None for i in range(4)]
            game = human_trial.score_sheet(result, "amazo-2", humans, "other")
            self.assertEqual(set(game), set(sheet()))
            self.assertEqual(report(game)["unique_volunteers"], len(volunteers))

    def test_private_screen_closes_on_cancel_and_choice_must_be_legal(self):
        view = Simulation(42).observations[0]
        with patch("builtins.input", return_value=""), patch("sys.stdout", new=StringIO()) as log:
            with patch("getpass.getpass", side_effect=["-1", "99", "0"]):
                self.assertEqual(human_trial.private_choice(view), view.legal_actions[0])
            with patch("getpass.getpass", side_effect=KeyboardInterrupt), self.assertRaises(
                KeyboardInterrupt
            ):
                human_trial.private_choice(view)
            self.assertEqual(log.getvalue().count("\x1b[?1049l"), 2)

    def test_past_plays_are_public_while_current_bids_stay_hidden(self):
        match = Simulation(42)
        while match.observations[0].hand_number == 1:
            match.step({v.seat: v.legal_actions[0] for v in match.observations})
        view = match.observations[0]
        actions = patch("getpass.getpass", side_effect=["S", "H1", "0"])
        with patch("builtins.input", return_value=""), patch(
            "sys.stdout", new=StringIO()
        ) as log, actions:
            human_trial.private_choice(view)
        self.assertIn("Trick 7", log.getvalue())
        self.assertIn("Bids sealed", log.getvalue())

    def test_declining_blocks_collection(self):
        declined = self.assertRaisesRegex(ValueError, "declined")
        with patch("builtins.input", return_value=""), patch(
            "sys.stdout", new=StringIO()
        ), declined:
            human_trial.check_in([0])

    def test_every_volunteer_must_report_expertise(self):
        codes = ["a" * 16, "b" * 16, "c" * 16]
        prompts = ["", "YES", "y", "", "YES", "N", "", "YES", "yes"]
        prompts = patch("builtins.input", side_effect=prompts)
        codes_in = patch("getpass.getpass", side_effect=codes)
        with prompts, patch("sys.stdout", new=StringIO()), codes_in:
            humans, expertise = human_trial.check_in([3, 0, 2])
        self.assertEqual(humans, [codes[1], None, codes[2], codes[0]])
        self.assertEqual(expertise, "other")

    def test_reject_bad_seats_and_unknown_policies_before_play(self):
        for seats in [(0, 0, 1), (0, 1), (0, 1, 5), (True,), ()]:
            with self.subTest(seats=seats), self.assertRaises(ValueError):
                human_trial.play("amazo", seats, None)
        with self.assertRaises(ValueError):
            human_trial.play("advanced", (0,), None)
