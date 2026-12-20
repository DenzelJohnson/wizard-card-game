"""Audit every paired evaluation and rebuild the published research tables."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

from .amazo_league import CONTROLS, FINAL, HIDDEN, PANELS, plan
from .elite import ROOT
from .gauntlet import STYLES
from .phase9_report import credits
from .tournament import _interval

REPORTS = ROOT / "reports"
DARWIN = "move-selector"
PAIRS = [
    ("darwin-2", DARWIN),
    ("doomsday-2", "opponent-adaptive"),
    ("amazo", "amazo-blind"),
    ("amazo", "darwin-2"),
    ("amazo", DARWIN),
    ("amazo-1", "amazo"),
    ("amazo-2", "amazo"),
    ("amazo-2", "amazo-1"),
]


def records(panel, root):
    tasks = [
        (seed, field, list(rivals), name)
        for seed, field, rivals in plan("phase15" if panel == "memory" else panel)
        for name in (CONTROLS if panel == "memory" else PANELS[panel])
    ]
    lines = (root / f"{panel}-games.jsonl").read_text().splitlines()
    if len(lines) != len(tasks):
        raise ValueError(f"Incomplete schedule for {panel}")
    for expected, line in zip(sorted(tasks), lines):
        seed, field, rivals, name, games = json.loads(line)
        if (seed, field, rivals, name) != expected or len(games) != 4:
            raise ValueError(f"Bad table for {panel} at {seed}")
        # Each row contains the candidate first, then the target and two other rivals.
        units = sum(credits(game)[0] for game in games)
        yield (
            name,
            seed,
            field,
            (
                units,
                sum(g[0] for g in games),
                sum(g[0] > g[1] for g in games),
                sum(g[0] == g[1] for g in games),
            ),
        )


def summarize(series, fields):
    rows = []
    shares = {}
    for name, events in series.items():
        selected = {s: r for s, (field, r) in events.items() if field in fields}
        num = 4 * len(selected)
        units, points, higher, equal = map(sum, zip(*selected.values()))
        shares[name] = {s: r[0] / 48 for s, r in selected.items()}
        rows.append(
            {
                "name": name,
                "label": FINAL[name],
                "games": num,
                "win_share": units / (12 * num),
                "mean_score": points / num,
                "ci95": _interval(list(shares[name].values())),
                "higher": higher,
                "equal": equal,
                "lower": num - higher - equal,
            }
        )
    rows.sort(key=lambda r: (-r["win_share"], -r["mean_score"], r["name"]))
    for rank, row in enumerate(rows, 1):
        row["rank"] = rank
    pairs = []
    for a, b in PAIRS:
        diffs = [x - shares[b][seed] for seed, x in shares[a].items()]
        pairs.append({"a": a, "b": b, "gap": sum(diffs) / len(diffs), "ci95": _interval(diffs, -1)})
    return {"standings": rows, "paired": pairs}


def results(root, final):
    series = {n: {} for n in FINAL}
    for panel in ["phase15"] if final else list(PANELS)[:-1]:
        for name, seed, field, record in records(panel, root):
            series[name][seed] = field, record
    fields = {"styles": STYLES}
    if final:
        fields.update(unseen=HIDDEN, champions=["champions"])
    else:
        fields.update(reference=["reference"])
    fields.update({s: [s] for s in STYLES + (list(HIDDEN) if final else [])})
    return {k: summarize(series, v) for k, v in fields.items()}


def memory_results(root):
    scores = {
        (name, seed): row[0]
        for panel in ("phase15", "memory")
        for name, seed, _, row in records(panel, root)
    }
    fields = {"unseen": HIDDEN, "styles": STYLES, "champions": ["champions"]}
    comparison = {}
    for n in ["amazo", "amazo-1", "amazo-2"]:
        comparison[n] = {}
        for k, targets in fields.items():
            seeds = [s for s, f, _ in plan("phase15") if f in targets]
            delta = [(scores[n, s] - scores[n + "-blind", s]) / 48 for s in seeds]
            comparison[n][k] = {
                "gap": sum(delta) / len(delta),
                "ci95": _interval(delta, -1),
                "games": 4 * len(seeds),
            }
    return comparison


def verify_training(root, dev):
    base = json.loads((root / "phase13-training.json").read_text())
    if base["decisions"] != sum(r["checked"] for r in base["shards"]) or any(
        s["decisions"] != s["checked"] for s in base["shards"]
    ):
        raise ValueError("Training audit mismatch")
    for i, name in enumerate(["amazo", "amazo-1", "amazo-2"]):
        if i:
            spec = json.loads((root / f"phase14-{i}.json").read_text())
            parent = "amazo" if i == 1 else "amazo-1"

            def share(style, parent=parent):
                return next(r["win_share"] for r in dev[style]["standings"] if r["name"] == parent)

            worst = sorted(STYLES, key=lambda s: (share(s), s))[:3]
            if (
                any(s["styles"] != worst for s in spec["shards"])
                or spec["actor_max_logit_error"] > 0.001
            ):
                raise ValueError("Training curriculum mismatch")
        else:
            spec = base
        raw = (ROOT / "research" / "weights" / f"{name}.json").read_bytes()
        if hashlib.sha256(raw).hexdigest() != spec["sha256"]:
            raise ValueError("Checkpoint mismatch")


def pct(n):
    return f"{100 * n:.2f}%"


def diff(pair):
    lo, hi = pair["ci95"]
    return f"{100 * pair['gap']:+.2f} [{100 * lo:+.2f}, {100 * hi:+.2f}]"


def leaderboard(field, display_target=True):
    lines = [
        "| Place | Model | First-place share | 95% interval | Mean score |"
        + (" Ahead / tied / behind the target |" if display_target else ""),
        "|---:|---|---:|---:|---:|" + ("---:|" if display_target else ""),
    ]
    for r in field["standings"]:
        lo, hi = r["ci95"]
        row = f"| {r['rank']} | {r['label']} | {pct(r['win_share'])} | {pct(lo)}–{pct(hi)} | {r['mean_score']:.2f} |"
        if display_target:
            row += f" {r['higher']} / {r['equal']} / {r['lower']} |"
        lines.append(row)
    return lines


def render(dev, final, memory):
    lines = [
        "# Wizard · Gauntlet and Amazo results",
        "",
        "[Evaluation plan](amazo-protocol.md) · [Training](../training/AMAZO.md) · [All statistics](amazo-results.json) · [Human trial](human-evaluation.md)",
        "",
        "## Phase 15 · Unseen strategies",
        "",
        (
            "Each of the 17 entries played 384 matches against two held-out decision rules and a neural opponent. "
            "First-place credit splits equally on a tie. The last column compares scores with one designated opponent, "
            "even if a different player won. All results are simulated."
        ),
        "",
        *leaderboard(final["unseen"]),
        "",
        "## What changed on matched deals?",
        "",
        (
            "Each cell shows the first model’s lead over the second in percentage points of first-place credit, "
            "followed by an approximate 95% interval. Each difference uses identical deals, seats and opposing policies. "
            "Four rotations count as one observation. Intervals are unadjusted for multiple comparisons."
        ),
        "",
        "| Comparison | Unseen | Familiar styles | Champions |",
        "|---|---:|---:|---:|",
    ]
    for i, (a, b) in enumerate(PAIRS):
        cells = " | ".join(diff(final[k]["paired"][i]) for k in ("unseen", "styles", "champions"))
        lines.append(f"| {FINAL[a]} minus {FINAL[b]} | {cells} |")
    lines.extend(
        [
            "",
            (
                "The history control removes all completed-hand records, including the original Darwin adviser’s past-hand input. "
                "It retains public scores and the current hand. The comparison measures the effect of access to past hands."
            ),
            "",
            "## Phase 15 · Familiar styles on new deals",
            "",
            "Each model played 264 games against the eleven scripted styles at new intensities. Each row below covers all 11 targets.",
            "",
            *leaderboard(final["styles"]),
            "",
            "## Phase 15 · Champions",
            "",
            (
                "Each entrant played 128 games against Blackbeard, Darwin and Council of Wells. When the entrant was one of these three, "
                "the two copies made independent decisions. This is a fixed opponent panel, separate from previous Champions seasons."
            ),
            "",
            *leaderboard(final["champions"], False),
            "",
            "## Each target style",
            "",
            (
                "Each entry shows first-place share and the number of times the model outscored the named rival. "
                "The first four rows have 96 games each. The other rows have 24 games each. Individual styles are small samples."
            ),
            "",
            "| Target | Darwin | Amazo | Amazo S1 | Amazo S2 |",
            "|---|---:|---:|---:|---:|",
        ]
    )
    for field in [*HIDDEN, *STYLES]:
        rows = {r["name"]: r for r in final[field]["standings"]}
        cells = [
            f"{pct(r['win_share'])} · {r['higher']}/{r['games']}"
            for r in (rows[n] for n in (DARWIN, "amazo", "amazo-1", "amazo-2"))
        ]
        lines.append("| " + field.title() + " | " + " | ".join(cells) + " |")
    lines.extend(
        [
            "",
            "## Phases 10–14 · Development results",
            "",
            (
                "These 440 Gauntlet games per model informed the self-play curriculum. Every player also faced the same three "
                "fixed league opponents in 88 reference games. The reference field is small and uses different players than Champions. "
                "Trump + Council and Bid + Council replace only the named decision in Council of Wells with a Phase 9 specialist."
            ),
            "",
            "| Model | Gauntlet first-place share | Outscored target | Reference first-place share |",
            "|---|---:|---:|---:|",
        ]
    )
    reference = {r["name"]: r["win_share"] for r in dev["reference"]["standings"]}
    for r in dev["styles"]["standings"]:
        lines.append(
            f"| {r['label']} | {pct(r['win_share'])} | {pct(r['higher'] / r['games'])} | {pct(reference[r['name']])} |"
        )
    lines.extend(
        [
            "",
            "## Does past-hand history help?",
            "",
            (
                "First-place share with history minus share without it, in percentage points "
                "with approximate 95% intervals. The base comparison was planned. The two "
                "self-play comparisons were added after seeing the primary results and are exploratory. "
                "All three use the same deals and opponent seats. The additional [1,552 games](memory-games.jsonl) "
                "are excluded from the 17-entry rankings."
            ),
            "",
            "| Version | Unseen | Familiar styles | Champions |",
            "|---|---:|---:|---:|",
        ]
    )
    for n, fields in memory.items():
        cells = " | ".join(diff(fields[k]) for k in ("unseen", "styles", "champions"))
        lines.append(f"| {FINAL[n]} | {cells} |")
    lines.extend(
        [
            "",
            "## Verification",
            "",
            (
                "Run `python3.12 -m wizard_ai.amazo_report` from the repository root to recompute "
                "the tables, verify schedules and check the published weights. Each score row stores the deal seed, target, "
                "three opponents, entrant and four rotations. Scores follow the order entrant, target, other two rivals."
            ),
            "",
            " · ".join(f"[{p}](./{p}-games.jsonl)" for p in PANELS),
        ]
    )
    return "\n".join(lines) + "\n"


def outputs(root: Path = REPORTS):
    dev = results(root, False)
    verify_training(root, dev)
    final = results(root, True)
    memory = memory_results(root)
    return {
        "amazo.md": render(dev, final, memory),
        "amazo-results.json": json.dumps(
            {"development": dev, "final": final, "memory": memory}, indent=2, ensure_ascii=False
        )
        + "\n",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    for name, content in outputs().items():
        path = REPORTS / name
        if args.write:
            path.write_text(content)
        elif path.read_text() != content:
            raise ValueError(f"Report mismatch in {path}")
    print("Verified all schedules, standings, matchups and Amazo weights.")


if __name__ == "__main__":
    main()
