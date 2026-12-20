"""Render the overview of all archived trials in a series."""

import json

from .summit import ANCHORS, GAMES, LABELS, PROMOTED, REPORTS, TARGETS

DESCRIPTIONS = {
    4: "Two-step search",
    5: "Learned bid values",
    6: "Opponent card preferences",
    7: "Three-decision search",
    8: "Three-decision search with learned bid probabilities",
}


def render(entries):
    trials = {}
    for entry in entries:
        n = entry["candidate"]
        report = json.loads((REPORTS / f"summit-{n}.json").read_text())
        if report["trial"] != entry["trial"] or report["qualified"] != entry["qualified"]:
            raise ValueError("Mismatch between trial and index")
        trials[n] = report
    lines = [
        "# Project Cell · Expanded competition",
        "",
        (
            "[Schedule and rules](summit-protocol.md) · [Results by lineup](summit-comparison.md) · "
            "[How the players work](../training/SUMMIT.md) · [Frozen trials](summit-runs.json) · "
            "[Earlier field](ascent.md)"
        ),
        "",
        (
            "A single challenger must reach **70% Gauntlet and 40% Champions** in one full trial. "
            "Each attempt plays 8,800 Gauntlet games and 9,240 Champions games. Both fields include "
            "Meruem, Komugi and Isagi alongside every earlier rival. Challengers see their own cards "
            "and this match's public record. They receive no opponent identities, past matches, "
            "league labels, secret bids, stock or other hands."
        ),
        "",
    ]
    if entries[-1]["qualified"]:
        lines.append(
            f"**Candidate {entries[-1]['candidate']} met both targets.** Testing stopped at the first success."
        )
    else:
        lines.append("**No tested model met both targets.**")
    lines += [
        "",
        "| Candidate | Approach | Gauntlet | 95% interval | Champions | 95% interval |",
        "|---|---|---:|---:|---:|---:|",
    ]
    for n, report in trials.items():
        row = [f"[{n}](summit-{n}.md)", DESCRIPTIONS.get(n, "See trial details")]
        for field in TARGETS:
            stats = report["fields"][field]
            low, high = stats["ci95"]
            row.extend([f"{stats['first']:.3%}", f"{low:.2%}–{high:.2%}"])
        lines.append("| " + " | ".join(row) + " |")
    games = len(entries) * sum(GAMES.values())
    replays = sum(trial["replayed"] for trial in trials.values())
    lines.extend([""])
    for field, target in TARGETS.items():
        leader = max(trials, key=lambda n: trials[n]["fields"][field]["first"])
        section = trials[leader]["fields"][field]
        gap = target - 100 * section["first"]
        direction = "below" if gap > 0 else "above" if gap < 0 else "from"
        lines += [
            (
                f"Candidate {leader} had the highest observed {field.title()} share, "
                f"{abs(gap):.2f} percentage points {direction} the {target}% target."
            ),
            "",
        ]
    lines += [
        (
            f"Every score was recounted across {games:,} games. A second match engine in Python "
            f"independently replayed {replays:,} games and confirmed all four final scores in each. "
            "The intervals group four seat rotations per deal. They describe sampling uncertainty "
            "for individual trials and do not adjust for selection across trials. "
            "Small gaps between leaders may come from the deals. Human performance remains untested."
        ),
        "",
        "## Tables with the new opponents",
        "",
        (
            "Each percentage is the challenger's first-place share in four-player games. "
            "Tied winners divide credit evenly. In Gauntlet the listed rival plays alongside "
            "two scripted styles. In Champions the listed rival is one of three, so rows overlap. "
            "The final row isolates the much smaller sample where all three additions play together."
        ),
        "",
        "| Field and opponent | Games per trial | "
        + " | ".join(f"Candidate {n}" for n in trials)
        + " |",
        "|---|---:|" + "---:|" * len(trials),
    ]
    for key, roster in [
        ("gauntlet_anchors", ANCHORS),
        ("champions_opponents", PROMOTED),
        ("trios", [",".join(PROMOTED)]),
    ]:
        field = "Gauntlet" if key == "gauntlet_anchors" else "Champions"
        for name in roster:
            rows = [report[key][name] for report in trials.values()]
            label = LABELS.get(name, "all three together")
            lines.append(
                f"| {field} · {label} | {rows[0]['games']:,} | "
                + " | ".join(f"{row['first']:.2%}" for row in rows)
                + " |"
            )
    lines += [
        "",
        "## Verification",
        "",
        "| Policy commit | Tournament | Scores | Matched replay sample |",
        "|---|---|---|---|",
    ]
    for entry in entries:
        n = entry["candidate"]
        replayed = trials[n]["replayed"]
        url = "https://github.com/DenzelJohnson/wizard-card-game/tree/" + entry["commit"]
        lines.append(
            f"| [Candidate {n}]({url}) | [GitHub Actions]({entry['url']}) | "
            f"[All {sum(GAMES.values()):,}](summit-{n}-scores.zip) | "
            f"[{replayed} of {replayed}](summit-{n}-replay.json) |"
        )
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    (REPORTS / "summit.md").write_text(
        render(json.loads((REPORTS / "summit-runs.json").read_text()))
    )
