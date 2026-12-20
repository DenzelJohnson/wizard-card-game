"""Fine-tune a frozen league player using only split match-win credit.

From the repository root run python -m training.scale dqn --out runs/scale-dqn
or substitute ppo. Use --resume to continue with the saved replay, networks,
optimizers, target and random streams from a previous checkpoint.
"""

import argparse
import copy
import hashlib
import json
import random
import subprocess
import time
from contextlib import ExitStack
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import torch
from torch import nn

from .dqn import QNetwork, Replay, targets, transitions
from .train import Policy, collect, initialize, update

ROOT = Path(__file__).resolve().parents[1]
MILESTONES = (8192, 250000, 500000, 1000000, 2000000, 3000000, 4000000, 5000000)
SEEDS = {"dqn": 4500301, "ppo": 4500302}
GAMES = 384
CAPACITY = {"trump": 4096, "bid": 32768, "play": 98304}
BATCHES = {"trump": (1, 128), "bid": (4, 1024), "play": (8, 1024)}
TEMPERATURE = 1.5
LR = {"dqn": 0.00009, "ppo": 0.00019}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def deal_jump():
    """Compose the JS generator for a dealer draw and 13 shuffles of 60 cards."""
    a, b = 1, 0
    for _ in range(1 + 13 * 59):
        a = (1664525 * a) & 0xFFFFFFFF
        b = (1664525 * b + 1013904223) & 0xFFFFFFFF
    return a, b


