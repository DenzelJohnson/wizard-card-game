"""Run from the repository root with python -m unittest training.test_scale."""

import json
import subprocess
import tempfile
import unittest
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

import numpy as np
import torch

from . import scale, scale_report


def worker(kind):
    return [
        "node",
        "--experimental-strip-types",
        str(Path(__file__).with_name("rollout.mjs")),
        "--scale",
        "--" + kind,
    ]


def trace_batch(kind):
    source = scale.ROOT / f"src/ai/engine/league-{kind}.json"
    request = {
        "games": 96,
        "seed": 19555551,
        "actor": json.loads(source.read_text()),
        "leagueStart": 0,
        "trace": True,
        "temperature": scale.TEMPERATURE,
        "epsilon": 0.06,
    }
    raw = subprocess.check_output(worker(kind), input=(json.dumps(request) + "\n").encode())
    header, stats, payload = raw.split(b"\n", 2)
    spec, report = json.loads(header), json.loads(stats)
    rows = np.frombuffer(payload, dtype="<f4").copy().reshape(-1, spec["stride"])
    return spec, report, torch.from_numpy(rows), request["actor"]


class ScaleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        torch.set_num_threads(1)
        cls.batches = {kind: trace_batch(kind) for kind in scale.SEEDS}

    def test_schedule_and_overlapping_deal_blocks(self):
        total = 0
        milestones = []
        for n, workers, milestone in scale.batches(5000000, 3):
            self.assertEqual(n % 16, 0)
            self.assertEqual(n % workers, 0)
            total += n
            if milestone:
                milestones.append(total)
        self.assertEqual(tuple(milestones), scale.MILESTONES)

        # Seed a second batch one match into the first batch, a different
        # seed that would silently repeat every deal except the last one.
        seeds = scale.DealSeeds("dqn")
        start = 1441
        overlap = start
        for _ in range(1 + 13 * 59):
            overlap = (1664525 * overlap + 1013904223) & 0xFFFFFFFF
        stream = Mock()
        stream.getrandbits.side_effect = [start, overlap, 4]
        self.assertEqual(seeds.reserve(stream), start)
        self.assertEqual(seeds.reserve(stream), 4)

    def test_frozen_start_rotating_roster_and_fractional_win(self):
        rivals = {"advanced", "intermediate", "league-dqn", "league-ppo"}
        for kind, (spec, report, data, actor) in self.batches.items():
            with self.subTest(learner=kind):
                self.assertEqual(scale.Learner(kind, spec).actor(), actor)
                self.assertEqual(report["seats"], [24] * 4)
                self.assertEqual(report["opponents"], {r: 72 for r in rivals})
                self.assertEqual(len(data), report["rows"])
                expected = []
                for game, trace in enumerate(report["traces"]):
                    learner = game % 4
                    self.assertIsNone(trace["roster"][learner])
                    self.assertEqual(len(rivals.intersection(trace["roster"])), 3)
                    best = max(trace["scores"])
                    expected.append(
                        (trace["scores"][learner] == best) / trace["scores"].count(best)
                    )
                self.assertTrue(any(0 < c < 1 for c in expected))
                self.assertAlmostEqual(report["credit"], sum(expected))
                # All 13 bids are non-forced, one per hand for the learner.
                bids = data[data[:, 0] == spec["phases"].index("bid")]
                torch.testing.assert_close(bids[:, 5], torch.tensor(expected).repeat_interleave(13))

    def test_hand_points_do_not_change_weights(self):
        for kind, (spec, _, rows, actor) in self.batches.items():
            with self.subTest(learner=kind):

                def weights_after(batch, kind=kind, spec=spec):
                    torch.manual_seed(7781)
                    learner = scale.Learner(kind, spec)
                    learner.learn(batch, 1, 0.01)
                    return learner.actor()

                changed = rows.clone()
                changed[:, 4] += 10000
                result = weights_after(rows)
                self.assertNotEqual(result, actor)
                self.assertEqual(result, weights_after(changed))

    def test_resume_matches_uninterrupted_for_both_algorithms(self):
        def run(kind, path, until, resume=False):
            args = SimpleNamespace(kind=kind, out=path, until=until, resume=resume)
            with subprocess.Popen(
                worker(kind), stdin=subprocess.PIPE, stdout=subprocess.PIPE
            ) as child, redirect_stdout(StringIO()):
                scale.train(args, [child])
            return (path / f"{kind}-{until}.json").read_bytes()

        with tempfile.TemporaryDirectory() as temp, patch.object(
            scale, "MILESTONES", (96, 192, 288)
        ), patch.object(scale, "CAPACITY", {"trump": 128, "bid": 1500, "play": 4096}):
            for kind in scale.SEEDS:
                with self.subTest(learner=kind):
                    out = Path(temp) / kind
                    full = run(kind, out.with_name(kind + "-full"), 288)
                    # The second checkpoint contains a wrapped DQN replay.
                    first = run(kind, out, 192)
                    with (out / "progress.jsonl").open("a") as log:
                        log.write('{"step":3}\n{"step":')
                    resumed = run(kind, out, 288, resume=True)
                    self.assertNotEqual(first, resumed)
                    self.assertEqual(full, resumed)
                    logs = (out / "progress.jsonl").read_text().splitlines()
                    self.assertEqual([json.loads(line)["matches"] for line in logs], [96, 192, 288])
                    self.assertEqual(len(scale_report.summary(out)["checkpoints"]), 3)
                    (out / f"{kind}-288.json").write_bytes(b"corrupt")
                    with self.assertRaisesRegex(ValueError, "invalid weights"):
                        scale_report.summary(out)
