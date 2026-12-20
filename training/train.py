"""CPU PPO trainer. Run from the repository root with the optional training dependencies."""

import argparse
import json
import math
import random
import subprocess
import time
from contextlib import ExitStack
from pathlib import Path

import numpy as np
import torch
from torch import nn


class Policy(nn.Module):
    """One actor-critic per phase. Only the actor goes to the browser."""

    def __init__(self, spec):
        super().__init__()
        self.context = c = spec["context"]
        self.action = a = spec["action"]
        self.options = spec["options"]
        h = spec["hidden"]
        self.encoder = nn.Linear(c + a, h)
        self.readout = nn.Linear(h, 1, bias=False)
        self.value = nn.Sequential(nn.Linear(c, 64), nn.Tanh(), nn.Linear(64, 1))
        nn.init.orthogonal_(self.encoder.weight, gain=math.sqrt(2))
        nn.init.orthogonal_(self.readout.weight, gain=0.1)

    def actor(self):
        return torch.cat(
            [
                p.detach().flatten()
                for p in (self.encoder.weight, self.encoder.bias, self.readout.weight)
            ]
        ).tolist()

    def forward(self, rows):
        context = rows[:, 6 : 6 + self.context]
        actions = rows[:, 6 + self.context :].reshape(-1, self.options, self.action)
        w = self.encoder.weight
        shared = nn.functional.linear(context, w[:, : self.context], self.encoder.bias)
        distinct = nn.functional.linear(actions, w[:, self.context :])
        logits = self.readout(torch.relu(shared[:, None] + distinct)).squeeze(-1)
        # The legal list has variable length. Padding must have zero probability.
        invalid = torch.arange(self.options) >= rows[:, 1:2]
        log_probs = logits.masked_fill(invalid, -1e9).log_softmax(dim=-1)
        selected = log_probs.gather(1, rows[:, 2:3].long()).flatten()
        entropy = -(log_probs.exp() * log_probs).sum(-1)
        return selected, entropy, self.value(context).flatten()


def update(policy, optimizer, data, args, progress):
    # Monte Carlo returns, with a dense hand-score signal for early credit
    # assignment. Anneal in final match credit as the agents learn the rules.
    if len(data) == 0:
        return
    mix = args.win_weight * min(1.0, progress * 2)
    target = (1 - mix) * data[:, 4] / 30 + mix * (data[:, 5] - 0.25) * 2
    with torch.no_grad():
        before, _, baseline = policy(data)
        # Guard against drift in network export, masks and rollout likelihoods.
        torch.testing.assert_close(before, data[:, 3], rtol=1e-4, atol=2e-4)
        advantages = target - baseline
        advantages = (advantages - advantages.mean()) / advantages.std(unbiased=False).clamp_min(
            0.05
        )

    optimizer.param_groups[0]["lr"] = args.lr * (1 - 0.85 * progress)
    for _ in range(args.epochs):
        for indices in torch.randperm(len(data)).split(args.minibatch):
            batch = data.index_select(0, indices)
            logp, entropy, value = policy(batch)
            ratio = (logp - batch[:, 3]).exp()
            adv = advantages[indices]
            surrogate = torch.minimum(ratio * adv, ratio.clamp(0.8, 1.2) * adv)
            loss = -surrogate.mean() + 0.5 * (value - target[indices]).square().mean()
            loss -= (0.018 - 0.015 * progress) * entropy.mean()
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            nn.utils.clip_grad_norm_(policy.parameters(), 0.5, error_if_nonfinite=True)
            optimizer.step()


