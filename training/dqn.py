"""Three-step Double DQN. Run with python -m training.dqn."""

import argparse
import copy
import json
import random
import subprocess
import time
from contextlib import ExitStack
from pathlib import Path

import numpy as np
import torch
from torch import nn

from .train import collect, initialize


class QNetwork(nn.Sequential):
    def __init__(self, spec):
        super().__init__(
            nn.Linear(spec["context"] + spec["action"], spec["hidden"]),
            nn.ReLU(),
            nn.Linear(spec["hidden"], spec["second"]),
            nn.ReLU(),
            nn.Linear(spec["second"], 1),
        )

    def export(self):
        return torch.cat([p.detach().flatten() for p in self.parameters()]).tolist()


def selected_inputs(rows, spec):
    """Build one (state, action) vector per executed choice."""
    c, a = spec["context"], spec["action"]
    index = rows[:, 2:3].long() * a + torch.arange(a)
    return torch.cat((rows[:, 7 : 7 + c], rows[:, 7 + c :].gather(1, index)), dim=1)


def transitions(rows, spec):
    # Relative links stay local when independent workers' batches are joined.
    # After three choices, any bootstrap is necessarily in the play phase.
    offset = rows[:, 6].long()
    active = offset > 0
    future = rows[torch.arange(len(rows)) + offset]
    if not (future[active, 0] == spec["phases"].index("play")).all():
        raise ValueError("invalid three-step link")
    counts = future[:, 1] * active
    return torch.cat(
        [selected_inputs(rows, spec), rows[:, 4:6], counts[:, None], future[:, 7:]], dim=1
    )


class Replay:
    """Uniform bounded experience replay. Rows own their future observations."""

    def __init__(self, capacity, columns):
        self.data = torch.empty((capacity, columns))
        self.size = self.cursor = 0

    def extend(self, rows):
        n = len(rows)
        if n > len(self.data):
            raise ValueError("batch larger than replay capacity")
        split = min(n, len(self.data) - self.cursor)
        self.data[self.cursor : self.cursor + split].copy_(rows[:split])
        self.data[: n - split].copy_(rows[split:])
        self.cursor = (self.cursor + n) % len(self.data)
        self.size = min(len(self.data), self.size + n)

    def sample(self, n):
        return self.data.index_select(0, torch.randint(self.size, (n,)))


@torch.no_grad()
def targets(batch, online, frozen, spec, mix):
    """Use the online argmax and the lagged network's valuation of that move."""
    c, a = spec["context"], spec["action"]
    d = c + a
    # There is no intermediate reward. A hand ends after its final free choice,
    # including any forced plays. The payoff is used only for terminal targets.
    result = (1 - mix) * batch[:, d] / 30 + mix * (batch[:, d + 1] - 0.25) * 2
    bootstrap = batch[:, d + 2] > 0
    if bootstrap.any():
        following = batch[bootstrap, d + 2 :]
        counts = following[:, 0].long()
        legal = torch.arange(spec["options"]) < counts[:, None]
        state = following[:, 1 : 1 + c]
        moves = following[:, 1 + c :].reshape(-1, spec["options"], a)
        x = torch.cat([state[:, None].expand(-1, spec["options"], -1), moves], dim=-1)
        qs = online(x).squeeze(-1).masked_fill(~legal, -torch.inf)
        best = x[torch.arange(len(x)), qs.argmax(1)]
        result[bootstrap] = frozen(best).flatten()
    return result


