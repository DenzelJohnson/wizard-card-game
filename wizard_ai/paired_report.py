"""Recount both sides of the Katakuri challenge and verify selected games."""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from statistics import mean, stdev

from .cell_report import REPORTS, pack, sheets, stats
from .paired import (
    ANCHORS,
    FIELD,
    GAMES,
    INCUMBENT,
    LABELS,
    SHARDS,
    TARGETS,
    jobs,
    qualifies,
    records,
    samples,
)
from .phase9_report import credits
from .phase16_verify import replay


def key(job):
    return f"{job[0]}-{job[1][0]}"


def replay_games(n, trial, workers):
    tasks = jobs(row for k in range(SHARDS) for row in samples(n, trial, k))

    def check(part):
        subset = tasks[part::workers]
        return {key(job): games for job, games in zip(subset, replay(subset), strict=True)}

    with ThreadPoolExecutor(max_workers=workers) as pool:
        return {k: v for result in pool.map(check, range(workers)) for k, v in result.items()}


def interval(values):
    center = mean(values)
    radius = 1.95996398454 * stdev(values) / len(values) ** 0.5
    return {"difference": center, "ci95": [center - radius, center + radius]}


def compare(blocks):
    """Differences within the same deals. Keep all four seat rotations together."""

    def series(index, scale):
        return [
            mean((a[index] - b[index]) / scale for a, b in zip(x, y, strict=True))
            for x, y in blocks
        ]

    gaps = [a[1] - b[1] for x, y in blocks for a, b in zip(x, y, strict=True)]
    return {
        "challenger": stats([a for a, _ in blocks]),
        "katakuri": stats([b for _, b in blocks]),
        "first": interval(series(0, 12)),
        "points": interval(series(1, 1)),
        "ahead": sum(d > 0 for d in gaps),
        "level": gaps.count(0),
        "behind": sum(d < 0 for d in gaps),
    }


def results(root, n, trial, replayed):
    paired, direct, by_rival, styles, trios = (defaultdict(list) for _ in range(5))
    verified, seen = set(), set()
    for k in range(SHARDS):
        chosen = {key(job) for job in jobs(samples(n, trial, k))}
        for field, challenger, control, games, reference in records(root, n, trial, k):
            seed, names, order, _ = challenger
            if seed in seen or sorted(order) != list(range(4)):
                raise ValueError("Repeated deal or invalid seat order")
            seen.add(seed)
            for job, scores in ((challenger, games), (control, reference)):
                if key(job) in chosen:
                    if scores != list(map(tuple, replayed[key(job)])):
                        raise ValueError(f"Replay mismatch at {key(job)}")
                    verified.add(key(job))

            def player(scores, i):
                return [(credits(row)[i], row[i]) for row in scores]

            focal = player(games, 0)
            pair = focal, player(reference, 0)
            paired[field].append(pair)
            if INCUMBENT in names[1:]:
                direct[field].append((focal, player(games, names.index(INCUMBENT))))
            if field == "gauntlet":
                by_rival[field, names[3]].append(pair)
                styles[names[1].split(":")[0]].append(pair)
            else:
                trios[",".join(names[1:])].append(pair)
                for rival in names[1:]:
                    by_rival[field, rival].append(pair)
    if len(verified) != 80 or set(replayed) != verified:
        raise ValueError("Expected 320 replayed games")
    if {f: len(v) * 4 for f, v in paired.items()} != GAMES:
        raise ValueError("Incomplete tournament")
    if len(trios) != 220 or any(len(t) != 14 for t in trios.values()):
        raise ValueError("Missing Champions lineups")
    if len(styles) != 11 or any(len(t) != 240 for t in styles.values()):
        raise ValueError("Missing Gauntlet styles")
    for field, rivals, count in [("gauntlet", ANCHORS, 440), ("champions", FIELD, 770)]:
        if any(len(by_rival[field, name]) != count for name in rivals):
            raise ValueError("Uneven coverage")
    fields = {f: compare(paired[f]) for f in GAMES}
    return {
        "candidate": n,
        "trial": trial,
        "targets": TARGETS,
        "qualified": qualifies({f: r["challenger"]["units"] for f, r in fields.items()}),
        "games": sum(GAMES.values()) * 2,
        "replayed": 4 * len(verified),
        "fields": fields,
        "same_table": {f: compare(direct[f]) for f in GAMES},
        "opponents": {
            f: {r: compare(blocks) for (k, r), blocks in sorted(by_rival.items()) if k == f}
            for f in GAMES
        },
        "primary_styles": {s: compare(rows) for s, rows in sorted(styles.items())},
        "champions_trios": {s: compare(rows) for s, rows in sorted(trios.items())},
    }


