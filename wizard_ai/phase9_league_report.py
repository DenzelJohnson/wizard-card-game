"""Verify both smaller leagues and compare their standings with the Open field."""

from __future__ import annotations

import argparse
import json
from collections import Counter, defaultdict
from itertools import combinations
from math import comb

from .phase9_leagues import FIELDS, REPORTS, open_board, schedule
from .phase9_report import credits
from .tournament import _interval


def evaluate(league, board, lines):
    """Scores in each rotation are stored in lineup order, independent of seat."""
    size, passes, start = FIELDS[league]
    names = {row["name"]: row["label"] for row in board["standings"][:size]}
    tasks = schedule(league, board)
    if len(lines) != len(tasks):
        raise ValueError(f"incomplete {league} schedule")
    units = Counter()
    points = Counter()
    outright = Counter()
    shared = Counter()
    pair_counts = Counter()
    blocks = defaultdict(dict)
    for (seed, group), line in zip(tasks, lines):
        actual, players, rotations = json.loads(line)
        if seed != actual or tuple(players) != group or len(rotations) != 4:
            raise ValueError(f"{league} rotation group mismatch at {seed}")
        pair_counts.update(combinations(group, 2))
        earned = Counter()
        for scores in rotations:
            for name, score, credit in zip(group, scores, credits(scores)):
                points[name] += score
                units[name] += credit
                earned[name] += credit
                outright[name] += credit == 12
                shared[name] += 0 < credit < 12
        for name in group:
            # Four rotations of the same cards share 48 twelfths of win credit.
            blocks[name][seed] = earned[name]

    expected = comb(size - 2, 2) * passes
    if pair_counts != Counter({pair: expected for pair in combinations(names, 2)}):
        raise ValueError("unbalanced opponents")
    games = comb(size - 1, 3) * passes * 4
    order = sorted(names, key=lambda n: (-units[n], -points[n], n))
    standings = []
    for rank, n in enumerate(order, 1):
        if len(blocks[n]) * 4 != games:
            raise ValueError(f"wrong number of games for {n}")
        standings.append(
            {
                "rank": rank,
                "name": n,
                "label": names[n],
                "games": games,
                "win_share": units[n] / (12 * games),
                "mean_score": points[n] / games,
                "ci95": _interval([u / 48 for u in blocks[n].values()]),
                "outright": outright[n],
                "shared": shared[n],
            }
        )

    # Compare the first two finishers specifically at the tables they shared.
    a, b = order[:2]
    common = sorted(blocks[a].keys() & blocks[b].keys())
    gaps = [(blocks[a][s] - blocks[b][s]) / 48 for s in common]
    return {
        "seed": start,
        "lineups": comb(size, 4),
        "passes": passes,
        "games": len(tasks) * 4,
        "shared_games": expected * 4,
        "standings": standings,
        "leaders_at_shared_tables": {
            "shares": {n: sum(blocks[n][s] for s in common) / (48 * len(common)) for n in (a, b)},
            "gap_ci95": _interval(gaps, -1),
        },
    }


