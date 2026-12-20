"""Compare recorded contenders on the expanded schedule, without running any agents."""

import json
from collections import defaultdict
from statistics import mean, stdev

from .summit import ANCHORS, GAMES, LABELS, PROMOTED, REPORTS, SHARDS, credits, records, sheets


def compare(root, n, trial):
    """Player order in a score record is stable across the four rotated seats."""
    margins = defaultdict(list)
    composition = defaultdict(list)
    for k in range(SHARDS):
        for field, (_, players, _, _), games in records(root, n, trial, k):
            has_new = any(p in PROMOTED for p in players[1:])
            composition[field, has_new].extend(credits(row)[0] for row in games)
            if field == "gauntlet":
                margins[players[3]].append([row[0] - row[3] for row in games])
    return composition, margins


def interval(groups):
    """Keep the four rotations together when measuring the mean score gap."""
    means = list(map(mean, groups))
    radius = 1.96 * stdev(means) / len(means) ** 0.5
    center = mean(means)
    return center, center - radius, center + radius


def render(entries):
    data = {}
    for entry in entries:
        n = entry["candidate"]
        with sheets(REPORTS / f"summit-{n}-scores.zip") as root:
            data[n] = compare(root, n, entry["trial"])
    out = [
        "# Project Cell · Who takes first place?",
        "",
        "[Full trial results](summit.md) · [Script](../wizard_ai/summit_comparison.py)",
        "",
        (
            "These are breakdowns of the same full trials. Only the full fields count toward "
            "the 70% and 40% targets. Each challenger played different deals."
        ),
        "",
        "## First-place share by lineup",
        "",
        (
            "The first group in each field contains only earlier opponents. The second "
            "includes at least one of Meruem, Komugi or Isagi. Both use fresh games from "
            "this experiment. The groups have different lineups and deals, so differences "
            "are descriptive. Tied winners divide first-place credit equally."
        ),
        "",
        "| Field | Meruem, Komugi or Isagi present | Games per model | "
        + " | ".join(f"Candidate {n}" for n in data)
        + " |",
        "|---|---|---:|" + "---:|" * len(data),
    ]
    for field in GAMES:
        for flag in [False, True]:
            rows = [groups[field, flag] for groups, _ in data.values()]
            counts = {len(row) for row in rows}
            if len(counts) != 1:
                raise ValueError("Unequal lineup counts")
            out.append(
                f"| {field.title()} | {'Yes' if flag else 'No'} | {len(rows[0]):,} | "
                + " | ".join(f"{mean(row) / 12:.2%}" for row in rows)
                + " |"
            )
    out.extend(
        [
            "",
            "## Gauntlet score comparisons",
            "",
            (
                "Each row compares two players in the same 1,760 four-player games. "
                "A challenger can beat the listed rival and still finish behind a scripted player. "
                "The gap is the challenger's final score minus the rival's, averaged across games. "
                "The approximate 95% intervals use the 440 independent deal blocks in each row. "
                "These intervals have no adjustment for multiple comparisons."
            ),
            "",
            "| Challenger | Rival | Ahead | Level | Behind | Mean score gap | 95% interval |",
            "|---|---|---:|---:|---:|---:|---:|",
        ]
    )
    for rival in ANCHORS:
        for n, (_, gaps) in data.items():
            blocks = gaps[rival]
            values = [v for block in blocks for v in block]
            if len(blocks) != 440 or len(values) != 1760:
                raise ValueError("Incomplete rival comparison")
            center, lo, hi = interval(blocks)
            ahead = sum(v > 0 for v in values)
            ties = values.count(0)
            behind = len(values) - ahead - ties
            out.append(
                f"| Candidate {n} | {LABELS[rival]} | {ahead:,} | {ties:,} | {behind:,} "
                f"| {center:+.1f} | {lo:+.1f} to {hi:+.1f} |"
            )
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    (REPORTS / "summit-comparison.md").write_text(
        render(json.loads((REPORTS / "summit-runs.json").read_text()))
    )