def render(data):
    n, trial = data["candidate"], data["trial"]

    def diff(row, pct=True):
        mid, (lo, hi) = row["difference"], row["ci95"]
        if pct:
            return f"{100 * mid:+.2f} pp ({100 * lo:+.2f} to {100 * hi:+.2f})"
        return f"{mid:+.2f} ({lo:+.2f} to {hi:+.2f})"

    lines = [
        f"# Candidate {n} against Katakuri",
        "",
        f"[Protocol](paired-protocol.md) · [Method](../training/PAIRED.md) · [GitHub run](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/{trial}) · [Scores](paired-{n}-scores.zip) · [Replays](paired-{n}-replay.json) · [Detailed results](paired-{n}.json)",
        "",
        "**Both targets met.**"
        if data["qualified"]
        else "**Missed "
        + " and ".join(
            f"{field.title()} ({TARGETS[field]}%)"
            for field, rows in data["fields"].items()
            if 100 * rows["challenger"]["units"] < 12 * TARGETS[field] * GAMES[field]
        )
        + ".**",
        "",
        "## Matched results",
        "",
        "The same deals, seats, decision seeds and opponents were used twice. Only the focal player changed. Katakuri’s control results use the expanded field, including games against a second independent Katakuri.",
        "",
        "| Competition | Games per player | Target | Challenger | Katakuri | Difference (95% interval) |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for f, r in data["fields"].items():
        a, b = r["challenger"], r["katakuri"]
        lines.append(
            f"| {f.title()} | {a['games']:,} | {TARGETS[f]}% | {a['first']:.3%} | {b['first']:.3%} | {diff(r['first'])} |"
        )
    lines += [
        "",
        "Differences are challenger minus Katakuri. First-place shares split ties. The intervals use paired differences over four-seat rotations. A difference whose interval includes zero does not establish a lead. Intervals do not adjust for multiple comparisons.",
        "",
        "| Competition | Player | Credit units | 95% interval for share | First half | Second half | Mean score |",
        "|---|---|---:|---:|---:|---:|---:|",
    ]
    for f, r in data["fields"].items():
        for name in ("challenger", "katakuri"):
            row = r[name]
            low, high = row["ci95"]
            x, y = row["halves"]
            lines.append(
                f"| {f.title()} | {name.title()} | {row['units']:,} / {row['games'] * 12:,} | {low:.2%}–{high:.2%} | {x:.2%} | {y:.2%} | {row['mean_points']:.2f} |"
            )
    lines += [
        "",
        "## Games where both sat at the same table",
        "",
        "These are subsets of the challenger’s games. Either player can outscore the other and still lose to a third player.",
        "",
        "| Competition | Games | Challenger first | Katakuri first | Challenger ahead / tied / behind | Mean score difference (95% interval) |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for f, r in data["same_table"].items():
        a, b = r["challenger"], r["katakuri"]
        lines.append(
            f"| {f.title()} | {a['games']:,} | {a['first']:.2%} | {b['first']:.2%} | {r['ahead']:,} / {r['level']:,} / {r['behind']:,} | {diff(r['points'], False)} |"
        )
    lines += [
        "",
        "## Matched results by lineup",
        "",
        "The controls below replace only the challenger. Champions rows overlap because each table contains three rivals. The primary style identifies one of two scripted players in Gauntlet.",
    ]
    for name, group in [
        ("Gauntlet by third opponent", data["opponents"]["gauntlet"]),
        ("Champions by opponent present", data["opponents"]["champions"]),
        ("Gauntlet by primary style", data["primary_styles"]),
    ]:
        lines += [
            "",
            f"### {name}",
            "",
            "| Opponent | Games per player | Challenger | Katakuri | Difference (95% interval) |",
            "|---|---:|---:|---:|---:|",
        ]
        for rival, r in group.items():
            a, b = r["challenger"], r["katakuri"]
            lines.append(
                f"| {LABELS.get(rival, rival.title())} | {a['games']:,} | {a['first']:.2%} | {b['first']:.2%} | {diff(r['first'])} |"
            )
    lines.extend(
        [
            "",
            f"All {data['games']:,} matches passed the deal and scoring audit. The Python engine reproduced all four scores in {data['replayed']} selected matches using the same frozen decision policies. This experiment measures performance against simulated opponents.",
            "",
        ]
    )
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("candidate", type=int)
    parser.add_argument("trial", type=int)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--replay", type=Path)
    parser.add_argument("--pack", type=Path)
    args = parser.parse_args()
    n, t = args.candidate, args.trial
    base = REPORTS / f"paired-{n}"
    archive = REPORTS / f"paired-{n}-scores.zip"
    if args.replay:
        checks = replay_games(n, t, args.workers)
        args.replay.write_text(json.dumps(checks, sort_keys=True) + "\n")
        print("Independent matches", 4 * len(checks))
    elif args.pack:
        checks = json.loads((args.pack.parent / "replay.json").read_text())
        results(args.pack, n, t, checks)
        pack(args.pack, archive, n)
        (REPORTS / f"paired-{n}-replay.json").write_text(json.dumps(checks, sort_keys=True) + "\n")
    if not args.replay or args.pack:
        checks = json.loads((REPORTS / f"paired-{n}-replay.json").read_text())
        with sheets(archive) as root:
            report = results(root, n, t, checks)
        base.with_suffix(".json").write_text(json.dumps(report, indent=2, allow_nan=False) + "\n")
        base.with_suffix(".md").write_text(render(report))
        print("\n".join(render(report).splitlines()[:15]))
