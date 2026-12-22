"""Rank the browser policies against the original Python benchmarks, from a repo checkout."""

from __future__ import annotations

import argparse
import json
import subprocess
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from random import Random

from .opponents import Factory, benchmarks
from .rules import Suit
from .simulator import Action, Observation, Phase, Policy
from .tournament import Match, play_block, summarize


class Engine:
    def __enter__(self) -> Engine:  # noqa: PYI034 - supports Python 3.8 without typing_extensions
        return self

    def __init__(
        self, *, checkpoint: Path | None = None, model: str = "ppo", tool: Path | None = None
    ) -> None:
        tool = tool or Path(__file__).resolve().parents[1] / "tools" / "policy.mjs"
        command = ["node", "--experimental-strip-types", str(tool)]
        if checkpoint is not None:
            if model not in ("ppo", "dqn"):
                raise ValueError("unknown checkpoint model")
            command.extend([f"--{model}-checkpoint", str(checkpoint)])
        self.proc = subprocess.Popen(
            command,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True,
        )

    def __exit__(self, *args: object) -> None:
        assert self.proc.stdin and self.proc.stdout
        self.proc.stdin.close()
        self.proc.stdout.close()
        self.proc.wait()

    def factory(self, model: str, samples: int) -> Factory:
        def create(random: Random) -> Policy:
            def choose(v: Observation) -> Action:
                if len(v.legal_actions) == 1:
                    return v.legal_actions[0]
                view = {
                    "seat": v.seat,
                    "scores": v.scores,
                    "round": v.hand_number,
                    "leader": v.leader,
                    "phase": v.phase.value,
                    "hand": v.hand,
                    "up": v.upcard,
                    "trump": v.trump.value if v.trump else -1,
                    "bids": v.bids or [],
                    "won": v.tricks_won,
                    "table": v.table,
                    "history": [{"leader": t.leader, "cards": t.cards} for t in v.tricks],
                }
                if model in {
                    "opponent-adaptive",
                    "move-selector",
                    "mimic",
                    "kakashi",
                    "kakashi-2",
                    "cell-1",
                }:
                    view["results"] = [{"bids": h.bids, "won": h.tricks_won} for h in v.history]
                elif model in {
                    "cell-9",
                    "cell-8",
                    "cell-7",
                    "cell-6",
                    "cell-5",
                    "cell-4",
                    "cell-3",
                    "cell-2",
                    "darwin-2",
                    "doomsday-2",
                    "amazo",
                    "amazo-1",
                    "amazo-2",
                }:
                    view["results"] = [
                        {
                            "bids": h.bids,
                            "won": h.tricks_won,
                            "trump": h.trump.value if h.trump else -1,
                            "scores": v.history[i - 1].scores if i else (0, 0, 0, 0),
                            "plays": [{"leader": t.leader, "cards": t.cards} for t in h.tricks],
                        }
                        for i, h in enumerate(v.history)
                    ]
                request = {
                    "model": model,
                    "view": view,
                    "seed": random.getrandbits(32),
                    "samples": samples,
                }
                assert self.proc.stdin and self.proc.stdout
                print(json.dumps(request), file=self.proc.stdin, flush=True)
                value = int(self.proc.stdout.readline())
                return Suit(value) if v.phase is Phase.TRUMP else value

            return choose

        return create


def _batch(job: tuple[range, int, bool]) -> list[list[Match]]:
    seeds, samples, sweep = job
    with Engine() as engine:
        roster = benchmarks()
        if sweep:
            roster = {f"stat-{n}": engine.factory("statistical", n) for n in (4, 16, 64, 256)}
        else:
            roster.update({m: engine.factory(m, samples) for m in ("math", "flat")})
        return [play_block(seed, roster) for seed in seeds]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=400000)
    parser.add_argument("--blocks", type=int, default=2)
    parser.add_argument("--workers", type=int, default=1)
    parser.add_argument("--samples", type=int, default=64)
    parser.add_argument("--sweep", action="store_true")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    if min(args.workers, args.blocks, args.samples) < 1 or args.seed < 0:
        parser.error("positive counts and nonnegative seed required")
    if args.out and args.out.exists():
        parser.error("output must be a new file")
    chunk = (args.blocks + args.workers - 1) // args.workers
    stop = args.seed + args.blocks
    jobs = [
        (range(i, min(i + chunk, stop)), args.samples, args.sweep)
        for i in range(args.seed, stop, chunk)
    ]
    with ProcessPoolExecutor(max_workers=len(jobs)) as pool:
        report = summarize(block for batch in pool.map(_batch, jobs) for block in batch)
    report["config"] = {
        "blocks": args.blocks,
        "seed": args.seed,
        "samples": [4, 16, 64, 256] if args.sweep else args.samples,
    }
    if args.out:
        with args.out.open("x") as stream:
            json.dump(report, stream, indent=2)
            stream.write("\n")
    print(report["games"], "verified games")
    for row in report["standings"]:
        print(
            row["name"],
            "{:.3f}%, {:.2f} points, {:.2f}% exact".format(
                100 * row["win_share"], row["mean_score"], 100 * row["bid_accuracy"]
            ),
        )


if __name__ == "__main__":
    main()
