"""Balanced follow-up trial against the expanded fields. Old schedules stay frozen."""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from itertools import combinations
from pathlib import Path
from random import Random

from .cell import SHARDS, receipt, stem
from .cell_report import REPORTS, pack, sheets, stats
from .phase9_report import credits
from .phase16 import NAMES, STYLES, encode, simulate
from .phase16_verify import replay
from .phase17 import CHAMPIONS

PROMOTED = {"cell-1": "Meruem", "cell-2": "Komugi", "cell-3": "Isagi"}
FIELD = (*CHAMPIONS, *PROMOTED)
ANCHORS = ("league-ppo", "league-dqn", *PROMOTED)
GAMES = {"gauntlet": 8800, "champions": 9240}
TARGETS = {"gauntlet": 70, "champions": 40}
LABELS = {**NAMES, **PROMOTED, "league-ppo": "League PPO", "league-dqn": "League DQN"}


def schedule(n, trial, k):
    if n < 4 or not 0 <= k < SHARDS or trial < 1:
        raise ValueError("Bad trial")
    # The run ID is assigned after the commit containing the frozen player.
    # Use separate streams for lineup allocation, deal IDs and policy noise.
    tag = f"summit/{n}/{trial}"
    tables = []
    for _ in range(14):
        triples = list(combinations(FIELD, 3))
        Random(f"{tag}/trios/{_}").shuffle(triples)
        tables.extend(("champions", r) for r in triples)
    # Both halves have full coverage, including every ordered pair of styles.
    half = []
    for a in STYLES:
        for b in STYLES:
            if b == a:
                continue
            for level in ("0.55", "1"):
                for anchor in ANCHORS:
                    half.append(("gauntlet", (f"{a}:{level}", f"{b}:0.8", anchor)))
    half_id, part = divmod(k, 10)
    Random(f"{tag}/styles/{half_id}").shuffle(half)
    rows = tables[half_id * 1155 + part : (half_id + 1) * 1155 : 10] + half[part::10]
    Random(f"{tag}/order/{k}").shuffle(rows)
    first = 50_000_000 + (n - 4) * 100_000 + k * 5000
    decks = Random(f"{tag}/deals/{k}").sample(range(first, first + 5000), len(rows))
    chairs = Random(f"{tag}/chairs/{k}")
    noise = Random(f"{tag}/decisions/{k}")
    for (field, trio), seed in zip(rows, decks, strict=True):
        yield field, (seed, [f"cell-{n}", *trio], chairs.sample(range(4), 4), noise.getrandbits(32))


def run(root, n, trial, k, workers):
    jobs = [job for _, job in schedule(n, trial, k)]
    data = simulate(jobs, workers)
    meta = {**receipt(n, k, jobs, data), "trial": trial}
    root.mkdir(parents=True, exist_ok=True)
    path = root / stem(n, k)
    with path.with_suffix(".bin").open("xb") as f:
        f.write(data)
    path.with_suffix(".json").write_bytes(encode(meta))
    print(meta, flush=True)


def records(root, n, trial, k):
    rows = list(schedule(n, trial, k))
    path = root / stem(n, k)
    data = path.with_suffix(".bin").read_bytes()
    meta = json.loads(path.with_suffix(".json").read_text())
    if meta != {**receipt(n, k, [job for _, job in rows], data), "trial": trial}:
        raise ValueError("Bad schedule or score digest")
    values = memoryview(data).cast("b")
    for i, (field, job) in enumerate(rows):
        yield (
            field,
            job,
            [tuple(x * 10 for x in values[j : j + 4]) for j in range(i * 16, i * 16 + 16, 4)],
        )


def selected(n, trial, k):
    rows = list(schedule(n, trial, k))
    picker = Random(f"summit/replay/{n}/{trial}/{k}")
    return [picker.choice([job for field, job in rows if field == f]) for f in GAMES]


def replay_games(n, trial, start=0, step=1):
    jobs = [job for k in range(start, SHARDS, step) for job in selected(n, trial, k)]
    return {str(job[0]): scores for job, scores in zip(jobs, replay(jobs), strict=True)}


def qualifies(units):
    return all(units[f] * 100 >= TARGETS[f] * GAMES[f] * 12 for f in GAMES)


