"""Recount Phase 17 matched comparisons and direct matches from stored scores."""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from math import fsum, sqrt
from pathlib import Path
from random import Random
from statistics import NormalDist, mean, variance
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from .phase9_report import credits
from .phase16_report import gap_text, interval, sheets
from .phase16_verify import replay
from .phase17 import (
    DIRECT,
    FIELDS,
    NAMES,
    NEW,
    ORIGINAL,
    PARENTS,
    PLAYERS,
    ROOT,
    SHARDS,
    STYLES,
    read,
    schedule,
    tasks,
)

PAIRS = [
    (NEW[0], NEW[1]),
    (NEW[0], PARENTS[0]),
    (NEW[0], PARENTS[1]),
    (NEW[1], PARENTS[0]),
    (NEW[1], PARENTS[2]),
]
REPORTS = ROOT / "reports"


def average_estimate(strata, z=1.95996398454):
    # One value per independent deal, after averaging four seating rotations.
    value = mean(mean(x) for x in strata)
    se = sqrt(fsum(variance(x) / len(x) for x in strata)) / len(strata)
    return value, interval(value, se, z)


def summarize(blocks):
    # Each block maps a player to (credit, score) for four games on one deal.
    players = list(blocks[0][0])
    rows = []
    for p in players:
        shares = [[d[p][0] / 48 for d in field] for field in blocks]
        first, ci = average_estimate(shares)
        points = mean(mean(d[p][1] / 4 for d in field) for field in blocks)
        rows.append({"id": p, "label": NAMES[p], "first": first, "ci95": ci, "mean": points})
    rows.sort(key=lambda row: (-row["first"], -row["mean"], row["id"]))
    pairs = []
    for a, b in PAIRS:
        if a not in players or b not in players:
            continue
        diffs = [[(d[a][0] - d[b][0]) / 48 for d in field] for field in blocks]
        value, ci = average_estimate(diffs)
        gap = {"a": a, "b": b, "gap": value, "ci95": ci}
        if len(blocks) > 1:
            gap["simultaneous"] = average_estimate(
                diffs, NormalDist().inv_cdf(1 - 0.025 / len(PAIRS))
            )[1]
        pairs.append(gap)
    return {"games_per_player": sum(len(v) * 4 for v in blocks), "standings": rows, "pairs": pairs}


def results(root):
    panels = defaultdict(list)
    outcomes = defaultdict(lambda: [0, 0, 0])
    versus = defaultdict(lambda: [0, 0, 0, 0])
    styles = defaultdict(lambda: [0, 0, 0, 0])

    def record(target, a, b, credit):
        target[0] += 1
        target[1] += a > b
        target[2] += a == b
        target[3] += credit

    for k in range(SHARDS):
        stream = iter(read(root, k))
        for field, group in schedule(k):
            block = {}
            for _, names, _ in group:
                games = next(stream)
                units = [credits(game) for game in games]
                entrants = (
                    names[:1] if field in FIELDS else (names[:2] if field == DIRECT[0] else names)
                )
                for i, p in enumerate(entrants):
                    block[p] = (sum(c[i] for c in units), sum(g[i] for g in games))
                for g, c in zip(games, units):
                    if field == "gauntlet":
                        record(styles[names[0], names[1].split(":")[0]], g[0], g[1], c[0])
                    if field == "mixed" and names[0] in NEW:
                        for j in (1, 2, 3):
                            record(versus[names[0], names[j]], g[0], g[j], c[0])
                    if field in DIRECT:
                        outcomes[field][0 if g[0] > g[1] else (1 if g[0] == g[1] else 2)] += 1
            panels[field].append(block)
        if next(stream, None) is not None:
            raise ValueError("Extra scores")

    def detail(src, players, rivals):
        output = {}
        for p in players:
            output[p] = {}
            for opp in rivals:
                total, higher, tied, units = src[p, opp]
                output[p][opp] = {
                    "games": total,
                    "higher": higher,
                    "equal": tied,
                    "lower": total - higher - tied,
                    "first": units / (total * 12),
                }
        return output

    shared = [{p: block[p] for p in NEW} for key in DIRECT for block in panels[key]]
    combined = summarize([shared])
    combined["score_comparison"] = [sum(v) for v in zip(*(outcomes[k] for k in DIRECT))]
    return {
        "shared": combined,
        "overall": summarize([panels[k] for k in FIELDS]),
        "matched": {k: summarize([panels[k]]) for k in FIELDS},
        "direct": {k: {**summarize([panels[k]]), "score_comparison": outcomes[k]} for k in DIRECT},
        "rivals": detail(versus, NEW, ORIGINAL),
        "styles": detail(styles, PLAYERS, STYLES),
    }


