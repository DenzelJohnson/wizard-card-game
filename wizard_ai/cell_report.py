"""Recount Cell's qualifying results and independently replay sampled tables."""

from __future__ import annotations

import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path
from random import Random
from statistics import mean, stdev
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from .cell import GAMES, SHARDS, qualifies, records, schedule, stem, targets
from .phase9_report import credits
from .phase16 import ROOT
from .phase16_report import sheets
from .phase16_verify import replay

REPORTS = ROOT / "reports"


def selection(candidate, shard):
    jobs = list(schedule(candidate, shard))
    rand = Random(f"cell-replay-{candidate}-{shard}")
    return [rand.choice([i for i, (field, _) in enumerate(jobs) if field == k]) for k in GAMES]


def replay_games(candidate, start=0, step=1):
    selected = []
    for k in range(start, SHARDS, step):
        jobs = list(schedule(candidate, k))
        selected.extend(jobs[i][1] for i in selection(candidate, k))
    return {str(job[0]): scores for job, scores in zip(selected, replay(selected))}


def verify(root, candidate, observed):
    verified = 0
    for k in range(SHARDS):
        games = list(records(root, candidate, k))
        for i in selection(candidate, k):
            field, (seed, _, _), expected = games[i]
            if [tuple(r) for r in observed[str(seed)]] != expected:
                raise ValueError(f"Replay mismatch in {field} seed {seed}. Use Node 24.24.0 x64.")
            verified += 4
    print(verified, "games reproduced with Python", flush=True)


def stats(blocks):
    # Each four-game seat rotation remains one sample in the interval.
    series = [sum(g[0] for g in block) / 48 for block in blocks]
    games = [g for block in blocks for g in block]
    sizes = Counter(12 // g[0] for g in games if g[0])
    first = mean(series)
    radius = 1.95996398454 * stdev(series) / len(series) ** 0.5
    mid = len(series) // 2
    return {
        "games": len(games),
        "units": sum(g[0] for g in games),
        "first": first,
        "ci95": [first - radius, first + radius],
        "mean_points": mean(g[1] for g in games),
        "wins_by_tie_size": [sizes[i] for i in range(1, 5)],
        "halves": [mean(series[:mid]), mean(series[mid:])],
    }


def results(root, candidate):
    fields = defaultdict(list)
    by_style = defaultdict(list)
    by_triple = defaultdict(list)
    for k in range(SHARDS):
        for field, (_, names, _), games in records(root, candidate, k):
            block = [(credits(g)[0], g[0]) for g in games]
            fields[field].append(block)
            if field == "gauntlet":
                by_style[names[1].split(":")[0]].append(block)
            else:
                by_triple[",".join(names[1:])].append(block)
    summary = {f: stats(rows) for f, rows in fields.items()}
    if {f: r["games"] for f, r in summary.items()} != GAMES:
        raise ValueError("Incomplete attempt")
    passed = qualifies({f: r["units"] for f, r in summary.items()}, candidate)
    return {
        "candidate": candidate,
        "qualified": passed,
        "fields": summary,
        "by_style": {s: stats(rows) for s, rows in by_style.items()},
        "by_triple": {s: stats(rows) for s, rows in by_triple.items()},
    }


def pack(root, path, candidate):
    with ZipFile(path, "w") as archive:
        for k in range(SHARDS):
            for ext in ("bin", "json"):
                name = f"{stem(candidate, k)}.{ext}"
                archive.writestr(ZipInfo(name), (root / name).read_bytes(), ZIP_DEFLATED)


def render(data):
    i = data["candidate"]
    name = "cell" if i == 1 else "ascent"
    lines = [
        f"# Project Cell · Candidate {i}",
        "",
        "**Both targets met.**" if data["qualified"] else "**Did not meet both targets.**",
        "",
        f"[Protocol]({name}-protocol.md) · [Model and training](../training/{name.upper()}.md) · [Data by lineup]({name}-{i}.json) · [All scores]({name}-{i}-scores.zip)",
        "",
        "## First-place share",
        "",
        "| Competition | Games | Target | Observed | 95% interval | First half | Second half | Mean score |",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    order = ["gauntlet", "champions"]
    for k in order:
        row = data["fields"][k]
        a, b = row["ci95"]
        x, y = row["halves"]
        lines.append(
            f"| {k.title()} | {row['games']:,} | {targets(i)[k]}% | **{row['first']:.3%}** | {a:.2%} to {b:.2%} | {x:.2%} | {y:.2%} | {row['mean_points']:.2f} |"
        )
    lines += [
        "",
        "Qualification uses both full, unrounded shares. The two halves are disjoint subsets of the same run. The approximate 95% intervals keep all four seat rotations together. They measure sampling uncertainty for this candidate and opponent pool. If several candidates are tried, the first to pass may have benefited from sampling luck.",
        "",
        "## How ties count",
        "",
        "Each game awards 12 units of first-place credit. A sole winner earns 12 units. Two, three or four tied winners receive 6, 4 or 3 units each.",
        "",
        "| Competition | Sole wins | Two-way firsts | Three-way firsts | Four-way firsts | Credit units | Available |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for k in order:
        row = data["fields"][k]
        counts = " | ".join(f"{v:,}" for v in row["wins_by_tie_size"])
        lines.append(f"| {k.title()} | {counts} | {row['units']:,} | {row['games'] * 12:,} |")
    lines += [
        "",
        "## Gauntlet by target style",
        "",
        "Each group includes a second scripted opponent and a league-trained neural player. Cell sees only its cards and public information, and starts every game with the same estimate for each opponent.",
        "",
        "| Target style | Games | First-place share | Mean score |",
        "|---|---:|---:|---:|",
    ]
    for s, row in data["by_style"].items():
        lines.append(
            f"| {s.title()} | {row['games']:,} | {row['first']:.2%} | {row['mean_points']:.2f} |"
        )
    lines += [
        "",
        "## Champions by lineup",
        "",
        "Each combination of three [Phase 16 finalists](phase16.md#champions) faced the same candidate in 160 games. These small slices are descriptive. The full Champions result gives each combination equal weight.",
        "",
        "| Opponents | Games | First-place share | Mean score |",
        "|---|---:|---:|---:|",
    ]
    from .phase16 import NAMES

    for key, row in data["by_triple"].items():
        names = " · ".join(NAMES[s] for s in key.split(","))
        lines.append(
            f"| {names} | {row['games']:,} | {row['first']:.2%} | {row['mean_points']:.2f} |"
        )
    return "\n".join(lines) + "\n"


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("candidate", type=int)
    p.add_argument("--pack", type=Path)
    p.add_argument("--replay", action="store_true")
    args = p.parse_args()
    n = args.candidate
    name = "cell" if n == 1 else "ascent"
    archive = REPORTS / f"{name}-{n}-scores.zip"
    if args.pack:
        results(args.pack, n)
        pack(args.pack, archive, n)
    with sheets(archive) as root:
        data = results(root, n)
        if args.replay:
            verify(root, n, replay_games(n))
    (REPORTS / f"{name}-{n}.json").write_text(json.dumps(data, indent=2, allow_nan=False) + "\n")
    (REPORTS / f"{name}-{n}.md").write_text(render(data))
    print("\n".join(render(data).splitlines()[:23]))


if __name__ == "__main__":
    main()
