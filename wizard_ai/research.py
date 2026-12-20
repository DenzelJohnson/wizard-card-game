"""Recompute all paired results and apply the published research protocol."""

from __future__ import annotations

import argparse
import json
from math import isclose
from pathlib import Path
from statistics import mean

from .challenge import PANELS, SEEDS, paired
from .elite import CHAMPION, ELITE

STEPS = (250000, 500000, 1000000)
REQUIRED = set(ELITE) | {"ensemble", "transformer"} | {f"zero-{i}" for i in range(4)}
for kind in ("dqn", "ppo"):
    REQUIRED.update({f"{mode}-{kind}" for mode in ("hand", "win", "belief")})
    REQUIRED.update({f"win-{kind}-{n}" for n in (8192, *STEPS)})


def validate(reports, stage, count):
    if CHAMPION not in reports:
        raise ValueError("incumbent missing")
    for name, r in reports.items():
        cfg = r["config"]
        if (
            r["model"] != name
            or cfg["stage"] != stage
            or cfg["blocks"] != count
            or tuple(cfg["seeds"]) != SEEDS[stage]
            or cfg["incumbent"] != CHAMPION
        ):
            raise ValueError(f"unmatched configuration for {name}")
        expected = PANELS[:-1] if name == CHAMPION else PANELS
        if set(r["panels"]) != set(expected):
            raise ValueError(f"missing fields for {name}")
        for field, p in r["panels"].items():
            shares = p["blocks"]
            if (
                len(shares) != count
                or p["games"] != 4 * count
                or not all(0 <= x <= 1 for x in shares)
                or not isclose(mean(shares), p["win_share"], abs_tol=1e-12)
            ):
                raise ValueError(f"invalid credit for {name} {field}")
            if name == CHAMPION:
                continue
            if field == "direct":
                ref = p["incumbent_blocks"]
                if (
                    not isclose(mean(ref), p["incumbent_share"], abs_tol=1e-12)
                    or sum(p["ahead_tie_behind"]) != 4 * count
                    or any(a + b > 1.00000001 for a, b in zip(shares, ref))
                ):
                    raise ValueError("invalid same-table comparison")
            else:
                ref = reports[CHAMPION]["panels"][field]["blocks"]
            for k, v in paired(shares, ref).items():
                if k == "ci95":
                    ok = len(p[k]) == 2 and all(
                        isclose(a, b, abs_tol=1e-12) for a, b in zip(v, p[k])
                    )
                else:
                    ok = isclose(p[k], v, abs_tol=1e-12)
                if not ok:
                    raise ValueError(f"invalid paired {k} for {name} {field}")


def metric(report):
    return mean(report["panels"][f]["gap"] for f in ("elite", "direct"))


def rank(reports):
    return sorted(
        (k for k in reports if k != CHAMPION),
        key=lambda k: (-round(metric(reports[k]), 12), -reports[k]["panels"]["mixed"]["gap"], k),
    )


def extend(gaps):
    a, b, c = gaps
    return a < b < c and c > 0


def promotion(panels):
    return all(panels[f]["ci95"][0] > 0 for f in ("elite", "direct")) and all(
        panels[f]["gap"] >= -0.03 for f in ("fixed", "mixed")
    )


def load(directory):
    return {p.stem: json.loads(p.read_text()) for p in directory.glob("*.json")}


def comparisons(screen):
    """Measure the effect of a change while holding deal and opponents fixed."""
    rows = [
        "",
        "## Controlled changes",
        "",
        "Each cell is the change in the candidate’s own first-place share in percentage points, with its paired 95% interval. In the direct field the same incumbent is present in both sets of games. Intervals are exploratory, with no correction for the number of comparisons.",
        "",
        "| Change | Fixed | Elite | Mixed | Direct |",
        "|---|---:|---:|---:|---:|",
    ]
    pairs = []
    for k in ("dqn", "ppo"):
        pairs.extend(
            [
                (f"hand-{k}", f"win-{k}"),
                (f"win-{k}", f"win-{k}-8192"),
                (f"win-{k}", f"belief-{k}"),
                (f"win-{k}-8192", f"win-{k}-1000000"),
            ]
        )
    pairs.extend([("league-dqn", "ensemble"), ("league-dqn", "transformer")])
    pairs.extend([("zero-0", f"zero-{i}") for i in range(1, 4)])
    for a, b in pairs:
        if not {a, b} <= set(screen):
            continue
        values = [f"{a} → {b}"]
        for field in PANELS:
            x = screen[b]["panels"][field]["blocks"]
            y = screen[a]["panels"][field]["blocks"]
            effect = paired(x, y)
            lo, hi = effect["ci95"]
            values.append(f"{100 * effect['gap']:+.1f} [{100 * lo:+.1f}, {100 * hi:+.1f}]")
        rows.append("| " + " | ".join(values) + " |")
    return rows