def sample(shard):
    """Select one job from each field before looking at results."""
    indices = defaultdict(list)
    n = 0
    for field, group in schedule(shard):
        for _ in group:
            indices[field].append(n)
            n += 1
    rand = Random(f"phase17-verify-{shard}")
    return [rand.choice(indices[key]) for key in FIELDS + DIRECT]


def replay_sample():
    selected = []
    for k in range(SHARDS):
        jobs = tasks(k)
        selected.extend(jobs[i] for i in sample(k))
    return list(replay(selected))


def verify(root, actual):
    expected = []
    for k in range(SHARDS):
        games = read(root, k)
        expected.extend(games[i] for i in sample(k))
    if len(actual) != len(expected):
        raise ValueError("Incomplete replay")
    for i, (a, b) in enumerate(zip(actual, expected)):
        if [tuple(g) for g in a] != b:
            shard, field = divmod(i, len(FIELDS + DIRECT))
            raise ValueError(
                f"Replay mismatch for shard {shard}, {(FIELDS + DIRECT)[field]}. "
                "Use Node 24.24.0 x64."
            )
    print(f"{len(expected) * 4} full games verified through the Python simulator")


def pack(root, path):
    with ZipFile(path, "w") as archive:
        for k in range(SHARDS):
            read(root, k)
            for ext in ("bin", "json"):
                name = f"phase17-{k:02}.{ext}"
                archive.writestr(ZipInfo(name), (root / name).read_bytes(), ZIP_DEFLATED)