def collect(workers, games, actor, seeds, spec, **options):
    payload = json.dumps(actor, separators=(",", ":")).encode()
    for worker in workers:
        header = json.dumps({"games": games, "seed": seeds.getrandbits(32), **options})[:-1].encode()
        worker.stdin.write(header + b',"actor":' + payload + b"}\n")
        worker.stdin.flush()
    chunks = []
    total = hits = 0
    for worker in workers:
        stats = json.loads(worker.stdout.readline())
        count = stats["rows"] * spec["stride"]
        chunk = worker.stdout.read(4 * count)
        if len(chunk) != count * 4:
            raise RuntimeError("truncated rollout")
        chunks.append(np.frombuffer(chunk, dtype="<f4").reshape(-1, spec["stride"]))
        total += stats["total"]
        hits += stats["hits"]
    return torch.from_numpy(np.concatenate(chunks)), total, hits


def train(args, workers):
    start = time.monotonic()
    torch.set_num_threads(args.threads)
    torch.manual_seed(args.seed)
    seeds = random.Random(args.seed)
    specs = [json.loads(w.stdout.readline()) for w in workers]
    spec = specs[0]
    assert all(s == spec for s in specs)
    nets = {p: Policy(spec) for p in spec["phases"]}
    optimizers = {p: torch.optim.Adam(model.parameters(), lr=args.lr) for p, model in nets.items()}
    config = {
        **vars(args),
        "torch": str(torch.__version__),
        "numpy": np.__version__,
        "network": spec,
    }
    (args.out / "config.json").write_text(json.dumps(config, indent=2, default=str) + "\n")
    games = decisions = 0
    total = hits = hands = 0

    def actors():
        return {p: net.actor() for p, net in nets.items()}

    def save(step):
        out = args.out / f"actor-{step}.json"
        out.write_text(json.dumps(actors(), separators=(",", ":"), allow_nan=False) + "\n")
        torch.save(
            {
                "step": step,
                "networks": {k: v.state_dict() for k, v in nets.items()},
                "optimizers": {k: v.state_dict() for k, v in optimizers.items()},
                "torch_rng": torch.get_rng_state(),
                "seed_rng": seeds.getstate(),
            },
            args.out / "latest.pt",
        )

    save(0)
    for step in range(1, args.updates + 1):
        data, points, exact = collect(workers, args.games // args.workers, actors(), seeds, spec)
        games += args.games
        decisions += len(data)
        total += points
        hits += exact
        hands += args.games * 4 * 13
        for i, phase in enumerate(spec["phases"]):
            batch = data[data[:, 0] == i]
            update(nets[phase], optimizers[phase], batch, args, step / args.updates)
        if step % args.save_every == 0 or step == args.updates:
            save(step)
        if step == 1 or step % 10 == 0 or step == args.updates:
            row = {
                "step": step,
                "matches": games,
                "decisions": decisions,
                "points": round(total * 13 / hands, 3),
                "exact": round(hits / hands, 5),
                "seconds": round(time.monotonic() - start, 2),
            }
            print(row, flush=True)
            with (args.out / "progress.jsonl").open("a") as f:
                print(json.dumps(row), file=f)
            total = hits = hands = 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--seed", type=int, default=730001)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--threads", type=int, default=2)
    parser.add_argument("--updates", type=int, default=1400)
    parser.add_argument("--games", type=int, default=64)
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--minibatch", type=int, default=1024)
    parser.add_argument("--lr", type=float, default=0.004)
    parser.add_argument("--win-weight", type=float, default=0.35)
    parser.add_argument("--save-every", type=int, default=100)
    args = parser.parse_args()
    if (
        min(
            args.games,
            args.threads,
            args.workers,
            args.epochs,
            args.updates,
            args.save_every,
            args.minibatch,
            args.lr,
        )
        <= 0
        or args.games % args.workers
        or not 0 <= args.win_weight <= 1
    ):
        parser.error("use positive counts, even worker batches and win weight in [0,1]")
    args.out.mkdir(parents=True, exist_ok=False)
    with ExitStack() as stack:
        children = [
            stack.enter_context(
                subprocess.Popen(
                    [
                        "node",
                        "--experimental-strip-types",
                        str(Path(__file__).with_name("rollout.mjs")),
                    ],
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                )
            )
            for _ in range(args.workers)
        ]
        train(args, children)