def write_report(root: Path, partial: bool = False):
    screen = load(root / "screen")
    validate(screen, "screen", 35)
    missing = REQUIRED - set(screen)
    if missing and not partial:
        raise ValueError(f"missing screens {sorted(missing)}")
    ranking = rank(screen)
    lines = [
        "# Wizard AI tournament results",
        "",
        "Recomputed with `python3.12 -m wizard_ai.research`. See the [protocol](elite-protocol.md) for the roster, fixed seeds, rotations and decision rule. Higher is better. Ties divide one unit of first-place credit.",
        "",
        "## Player names",
        "",
        "- The [eight returning players](elite-season.json) include the deployed reference `league-hybrid-dqn` and its neural guide `league-dqn`.",
        "- [Hand and win](../training/MATCH-WIN.md) use the same search with different objectives. Numeric suffixes count additional match-reward training games. [Belief](belief.md) adds learned hidden-card probabilities.",
        "- [Ensemble](ensemble.md) learns when to trust four experts. The [Transformer](transformer.md) learns from search demonstrations.",
        "- [Zero](../training/ZERO.md) uses policy, value and belief search. Generation 0 has the original prior, with three later generations trained on their predecessors’ self-play.",
        "",
        "## Development results",
        "",
        "Each model played 140 games per field across 35 independently dealt matches with four rotations. The first three columns show first-place share. Direct shows the challenger and incumbent at the same table. The last column averages the elite and direct gaps against the incumbent in percentage points. The links include paired intervals, exact bids, scores and deal-level outcomes.",
        "",
        "| Model | Fixed | Elite | Mixed | Direct vs incumbent | Mean gap |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for name in [CHAMPION, *ranking]:
        r = screen[name]
        panels = r["panels"]
        values = [f"[{name}](screen/{name}.json)"] + [
            f"{panels[f]['win_share']:.2%}" for f in PANELS[:3]
        ]
        if name == CHAMPION:
            values += ["Reference", "—"]
        else:
            p = panels["direct"]
            values += [
                f"{p['win_share']:.2%} vs {p['incumbent_share']:.2%}",
                f"{100 * metric(r):+.2f}",
            ]
        lines.append("| " + " | ".join(values) + " |")
    lines += comparisons(screen)
    lines += ["", "## Scaling decision", ""]
    for kind in ("dqn", "ppo"):
        names = [f"win-{kind}-{step}" for step in STEPS]
        if not set(names) <= set(screen):
            continue
        values = [metric(screen[name]) for name in names]
        decision = "Extend" if extend(values) else "Stop at one million"
        lines.append(
            f"- {kind.upper()} recorded "
            + ", ".join(f"{100 * v:+.2f}" for v in values)
            + f" percentage points at 250k, 500k and 1M. {decision} under the stated criterion."
        )
    if partial:
        lines += ["", "This is an interim report. Confirmation has not been evaluated."]
    else:
        best = ranking[0]
        confirm = load(root / "confirm")
        validate(confirm, "confirm", 210)
        if set(confirm) != {best, CHAMPION}:
            raise ValueError(f"need confirmation for {best}")
        panels = confirm[best]["panels"]
        lines += [
            "",
            "## Independent confirmation",
            "",
            f"The selection rule chose [{best}](confirm/{best}.json). Each field used 210 fresh deals and 840 games per entrant. The [incumbent](confirm/{CHAMPION}.json) was rotated through the same seats. Direct compares both at one table. Intervals are pointwise 95% estimates grouped by deal.",
            "",
            "| Field | Finalist | Incumbent | Gap in percentage points | 95% interval |",
            "|---|---:|---:|---:|---:|",
        ]
        for f, p in panels.items():
            ref = (
                p["incumbent_share"]
                if f == "direct"
                else confirm[CHAMPION]["panels"][f]["win_share"]
            )
            lo, hi = p["ci95"]
            lines.append(
                f"| {f.title()} | {p['win_share']:.2%} | {ref:.2%} | {100 * p['gap']:+.2f} | [{100 * lo:+.2f}, {100 * hi:+.2f}] |"
            )
        games = sum(
            p["games"]
            for group in (screen, confirm)
            for r in group.values()
            for p in r["panels"].values()
        )
        season = json.loads((root / "elite-season.json").read_text())
        lines += [
            "",
            f"The finalist {'passed' if promotion(panels) else 'did not pass'} the promotion rule. This study covers {games:,} field games plus {season['games']:,} opening league games. No human games were included.",
        ]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--partial", action="store_true")
    parser.add_argument("--root", type=Path, default=Path("reports"))
    args = parser.parse_args()
    print(write_report(args.root, args.partial), end="")