def render(data):
    overall = data["overall"]
    fields = data["matched"]
    lookup = {k: {r["id"]: r["first"] for r in panel["standings"]} for k, panel in fields.items()}
    lines = [
        "# Phase 17 · Kakashi and Kakashi II",
        "",
        (
            "Kakashi combines Hiruzen with Darwin. Kakashi II combines Hiruzen with Darwin II. "
            "Hiruzen handles trump. Each hybrid learned when to follow either parent on disputed bids and plays."
        ),
        "",
        (
            "[Frozen test plan](phase17-protocol.md) · [Training details](../training/KAKASHI.md) · "
            "[Full results](phase17.json) · [Scores and checksums](phase17-scores.zip)"
        ),
        "",
        "## Matched comparison",
        "",
        (
            "Each of the five contenders played the same 8,960 games. The Mixed field used all 60 "
            "previous models (2,560 games). The Champions field used every triple of the Phase 16 "
            "finalists (3,584). The Gauntlet used 11 scripted styles (2,816). Together these account "
            "for 44,800 of the 48,640 tests. The [Phase 16 league standings](phase16.md) remain separate."
        ),
        "",
        (
            "Percentages show first-place share. Tied winners split the credit equally. Overall share "
            "and mean points give each field one third of the weight. These players took turns in "
            "the same seat, so the columns can add up to more than 100%."
        ),
        "",
        "| Rank | Player | Mixed | Champions | Gauntlet | Overall | 95% interval | Mean points |",
        "|---:|---|---:|---:|---:|---:|---:|---:|",
    ]
    for rank, r in enumerate(overall["standings"], 1):
        cells = " | ".join(f"{lookup[k][r['id']]:.2%}" for k in FIELDS)
        lo, hi = r["ci95"]
        lines.append(
            f"| {rank} | {r['label']} | {cells} | **{r['first']:.2%}** | {lo:.2%} to {hi:.2%} | {r['mean']:.2f} |"
        )
    lines += [
        "",
        "## How much did combining the models help?",
        "",
        (
            "Positive gaps favor the first player. Values are percentage points. The simultaneous 95% "
            "intervals use a Bonferroni correction across the five planned overall comparisons. "
            "The estimate for each deal keeps all four seat rotations together and pairs contenders "
            "on the same deal. An interval spanning zero leaves the direction of the difference uncertain."
        ),
        "",
        "| Comparison | Mixed | Champions | Gauntlet | Overall | Simultaneous 95% interval |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for j, r in enumerate(overall["pairs"]):
        cells = " | ".join(f"{fields[k]['pairs'][j]['gap'] * 100:+.2f}" for k in FIELDS)
        lines.append(
            f"| {NAMES[r['a']]} vs {NAMES[r['b']]} | {cells} | **{r['gap'] * 100:+.2f}** | {gap_text(r['simultaneous'])} |"
        )
    lines += [
        "",
        "## Both challengers at the same table",
        "",
        (
            "The 3,840 direct games below are separate from the matched ranking. The first four "
            "percentages give first-place share. The last three counts compare the two challengers’ "
            "final scores even when someone else won."
        ),
        "",
        (
            "| Other two players | Games | Kakashi | Kakashi II | Hiruzen | Darwin or Darwin II | "
            "Kakashi higher | Equal | Kakashi II higher |"
        ),
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    tables = [
        ("Pairs from all 60", data["direct"][DIRECT[0]], ()),
        ("Hiruzen and Darwin", data["direct"][DIRECT[1]], PARENTS[:2]),
        ("Hiruzen and Darwin II", data["direct"][DIRECT[2]], PARENTS[::2]),
        ("All tables", data["shared"], ()),
    ]
    for label, panel, parents in tables:
        shares = {r["id"]: f"{r['first']:.2%}" for r in panel["standings"]}
        cells = " | ".join([shares[p] for p in NEW + parents] + ["–"] * (2 - len(parents)))
        counts = " | ".join(f"{v:,}" for v in panel["score_comparison"])
        lines.append(f"| {label} | {panel['games_per_player']:,} | {cells} | {counts} |")
    lines += [
        "",
        (
            "The last row pools all shared games by game count. The first-place gap for Kakashi "
            f"minus Kakashi II was {data['shared']['pairs'][0]['gap'] * 100:+.2f} percentage points "
            f"(descriptive 95% interval {gap_text(data['shared']['pairs'][0]['ci95'])})."
        ),
        "",
        "## Scripted opponents",
        "",
        (
            "First-place share in 256 games per contender and target style. Each game also "
            "included a second script and a league-trained neural player. These small slices "
            "are useful for spotting patterns to check on new deals."
        ),
        "",
        "| Target style | " + " | ".join(NAMES[p] for p in PLAYERS) + " |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for style in STYLES:
        cells = " | ".join(f"{data['styles'][p][style]['first']:.2%}" for p in PLAYERS)
        lines.append(f"| {style.title()} | {cells} |")
    lines += [
        "",
        "## Results against all 60 previous models",
        "",
        (
            "Each row covers 128 Mixed games per challenger with that rival present. "
            "Higher / equal / lower compares the challenger's points with that rival. "
            "First shows the share of games won at the four-player table. Each Mixed game "
            "appears in three rows. These results depend on the other two players as well."
        ),
        "",
        "| Rival | Kakashi higher / equal / lower | First | Kakashi II higher / equal / lower | First |",
        "|---|---:|---:|---:|---:|",
    ]
    for rival in sorted(ORIGINAL, key=lambda p: NAMES[p].casefold()):
        cells = []
        for player in NEW:
            r = data["rivals"][player][rival]
            cells.extend([f"{r['higher']} / {r['equal']} / {r['lower']}", f"{r['first']:.2%}"])
        lines.append(f"| {NAMES[rival]} | " + " | ".join(cells) + " |")
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pack", type=Path, help="Directory with all 16 score files and receipts")
    parser.add_argument(
        "--replay", action="store_true", help="Recheck 384 games through the Python simulator"
    )
    args = parser.parse_args()
    archive = REPORTS / "phase17-scores.zip"
    if args.pack:
        pack(args.pack, archive)
    with sheets(archive) as root:
        data = results(root)
        if args.replay:
            verify(root, replay_sample())
    (REPORTS / "phase17.json").write_text(json.dumps(data, indent=2, allow_nan=False) + "\n")
    (REPORTS / "phase17.md").write_text(render(data))
    print("\n".join(render(data).splitlines()[:30]))


if __name__ == "__main__":
    main()