def train(args, workers):
    torch.set_num_threads(args.threads)
    torch.manual_seed(args.seed)
    seeds = random.Random(args.seed)
    start = time.monotonic()
    specs = [json.loads(w.stdout.readline()) for w in workers]
    spec = specs[0]
    assert all(s == spec for s in specs) and spec["steps"] == 3
    d = spec["context"] + spec["action"]
    nets = {phase: QNetwork(spec) for phase in spec["phases"]}
    if args.league:
        initialize(nets, "dqn-network.json")
    frozen = copy.deepcopy(nets["play"]).requires_grad_(False)
    optim = {p: torch.optim.Adam(net.parameters(), lr=args.lr) for p, net in nets.items()}
    capacity = {"trump": 8192, "bid": 65536, "play": 196608}
    columns = d + 3 + spec["stride"] - 7
    replay = {p: Replay(n, columns) for p, n in capacity.items()}
    batches = {"trump": (1, 256), "bid": (5, 1024), "play": (12, 1024)}
    if args.league:
        # One learner produces a quarter of the transitions per game.
        batches = {"trump": (1, 128), "bid": (2, 512), "play": (4, 512)}
    config = {
        **vars(args),
        "torch": str(torch.__version__),
        "numpy": np.__version__,
        "network": spec,
        "capacity": capacity,
        "batches": batches,
    }
    (args.out / "config.json").write_text(json.dumps(config, indent=2, default=str) + "\n")

    def weights():
        return {p: net.export() for p, net in nets.items()}

    def save(step):
        (args.out / f"dqn-{step}.json").write_text(
            json.dumps(weights(), separators=(",", ":"), allow_nan=False) + "\n"
        )

    save(0)
    decisions = total = hits = games = credit = 0
    for step in range(1, args.updates + 1):
        progress = step / args.updates
        epsilon = max(0.03, 0.55 - 0.65 * progress)
        mix = args.win_weight * min(1.0, progress * 2)
        if args.league:
            epsilon = 0.08 - 0.07 * progress
            mix = args.win_weight
        data, points, exact, wins = collect(
            workers,
            args.games // args.workers,
            weights(),
            seeds,
            spec,
            epsilon=epsilon,
            league_start=(step - 1) * args.games if args.league else None,
        )
        credit += wins
        total += points
        hits += exact
        decisions += len(data)
        games += args.games
        experience = transitions(data, spec)
        # Both the worker and the browser use the same TypeScript Q evaluator.
        for i, phase in enumerate(spec["phases"]):
            mask = data[:, 0] == i
            examples = experience[mask]
            with torch.no_grad():
                estimates = nets[phase](examples[:, :d]).flatten()
                torch.testing.assert_close(estimates, data[mask, 3], rtol=1e-4, atol=2e-4)
            replay[phase].extend(examples)

        for phase, net in nets.items():
            count, size = batches[phase]
            if not replay[phase].size or (args.league and replay[phase].size < size):
                continue
            optimizer = optim[phase]
            optimizer.param_groups[0]["lr"] = args.lr * (1 - 0.9 * progress)
            for _ in range(count):
                batch = replay[phase].sample(size)
                target = targets(batch, nets["play"], frozen, spec, mix)
                loss = nn.functional.huber_loss(net(batch[:, :d]).flatten(), target, delta=1.5)
                optimizer.zero_grad(set_to_none=True)
                loss.backward()
                nn.utils.clip_grad_norm_(net.parameters(), 1, error_if_nonfinite=True)
                optimizer.step()
        if step % args.sync == 0:
            frozen.load_state_dict(nets["play"].state_dict())
        if step % args.save_every == 0 or step == args.updates:
            save(step)
        if step == 1 or step % 10 == 0 or step == args.updates:
            players = games if args.league else games * 4
            row = {
                "step": step,
                "matches": step * args.games,
                "decisions": decisions,
                "epsilon": round(epsilon, 5),
                "points": round(total / players, 3),
                "exact": round(hits / (players * 13), 5),
                "seconds": round(time.monotonic() - start, 2),
            }
            if args.league:
                row["win_share"] = round(credit / games, 5)
            print(row, flush=True)
            with (args.out / "progress.jsonl").open("a") as f:
                print(json.dumps(row), file=f)
            games = total = hits = credit = 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--seed", type=int, default=830001)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--threads", type=int, default=2)
    parser.add_argument("--updates", type=int, default=1400)
    parser.add_argument("--games", type=int, default=64)
    parser.add_argument("--sync", type=int, default=10)
    parser.add_argument("--lr", type=float, default=0.003)
    parser.add_argument("--win-weight", type=float, default=0.35)
    parser.add_argument("--save-every", type=int, default=100)
    parser.add_argument(
        "--league",
        action="store_true",
        help="fine-tune the released player against three frozen search bots",
    )
    args = parser.parse_args()
    if args.league and args.games % 16:
        parser.error("league batches must be a multiple of 16 games")
    if (
        min(
            args.games,
            args.threads,
            args.workers,
            args.updates,
            args.sync,
            args.save_every,
            args.lr,
        )
        <= 0
        or args.games % args.workers
        or not 0 <= args.win_weight <= 1
    ):
        parser.error("use positive counts, equal worker batches and win weight in [0,1]")
    args.out.mkdir(parents=True, exist_ok=False)
    with ExitStack() as stack:
        children = [
            stack.enter_context(
                subprocess.Popen(
                    [
                        "node",
                        "--experimental-strip-types",
                        str(Path(__file__).with_name("rollout.mjs")),
                        "--dqn",
                    ],
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                )
            )
            for _ in range(args.workers)
        ]
        train(args, children)
