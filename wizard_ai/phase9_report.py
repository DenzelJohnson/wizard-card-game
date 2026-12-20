"""Recompute all 52 places and matchup statistics from the published game scores."""

from __future__ import annotations

import argparse
import hashlib
import json
from collections import Counter
from itertools import combinations
from pathlib import Path

from .elite import ROOT
from .phase9 import BUDGETS, CYCLES, NEW, ROSTER, START, TABLES, schedule, table
from .tournament import _interval

LABELS = json.loads((ROOT / "research/labels.json").read_text())
GAMES = 17 * 4 * CYCLES
FLAMES = (5, 4, 3, 3, 2, 2, 1, 1)


def credits(scores):
    if len(scores) != 4 or any(
        type(s) is not int or s % 10 or not -550 <= s <= 810 for s in scores
    ):
        raise ValueError("invalid final scores")
    best = max(scores)
    # Twelfths are exact for every possible tie in a four-seat game.
    return tuple(12 // scores.count(best) if x == best else 0 for x in scores)


def records(root):
    for part in ("old", "new"):
        ids = schedule(part)
        lines = (root / f"phase9-{part}.jsonl").read_text().splitlines()
        if len(lines) != len(ids):
            raise ValueError(f"incomplete {part} schedule")
        for i, line in zip(ids, lines):
            seed, names, rows = json.loads(line)
            if seed != START + i or tuple(names) != table(i) or len(rows) != 4:
                raise ValueError(f"incorrect rotation group {seed}")
            yield i, names, rows


def results(root):
    if set(LABELS) != set(ROSTER) or len(set(LABELS.values())) != 52:
        raise ValueError("expected a unique label for each player")
    pair_counts = Counter()
    points = Counter()
    earned = {name: [0] * CYCLES for name in ROSTER}
    pairs = {k: Counter() for k in ROSTER}
    for i, names, rows in records(root):
        cycle = i // len(TABLES)
        pair_counts.update(combinations(sorted(names), 2))
        for scores in rows:
            for n, s, c in zip(names, scores, credits(scores)):
                points[n] += s
                earned[n][cycle] += c
                for other in names:
                    if n != other:
                        pairs[n][other] += c
    if set(pair_counts) != set(combinations(ROSTER, 2)) or set(pair_counts.values()) != {CYCLES}:
        raise ValueError("unbalanced opponents")
    ordered = sorted(ROSTER, key=lambda k: (-sum(earned[k]), -points[k], k))
    standings = []
    for rank, n in enumerate(ordered, 1):
        rates = [x / (12 * 68) for x in earned[n]]
        standings.append(
            {
                "rank": rank,
                "name": n,
                "label": LABELS[n],
                "games": GAMES,
                "win_share": sum(earned[n]) / (12 * GAMES),
                "mean_score": points[n] / GAMES,
                "ci95": _interval(rates),
                "flames": FLAMES[rank - 1] if rank <= 8 else 0,
            }
        )
    summary = {
        "cycles": CYCLES,
        "seed": START,
        "games": len(TABLES) * 4 * CYCLES,
        "shared_games": 4 * CYCLES,
        "standings": standings,
    }
    detail = {"budgets": BUDGETS, "cycle_credit_twelfths": earned, "shared_credit_twelfths": pairs}
    return summary, detail


def check_training(root):
    fit = json.loads((root / "phase9-training.json").read_text())
    weights = (ROOT / "research/weights/roles.json").read_bytes()
    models = json.loads(weights)
    if (
        hashlib.sha256(weights).hexdigest() != fit["sha256"]
        or fit["games"] != [6144, 1024, 1024]
        or [s["start"] for s in fit["shards"]] != list(range(10100000, 10108192, 2048))
        or any(
            s["games"] != 2048 or s["verified"] + 8192 != sum(s["decisions"]) for s in fit["shards"]
        )
    ):
        raise ValueError("unmatched training data")
    for i, role in enumerate(("trump", "bid", "play")):
        data = fit["roles"][role]
        chosen = max(data["validation"], key=data["validation"].get)
        if (
            data["selected"] != int(chosen)
            or models[role]["epoch"] != int(chosen)
            or data["counts"][-1] != data["holdout"]["decisions"]
            or sum(data["counts"]) != sum(x["decisions"][i] for x in fit["shards"])
        ):
            raise ValueError("unmatched checkpoint or split")
    return fit


def render(summary, detail, fit):
    rows = summary["standings"]
    by_id = {r["name"]: r for r in rows}
    best = next(r for r in rows if r["name"] in NEW)
    baseline = by_id["hybrid-bid"]
    delta = 100 * (best["win_share"] - baseline["win_share"])
    gap = 100 * (rows[7]["win_share"] - rows[8]["win_share"])
    lines = [
        "# Phase 9 · Final Wizard rankings",
        "",
        (
            f"**{rows[0]['label']}** finished first with {rows[0]['win_share']:.2%} of first-place credit. "
            f"The highest specialist combination was **{best['label']}** at rank {best['rank']} "
            f"({best['win_share']:.2%}). Its gap to the Phase 8 hybrid-bidding lineup was {delta:+.2f} percentage points."
        ),
        "",
        (
            f"The league ran {summary['games']:,} verified four-player matches on the 7 → 1 → 7 schedule. "
            f"Each model played {GAMES:,} games, including {4 * CYCLES} with each of its 51 rivals. "
            "Each table played the same cards four times with rotated seats. First-place credit splits equally on a tie. "
            "Identical credit totals are ordered by total points, then identifier."
        ),
        "",
        "## All models",
        "",
        (
            f"The first eight appear in Hard mode. Eighth and ninth were separated by {gap:.2f} percentage points. "
            "The intervals are approximate, pointwise 95% intervals across 16 independently shuffled cycles. "
            "Close finishes can change on another run. No humans participated."
        ),
        "",
        "| Rank | Model | First-place share | 95% interval | Mean score | Hard |",
        "|---:|---|---:|---:|---:|---|",
    ]
    for r in rows:
        lo, hi = r["ci95"]
        lines.append(
            f"| {r['rank']} | {r['label']} | {r['win_share']:.2%} | {lo:.2%}–{hi:.2%} | {r['mean_score']:.2f} | {'🔥' * r['flames']} |"
        )
    lines.extend(
        [
            "",
            "## Which roles changed?",
            "",
            (
                "Hybrid means League Hybrid Mathematical/DQN. Ensemble means Adaptive Ensemble. "
                "The first row is the Phase 8 reference. The last row tests the new trump model alongside the hybrid for both remaining roles."
            ),
            "",
            "| Combination | Trump | Bid | Card play | Rank | Share |",
            "|---|---|---|---|---:|---:|",
        ]
    )
    for n in ("hybrid-bid", *NEW):
        r = by_id[n]
        flags = n[6:] if n in NEW else ""
        roles = [
            "Specialist" if ch in flags else "Hybrid" if ch != "p" or flags == "th" else "Ensemble"
            for ch in "tbp"
        ]
        lines.append(f"| {LABELS[n]} | {' | '.join(roles)} | {r['rank']} | {r['win_share']:.2%} |")
    lines.extend(
        [
            "",
            "## Learning each decision",
            "",
            (
                "On held-out decisions, each specialist is compared with its reference on the same hand. "
                "The reference is Hybrid for trump and bids and Ensemble for play. Forecast differences are scaled changes "
                "in estimated first-place credit, in the units used by the replay model. Positive values favor the specialist. "
                "The intervals cluster decisions by original match. The league uses actual match results."
            ),
            "",
            "| Role | Training | Validation | Test | Changed choice | Forecast gain and 95% interval |",
            "|---|---:|---:|---:|---:|---:|",
        ]
    )
    for role, r in fit["roles"].items():
        h = r["holdout"]
        g = h["forecast_gain"]
        lo, hi = g["ci95"]
        counts = " | ".join(f"{n:,}" for n in r["counts"])
        lines.append(
            f"| {role.title()} | {counts} | {h['changes'] / h['decisions']:.1%} | {g['gap']:+.3f} [{lo:+.3f}, {hi:+.3f}] |"
        )
    lines.extend(
        [
            "",
            "## Specialist matchups",
            "",
            (
                "Each row counts how many opponents the combination led, tied or trailed in first-place "
                "credit over their 64 games together. These small matchup samples are descriptive. "
                "The [credit matrix](phase9-credit.json) stores each player's credit against every rival in twelfths."
            ),
            "",
            "| Combination | Led | Tied | Trailed |",
            "|---|---:|---:|---:|",
        ]
    )
    matrix = detail["shared_credit_twelfths"]
    for n in NEW:
        diffs = [matrix[n][m] - matrix[m][n] for m in ROSTER if m != n]
        lines.append(
            f"| {LABELS[n]} | {sum(d > 0 for d in diffs)} | {diffs.count(0)} | {sum(d < 0 for d in diffs)} |"
        )
    lines.extend(
        [
            "",
            (
                "[Protocol](phase9-protocol.md) · [Training and reproduction](../training/ROLES.md) · "
                "[Training results](phase9-training.json) · [Ranking data](phase9-ranking.json) · "
                "[Existing tables](phase9-old.jsonl) · [Tables with specialists](phase9-new.jsonl)"
            ),
        ]
    )
    return "\n".join(lines) + "\n"


def outputs(root):
    summary, detail = results(root)
    fit = check_training(root)
    return {
        "phase9.md": render(summary, detail, fit),
        "phase9-ranking.json": json.dumps(summary, indent=2, ensure_ascii=False) + "\n",
        "phase9-credit.json": json.dumps(detail, indent=2, sort_keys=True) + "\n",
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--root", type=Path, default=ROOT / "reports")
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args()
    for name, data in outputs(args.root).items():
        path = args.root / name
        if args.write:
            path.write_text(data)
        elif path.read_text() != data:
            raise ValueError(f"Mismatch in {path}")
    print("Verified all schedules, rankings, checkpoints and credit totals.")


if __name__ == "__main__":
    main()