def render(board, leagues):
    elite, champions = leagues["elite"], leagues["champions"]
    lookup = [{r["name"]: r for r in league["standings"]} for league in (elite, champions)]
    finalists = board["standings"][:8]
    retained = sum(lookup[0][row["name"]]["rank"] <= 8 for row in finalists)
    lines = [
        "# Wizard · Open, Elite and Champions rankings",
        "",
        (
            f"**{elite['standings'][0]['label']}** won Elite. "
            f"**{champions['standings'][0]['label']}** won Champions. "
            f"Of the eight Open leaders, {retained} also finished in the Elite top eight."
        ),
        "",
        (
            "Each cell shows the model’s rank and share of first-place credit in that league. "
            "The top 16 and top eight were both selected from the original Open standings. "
            "A dash means the player did not enter that league."
        ),
        "",
        "| Model | Open (52) | Elite (16) | Champions (8) |",
        "|---|---:|---:|---:|",
    ]
    for row in board["standings"][:16]:
        entries = [row] + [field.get(row["name"]) for field in lookup]
        cells = [f"#{r['rank']} · {r['win_share']:.2%}" if r else "—" for r in entries]
        lines.append("| " + row["label"] + " | " + " | ".join(cells) + " |")
    lines.extend(
        [
            "",
            "## How the fields differ",
            "",
            "| League | Matches | Games per model | Games per pair | Lineups tested |",
            "|---|---:|---:|---:|---|",
            "| [Open](phase9.md#all-models) | 14,144 | 1,088 | 64 | Balanced across all pairs |",
            "| Elite | 7,280 | 1,820 | 364 | All 1,820 lineups, one deal set each |",
            "| Champions | 3,640 | 1,820 | 780 | All 70 lineups, 13 deal sets each |",
            "",
            (
                "A game covers 13 hands from seven cards down to one and back to seven. Each "
                "four-player table plays the same deals four times with rotated seats. Tied winners "
                "share one unit of credit. Total points break exact ties in credit, then model ID. "
                "The average first-place share is 25% in each field. The roster changes between "
                "leagues, so a lower share can come with a higher rank."
            ),
            "",
            (
                "The new leagues use fresh seeds, unchanged models and the Open search budgets. "
                "Approximate 95% intervals use variation across 455 sets of deals per model, with "
                "all four rotations kept together. Open used 16 cycles. Intervals describe each "
                "estimate separately and do not adjust for selection or multiple comparisons. "
                "The two leaders’ shared games below also include two other players. Their results "
                "cover a subset of the games used for ranking."
            ),
        ]
    )
    for name, league in leagues.items():
        lines.extend(
            [
                "",
                f"## {name.title()} League",
                "",
                "| Rank | Model | First-place share | 95% interval | Mean score | Solo wins | Tied first |",
                "|---:|---|---:|---:|---:|---:|---:|",
            ]
        )
        standings = league["standings"]
        for r in standings:
            lo, hi = r["ci95"]
            lines.append(
                f"| {r['rank']} | {r['label']} | {r['win_share']:.2%} | {lo:.2%}–{hi:.2%} "
                f"| {r['mean_score']:.2f} | {r['outright']} | {r['shared']} |"
            )
        for x, y in zip(standings, standings[1:]):
            if x["win_share"] == y["win_share"] and x["mean_score"] != y["mean_score"]:
                lines.extend(
                    [
                        "",
                        (
                            f"{x['label']} and {y['label']} tied on first-place credit. "
                            f"Mean score decided places {x['rank']} and {y['rank']}."
                        ),
                    ]
                )
        a, b = standings[:2]
        pair = league["leaders_at_shared_tables"]
        x, y = (pair["shares"][row["name"]] for row in (a, b))
        lo, hi = pair["gap_ci95"]
        lines.extend(
            [
                "",
                (
                    f"In the {league['shared_games']} games they shared, {a['label']} earned {x:.2%} "
                    f"of first-place credit and {b['label']} earned {y:.2%}. The difference was "
                    f"{100 * (x - y):+.2f} percentage points (approximate 95% interval "
                    f"{100 * lo:+.2f} to {100 * hi:+.2f})."
                ),
            ]
        )
    lines.extend(
        [
            "",
            "## Reproduce the comparison",
            "",
            (
                "[Frozen schedule](phase9-leagues-protocol.md) · [Open](phase9-ranking.json) · "
                "[Elite scores](phase9-elite.jsonl) · [Champions scores](phase9-champions.jsonl) · "
                "[Results](phase9-leagues.json)"
            ),
            "",
            (
                "Run from the repository root with Python 3.12 and Node 24. The first command "
                "verifies the published reports from the score sheets. The remaining commands "
                "replay the games into fresh files for comparison."
            ),
            "",
            "```sh",
            "python3.12 -m wizard_ai.phase9_league_report",
            "out=$(mktemp -d)",
            "for league in elite champions; do",
            '  python3.12 -m wizard_ai.phase9_leagues "$league" --out "$out/$league.jsonl"',
            '  cmp "$out/$league.jsonl" "reports/phase9-$league.jsonl"',
            "done",
            "```",
        ]
    )
    return "\n".join(lines) + "\n"


def outputs(root=REPORTS):
    board = open_board(root)
    leagues = {}
    # The original comparison uses only the two Open-qualified tournaments.
    for league in ("elite", "champions"):
        lines = (root / f"phase9-{league}.jsonl").read_text().splitlines()
        leagues[league] = evaluate(league, board, lines)
    return {
        "phase9-leagues.md": render(board, leagues),
        "phase9-leagues.json": json.dumps(leagues, indent=2, ensure_ascii=False) + "\n",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    for filename, data in outputs().items():
        path = REPORTS / filename
        if args.write:
            path.write_text(data)
        elif path.read_text() != data:
            raise ValueError(f"Mismatch in {path}")
    print("Verified Open, Elite and Champions standings against the score sheets.")


if __name__ == "__main__":
    main()