def results(root, n, trial, replayed):
    totals = defaultdict(list)
    by_anchor = defaultdict(list)
    by_trio = defaultdict(list)
    by_style = defaultdict(list)
    vs = defaultdict(list)
    seen = set()
    checked = 0
    for k in range(SHARDS):
        sample = {job[0] for job in selected(n, trial, k)}
        for f, (seed, names, order, _), games in records(root, n, trial, k):
            if seed in seen or sorted(order) != list(range(4)):
                raise ValueError("Invalid table")
            seen.add(seed)
            if seed in sample:
                if games != list(map(tuple, replayed[str(seed)])):
                    raise ValueError(f"Replay mismatch at {seed}")
                checked += 4
            block = [(credits(row)[0], row[0]) for row in games]
            totals[f].append(block)
            if f == "gauntlet":
                by_style[names[1].split(":")[0]].append(block)
                by_anchor[names[-1]].append(block)
            else:
                by_trio[",".join(names[1:])].append(block)
                for rival in names[1:]:
                    vs[rival].append(block)
    if checked != 160 or {f: 4 * len(v) for f, v in totals.items()} != GAMES:
        raise ValueError("Incomplete trial")
    if set(vs) != set(FIELD) or set(by_anchor) != set(ANCHORS):
        raise ValueError("Missing opponent")
    for sections, num, count in [
        (by_trio, 165, 14),
        (by_anchor, 5, 440),
        (by_style, 11, 200),
        (vs, 11, 630),
    ]:
        if len(sections) != num or any(len(v) != count for v in sections.values()):
            raise ValueError("Uneven field")

    def summarize(mapping):
        return {key: stats(rows) for key, rows in sorted(mapping.items())}

    fields = summarize(totals)
    return {
        "candidate": n,
        "trial": trial,
        "qualified": qualifies({k: r["units"] for k, r in fields.items()}),
        "replayed": checked,
        "fields": fields,
        "gauntlet_anchors": summarize(by_anchor),
        "styles": summarize(by_style),
        "champions_opponents": summarize(vs),
        "trios": summarize(by_trio),
    }


def render(data):
    n = data["candidate"]
    lines = [
        f"# Higher targets · Candidate {n}",
        "",
        "**Both targets met.**" if data["qualified"] else "**Did not meet both targets.**",
        "",
        f"[Protocol](summit-protocol.md) · [GitHub run](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/{data['trial']}) · [Scores](summit-{n}-scores.zip) · [Replays](summit-{n}-replay.json) · [Full breakdown](summit-{n}.json)",
        "",
        "| Field | Games | Target | First-place share | 95% interval | First half | Second half | Mean points | Credit units |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for field, goal in TARGETS.items():
        row = data["fields"][field]
        low, hi = row["ci95"]
        x, y = row["halves"]
        lines.append(
            f"| {field.title()} | {row['games']:,} | {goal}% | **{row['first']:.3%}** | {low:.2%}–{hi:.2%} | {x:.2%} | {y:.2%} | {row['mean_points']:.2f} | {row['units']:,} / {12 * row['games']:,} |"
        )
    lines += [
        "",
        "Each game awards 12 units shared equally by the winners. The independently selected 160 replay games matched the tournament scores. Approximate intervals use complete four-seat blocks. Selection across attempts can favor a lucky result.",
        "",
    ]
    for label, key in [
        ("Gauntlet by third opponent", "gauntlet_anchors"),
        ("Champions by opponent present", "champions_opponents"),
        ("Gauntlet by primary style", "styles"),
    ]:
        lines += [
            f"## {label}",
            "",
            "Each percentage is the candidate’s four-player first-place share at tables including that opponent. Champions rows overlap.",
            "",
            "| Opponent | Games | First-place share | Mean points |",
            "|---|---:|---:|---:|",
        ]
        for player, row in data[key].items():
            lines.append(
                f"| {LABELS.get(player, player.title())} | {row['games']:,} | {row['first']:.2%} | {row['mean_points']:.2f} |"
            )
        lines.append("")
    return "\n".join(lines)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("candidate", type=int)
    p.add_argument("trial", type=int)
    p.add_argument("--root", type=Path)
    p.add_argument("--shard", type=int)
    p.add_argument("--workers", type=int, default=4)
    p.add_argument("--pack", action="store_true")
    p.add_argument("--replay", action="store_true")
    args = p.parse_args()
    n, t = args.candidate, args.trial
    if args.shard is not None:
        run(args.root, n, t, args.shard, args.workers)
        return
    base = f"summit-{n}"
    arc = REPORTS / f"{base}-scores.zip"
    sample = REPORTS / f"{base}-replay.json"
    if args.replay:
        checks = replay_games(n, t)
    elif args.pack:
        checks = {}
        for i in range(args.workers):
            checks.update(json.loads((args.root.parent / f"replayed-{i}.json").read_text()))
    else:
        checks = json.loads(sample.read_text())
    if args.pack:
        results(args.root, n, t, checks)
        pack(args.root, arc, n)
        sample.write_bytes(encode(checks) + b"\n")
    with sheets(arc) as root:
        report = results(root, n, t, checks)
    (REPORTS / f"{base}.json").write_text(json.dumps(report, indent=2, allow_nan=False) + "\n")
    (REPORTS / f"{base}.md").write_text(render(report))
    print("\n".join(render(report).splitlines()[:12]))


if __name__ == "__main__":
    main()
