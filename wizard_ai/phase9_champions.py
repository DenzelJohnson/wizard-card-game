"""Compare the Elite-qualified Champions field and Bid + Play's shared games."""

from __future__ import annotations

import argparse
import json
from collections import Counter

from .phase9_league_report import evaluate
from .phase9_leagues import REPORTS, open_board
from .phase9_report import credits
from .tournament import _interval

LEAGUE = "elite-champions"
FOCUS = "roles-bp"


def matchups(lines, result):
    """Each shared deal includes four games and two other opponents."""
    rivals = [r["name"] for r in result["standings"] if r["name"] != FOCUS]
    gaps = {n: [] for n in rivals}
    ours, theirs, ahead, tied = Counter(), Counter(), Counter(), Counter()
    for line in lines:
        _, group, games = json.loads(line)
        if FOCUS not in group:
            continue
        i = group.index(FOCUS)
        units = [credits(scores) for scores in games]
        for j, rival in enumerate(group):
            if j == i:
                continue
            x = sum(row[i] for row in units)
            y = sum(row[j] for row in units)
            ours[rival] += x
            theirs[rival] += y
            gaps[rival].append((x - y) / 48)
            ahead[rival] += sum(s[i] > s[j] for s in games)
            tied[rival] += sum(s[i] == s[j] for s in games)

    count = result["shared_games"]
    if any(4 * len(gaps[n]) != count for n in rivals):
        raise ValueError("missing shared games")
    return {
        n: {
            "bid_play_share": ours[n] / (count * 12),
            "rival_share": theirs[n] / (count * 12),
            "gap": (ours[n] - theirs[n]) / (count * 12),
            "gap_ci95": _interval(gaps[n], -1),
            "higher": ahead[n],
            "equal": tied[n],
            "lower": count - ahead[n] - tied[n],
        }
        for n in rivals
    }


def render(result, elite, original):
    rows = result["standings"]
    prior = {r["name"]: r for r in elite["standings"]}
    first = {r["name"]: r["rank"] for r in original["standings"]}
    focus = next(r for r in rows if r["name"] == FOCUS)
    pairs = result["bid_play_matchups"]
    lines = [
        "# Champions League · Elite qualifiers",
        "",
        (
            f"**{rows[0]['label']}** finished first with {rows[0]['win_share']:.2%} of first-place credit. "
            f"**Bid + Play Specialists** finished **#{focus['rank']}** with {focus['win_share']:.2%}, "
            f"after placing #{prior[FOCUS]['rank']} in Elite with {prior[FOCUS]['win_share']:.2%}. "
            f"It won {focus['outright']} games outright and tied for first in {focus['shared']}."
        ),
        "",
        "## Standings",
        "",
        (
            "Both Champions tournaments used the same format. This run invited the Elite top eight. "
            "The original invited the Open top eight. A dash indicates a player who missed the original field."
        ),
        "",
        "| Rank | Model | First-place share | 95% interval | Mean score | Elite rank | Original Champions rank |",
        "|---:|---|---:|---:|---:|---:|---:|",
    ]
    for r in rows:
        n = r["name"]
        lo, hi = r["ci95"]
        lines.append(
            f"| {r['rank']} | {r['label']} | {r['win_share']:.2%} | {lo:.2%}–{hi:.2%} "
            f"| {r['mean_score']:.2f} | {prior[n]['rank']} | {first.get(n, '—')} |"
        )
    lines.extend(
        [
            "",
            "## Bid + Play Specialists against each rival",
            "",
            (
                "Each row covers 780 four-player games. The two shares measure first-place credit. "
                "The last three columns compare Bid + Play’s score directly with the rival’s, "
                "even if another player won. Each game appears in three rows."
            ),
            "",
            "| Rival | Bid + Play share | Rival share | Gap in percentage points | 95% interval for gap | Higher | Equal | Lower |",
            "|---|---:|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for r in rows:
        if r["name"] == FOCUS:
            continue
        m = pairs[r["name"]]
        lo, hi = m["gap_ci95"]
        lines.append(
            f"| {r['label']} | {m['bid_play_share']:.2%} | {m['rival_share']:.2%} "
            f"| {100 * m['gap']:+.2f} | {100 * lo:+.2f} to {100 * hi:+.2f} "
            f"| {m['higher']} | {m['equal']} | {m['lower']} |"
        )
    lines.extend(
        [
            "",
            "## Format and verification",
            "",
            (
                "All 70 lineups played 13 sets of fresh deals with four seat rotations apiece. "
                "The 3,640 full games each used 13 hands (7 → 1 → 7). Each player entered 1,820 "
                "games. Tied winners split credit equally. Total points break exact ties in credit, "
                "then model ID. The approximate 95% intervals group rotations by deal set, with 455 "
                "sets per player and 195 per pair. Intervals are unadjusted for multiple comparisons. "
                "Both deals and opponents changed since the first Champions tournament."
            ),
            "",
            (
                "[Schedule](phase9-elite-champions-protocol.md) · [Previous leagues](phase9-leagues.md) · "
                "[Scores](phase9-elite-champions.jsonl) · [Results](phase9-elite-champions.json)"
            ),
            "",
            "```sh",
            "python3.12 -m wizard_ai.phase9_champions",
            "out=$(mktemp -d)",
            'python3.12 -m wizard_ai.phase9_leagues elite-champions --out "$out/replay.jsonl"',
            'cmp "$out/replay.jsonl" reports/phase9-elite-champions.jsonl',
            "```",
        ]
    )
    return "\n".join(lines) + "\n"


def outputs(root=REPORTS):
    prior = json.loads((root / "phase9-leagues.json").read_text())
    elite = evaluate(
        "elite", open_board(root), (root / "phase9-elite.jsonl").read_text().splitlines()
    )
    if elite != prior["elite"]:
        raise ValueError("Elite qualification differs from the published standings")
    lines = (root / f"phase9-{LEAGUE}.jsonl").read_text().splitlines()
    result = evaluate(LEAGUE, elite, lines)
    result["bid_play_matchups"] = matchups(lines, result)
    return {
        f"phase9-{LEAGUE}.md": render(result, elite, prior["champions"]),
        f"phase9-{LEAGUE}.json": json.dumps(result, ensure_ascii=False, indent=2) + "\n",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    for name, data in outputs().items():
        path = REPORTS / name
        if args.write:
            path.write_text(data)
        elif path.read_text() != data:
            raise ValueError(f"Mismatch in {path}")
    print("Verified Elite qualifiers, standings and all seven Bid + Play matchups.")


if __name__ == "__main__":
    main()