class DealSeeds:
    """Assign disjoint blocks of match starts across both training runs."""

    def __init__(self, kind):
        self.kind = kind
        self.streams = {k: random.Random(seed) for k, seed in SEEDS.items()}
        self.ends = set()
        self.a, self.b = deal_jump()

    def reserve(self, stream):
        # Equal length intervals on the RNG cycle intersect only if one
        # contains an endpoint of the other. Reserve the largest possible
        # two-worker tail for every block, even for a smaller rollout.
        while True:
            first = last = stream.getrandbits(32)
            for i in range(GAMES // 2):
                if i:
                    last = (last * self.a + self.b) & 0xFFFFFFFF
                if last in self.ends:
                    break
            else:
                self.ends.update((first, last))
                return first

    def getrandbits(self, k):
        if k != 32:
            raise ValueError("the worker consumes a 32-bit seed")
        pair = {name: self.reserve(rng) for name, rng in self.streams.items()}
        return pair[self.kind]


def batches(until, workers):
    games = 0
    while games < until:
        milestone = next(n for n in MILESTONES if n > games)
        n = min(GAMES, milestone - games)
        # Keep complete 16-game blocks, including shorter milestone batches.
        nw = next(k for k in range(workers, 0, -1) if n % k == 0)
        if n // nw > GAMES // 2:
            raise ValueError("worker batch exceeds the reserved deal block")
        games += n
        yield n, nw, games == milestone


class Learner:
    def __init__(self, kind, spec):
        self.spec = spec
        self.dqn = kind == "dqn"
        self.nets = {
            p: QNetwork(spec) if self.dqn else Policy(spec, TEMPERATURE) for p in spec["phases"]
        }
        initialize(self.nets, f"league-{kind}.json", actor_only=not self.dqn)
        self.optim = {
            p: torch.optim.Adam(net.parameters(), lr=LR[kind]) for p, net in self.nets.items()
        }
        if self.dqn:
            self.frozen = copy.deepcopy(self.nets["play"]).requires_grad_(False)
            self.d = spec["context"] + spec["action"]
            cols = self.d + 3 + spec["stride"] - 7
            self.replay = {p: Replay(n, cols) for p, n in CAPACITY.items()}

    def actor(self):
        return {p: net.export() if self.dqn else net.actor() for p, net in self.nets.items()}

    def checkpoint(self):
        result = {
            "nets": {p: n.state_dict() for p, n in self.nets.items()},
            "optim": {p: o.state_dict() for p, o in self.optim.items()},
        }
        if self.dqn:
            result["frozen"] = self.frozen.state_dict()
            result["replay"] = {
                p: (r.cursor, r.data[: r.size].clone()) for p, r in self.replay.items()
            }
        return result

    def restore(self, state):
        for p, n in self.nets.items():
            n.load_state_dict(state["nets"][p])
            self.optim[p].load_state_dict(state["optim"][p])
        if self.dqn:
            self.frozen.load_state_dict(state["frozen"])
            for p, (cursor, data) in state["replay"].items():
                replay = self.replay[p]
                replay.extend(data)
                replay.cursor = cursor

    def learn(self, rows, step, progress):
        if not self.dqn:
            args = SimpleNamespace(
                league=True, win_weight=1.0, epochs=2, minibatch=2048, lr=LR["ppo"]
            )
            for i, (p, policy) in enumerate(self.nets.items()):
                update(policy, self.optim[p], rows[rows[:, 0] == i], args, progress)
            return

        experience = transitions(rows, self.spec)
        for i, (p, net) in enumerate(self.nets.items()):
            mask = rows[:, 0] == i
            examples = experience[mask]
            with torch.no_grad():
                estimates = net(examples[:, : self.d]).flatten()
                torch.testing.assert_close(estimates, rows[mask, 3], rtol=1e-4, atol=2e-4)
            self.replay[p].extend(examples)

        for p, net in self.nets.items():
            count, size = BATCHES[p]
            if self.replay[p].size < size:
                continue
            optimizer = self.optim[p]
            optimizer.param_groups[0]["lr"] = LR["dqn"] * (1 - 0.85 * progress)
            for _ in range(count):
                batch = self.replay[p].sample(size)
                y = targets(batch, self.nets["play"], self.frozen, self.spec, mix=1.0)
                loss = nn.functional.mse_loss(net(batch[:, : self.d]).flatten(), y)
                optimizer.zero_grad(set_to_none=True)
                loss.backward()
                nn.utils.clip_grad_norm_(net.parameters(), 1, error_if_nonfinite=True)
                optimizer.step()
        if step % 10 == 0:
            self.frozen.load_state_dict(self.nets["play"].state_dict())


def train(args, workers):
    torch.set_num_threads(1)
    seed = SEEDS[args.kind]
    torch.manual_seed(seed)
    seeds = DealSeeds(args.kind)
    specs = [json.loads(w.stdout.readline()) for w in workers]
    spec = specs[0]
    if not all(s == spec for s in specs):
        raise RuntimeError("inconsistent worker dimensions")
    rivals = spec.pop("rivals")
    learner = Learner(args.kind, spec)
    config = {
        "learner": args.kind,
        "seed": seed,
        "rivals": rivals,
        "reward": "2 * (split first-place credit - 0.25)",
        "workers": len(workers),
        "games": GAMES,
        "network": spec,
        "lr": LR[args.kind],
        "torch": str(torch.__version__),
        "numpy": np.__version__,
        "inputs": {
            name: digest(ROOT / f"src/ai/engine/league-{name}.json") for name in ("dqn", "ppo")
        },
    }
    if learner.dqn:
        config.update(capacity=CAPACITY, batches=BATCHES, sync=10)
    else:
        config.update(epochs=2, minibatch=2048, temperature=TEMPERATURE)

    out = args.out
    config_file = out / "config.json"
    log = out / "progress.jsonl"
    latest = out / "latest.pt"
    games = decisions = step = points = hits = 0
    credit = elapsed = 0.0
    packed_config = json.dumps(config, indent=2) + "\n"
    if args.resume:
        if config_file.read_text() != packed_config:
            raise ValueError("checkpoint configuration has changed")
        saved = torch.load(latest, map_location="cpu", weights_only=True)
        learner.restore(saved["model"])
        torch.set_rng_state(saved["rng"])
        games, decisions, step, points, hits, credit, elapsed = saved["stats"]
        # Replay seed reservations only. No games, rewards or updates are rerun.
        consumed = sum(nw for _, nw, _ in batches(games, len(workers)))
        for _ in range(consumed):
            seeds.getrandbits(32)
        if seeds.streams[args.kind].getstate() != saved["seeds"]:
            raise ValueError("deal schedule has changed")
        del saved
        # Remove interval reports after the last durable checkpoint.
        restored = log.with_suffix(".tmp")
        restored.write_text(
            "".join(
                line
                for line in log.read_text().splitlines(True)
                if line.endswith("\n") and json.loads(line)["step"] <= step
            )
        )
        restored.replace(log)
    else:
        out.mkdir(parents=True, exist_ok=False)
        config_file.write_text(packed_config)

    started = time.monotonic() - elapsed
    for index, (n, nw, milestone) in enumerate(batches(args.until, len(workers)), 1):
        if index <= step:
            continue
        progress = min((games + n) / 1000000, 1.0)
        epsilon = 0.06 - 0.05 * progress
        data, total, exact, wins = collect(
            workers[:nw],
            n // nw,
            learner.actor(),
            seeds,
            spec,
            league_start=games,
            temperature=TEMPERATURE,
            epsilon=epsilon,
        )
        games += n
        step += 1
        points += total
        hits += exact
        credit += wins
        decisions += len(data)
        learner.learn(data, step, progress)
        elapsed = time.monotonic() - started
        if step == 1 or step % 20 == 0 or milestone:
            report = {
                "step": step,
                "matches": games,
                "decisions": decisions,
                "points": round(points / games, 4),
                "exact": round(hits / (games * 13), 6),
                "win_share": round(credit / games, 6),
                "seconds": round(elapsed, 2),
            }
            if milestone:
                path = out / f"{args.kind}-{games}.json"
                path.write_text(json.dumps(learner.actor(), separators=(",", ":"), allow_nan=False))
                report["sha256"] = digest(path)
            print(json.dumps(report), flush=True)
            with log.open("a") as stream:
                print(json.dumps(report), file=stream)
        if step % 100 == 0 or milestone:
            tmp = latest.with_suffix(".tmp")
            torch.save(
                {
                    "stats": (games, decisions, step, points, hits, credit, elapsed),
                    "model": learner.checkpoint(),
                    "seeds": seeds.streams[args.kind].getstate(),
                    "rng": torch.get_rng_state(),
                },
                tmp,
            )
            tmp.replace(latest)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", choices=SEEDS)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--until", type=int, choices=MILESTONES, default=1000000)
    args = parser.parse_args()
    worker = Path(__file__).with_name("rollout.mjs")
    with ExitStack() as stack:
        children = [
            stack.enter_context(
                subprocess.Popen(
                    [
                        "node",
                        "--experimental-strip-types",
                        str(worker),
                        "--scale",
                        "--" + args.kind,
                    ],
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                )
            )
            for _ in range(3)
        ]
        train(args, children)
