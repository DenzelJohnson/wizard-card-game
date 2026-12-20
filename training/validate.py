"""Measure learning on development deals disjoint from both published tournaments."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from wizard_ai.opponents import benchmarks
from wizard_ai.panel import REFERENCES
from wizard_ai.phase25 import Engine
from wizard_ai.tournament import play_block, summarize


def measure(checkpoint: Path, seeds: range):
    with Engine(ppo_checkpoint=checkpoint) as engine:
        bots = benchmarks()
        roster = {name: bots[name] for name in REFERENCES}
        roster["candidate"] = engine.factory("ppo", 0)
        report = summarize(play_block(seed, roster) for seed in seeds)
    return next(row for row in report["standings"] if row["name"] == "candidate")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    parser.add_argument("--steps", type=int, nargs="+", default=[0, 200, 1400])
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    seeds = range(710000, 710040)
    results = []
    for step in args.steps:
        row = measure(args.run / f"actor-{step}.json", seeds)
        print(step, row["win_share"], flush=True)
        results.append({"step": step, **row})
    with args.out.open("x") as f:
        json.dump({"seed": seeds.start, "blocks": len(seeds), "results": results}, f, indent=2)
        f.write("\n")
