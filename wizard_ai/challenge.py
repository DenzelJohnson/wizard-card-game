"""Paired replacement tests and direct games against the frozen incumbent."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from statistics import mean

from .elite import CHAMPION, PAIRS, PARTITIONS, RIVALS, ROOT, lineup, parallel
from .opponents import benchmarks
from .panel import CANDIDATES, REFERENCES
from .phase25 import Engine
from .tournament import _interval, play_block, summarize

PANELS = ("fixed", "elite", "mixed", "direct")
SEEDS = {
    "decisions": (9400000, 9500000, 9600000, 9700000),
    "adaptive": (8500000, 8600000, 8700000, 8800000),
    "screen": (430000, 4400000, 4500000, 4600000),
    "confirm": (4700000, 4800000, 4900000, 4950000),
}


def rivals(panel, i):
    if panel == "fixed":
        return REFERENCES
    if panel == "elite":
        return PARTITIONS[i % len(PARTITIONS)]
    if panel == "mixed":
        return (
            ("classic-medium", "basic")[i % 2],
            REFERENCES[i % 3],
            RIVALS[i % len(RIVALS)],
        )
    if panel == "direct":
        return (CHAMPION, *PAIRS[i % len(PAIRS)])
    raise ValueError(panel)


def _challenge(job):
    start, indices, model, stage, panels, samples = job
    with Engine(tool=ROOT / "research" / "policy.mjs") as engine:
        fixed = benchmarks()
        candidate = engine.factory(model, CANDIDATES.get(model, samples))
        rows = []
        for i in indices:
            row = {}
            for panel in panels:
                others = rivals(panel, i)
                roster = (
                    {name: fixed[name] for name in others}
                    if panel == "fixed"
                    else lineup(engine, others)
                )
                seed = SEEDS[stage][PANELS.index(panel)] + start + i
                row[panel] = play_block(seed, {**roster, "candidate": candidate})
            rows.append(row)
        return rows


def share(block, player):
    def credit(game):
        best = max(game.scores)
        return float(game.scores[game.players.index(player)] == best) / game.scores.count(best)

    return mean(map(credit, block))


def paired(shares, reference):
    if len(shares) != len(reference):
        raise ValueError("unpaired seeds")
    gaps = [a - b for a, b in zip(shares, reference)]
    return {"gap": mean(gaps), "ci95": _interval(gaps, -1)}


def challenge(model, stage, blocks, workers, samples, baseline):
    panels = PANELS if model != CHAMPION else PANELS[:-1]
    config = {"stage": stage, "blocks": blocks, "seeds": SEEDS[stage], "incumbent": CHAMPION}
    if model != CHAMPION and (
        baseline["model"] != CHAMPION
        or baseline["config"]["blocks"] != blocks
        or baseline["config"]["stage"] != stage
        or tuple(baseline["config"]["seeds"]) != SEEDS[stage]
    ):
        raise ValueError("need matching incumbent report")
    rows = parallel(_challenge, 0, blocks, workers, model, stage, panels, samples)
    result = {
        "model": model,
        "samples": CANDIDATES.get(model, samples),
        "config": config,
        "panels": {},
    }
    for panel in panels:
        games = [row[panel] for row in rows]
        shares = [share(b, "candidate") for b in games]
        stats = next(r for r in summarize(games)["standings"] if r["name"] == "candidate")
        del stats["name"]
        stats["blocks"] = shares
        if panel == "direct":
            reference = [share(b, CHAMPION) for b in games]
            stats["incumbent_blocks"] = reference
            stats["incumbent_share"] = mean(reference)
            stats.update(paired(shares, reference))
            diffs = [
                g.scores[g.players.index("candidate")] - g.scores[g.players.index(CHAMPION)]
                for b in games
                for g in b
            ]
            stats["ahead_tie_behind"] = [
                sum(d > 0 for d in diffs),
                diffs.count(0),
                sum(d < 0 for d in diffs),
            ]
        elif baseline:
            stats.update(paired(shares, baseline["panels"][panel]["blocks"]))
        result["panels"][panel] = stats
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("models", nargs="+")
    parser.add_argument("--stage", choices=SEEDS, default="screen")
    parser.add_argument("--blocks", type=int, default=35)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--samples", type=int, default=64)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if args.samples < 1 or not 2 <= args.blocks <= 10000:
        parser.error("need 2 to 10000 blocks and positive samples")
    args.out.mkdir(parents=True, exist_ok=True)
    for model in args.models:
        dest = args.out / (model + ".json")
        if dest.exists():
            parser.error(f"{dest} already exists")
        baseline = (
            None if model == CHAMPION else json.loads((args.out / (CHAMPION + ".json")).read_text())
        )
        result = challenge(model, args.stage, args.blocks, args.workers, args.samples, baseline)
        with dest.open("x") as f:
            json.dump(result, f, indent=2)
            f.write("\n")
        print(model, {k: round(v["win_share"], 4) for k, v in result["panels"].items()}, flush=True)


if __name__ == "__main__":
    main()
