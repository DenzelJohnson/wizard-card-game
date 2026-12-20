"""Reconstruct the Phase 7 leaderboard from completed, seat-rotated games."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .challenge import paired
from .elite import CHAMPION
from .panel import CANDIDATES
from .phase7 import PLAYER, RIVALS, report, trio
from .research import load, validate
from .tournament import Match, lineups


def recheck(direct):
    # Recompute every shared-table credit from the published seed and scores.
    start = direct["start"]
    blocks = []
    for i, (seed, a, b, c, rotations) in enumerate(direct["scores"]):
        if seed != start + i or (a, b, c) != trio(start, i) or len(rotations) != 4:
            raise ValueError("unmatched deal or rivals")
        names = (PLAYER, a, b, c)
        block = []
        for players, scores in zip(lineups(names, seed), rotations):
            block.append(Match(players, tuple(scores[names.index(n)] for n in players), ()))
        blocks.append(block)
    if report(blocks, start) != direct:
        raise ValueError("the published results disagree with the four-seat scores")


def gap(row):
    lo, hi = row["ci95"]
    return f"{100 * row['gap']:+.2f} [{100 * lo:+.2f}, {100 * hi:+.2f}]"


def mode(name):
    if name == "random":
        return "Benchmark"
    if name == "classic-easy":
        return "Easy"
    if name in {
        "classic-medium",
        "basic",
        "intermediate",
        "advanced",
        "statistical",
    } or name.startswith("stat-"):
        return "Medium"
    return "Hard"


def render(root):
    panel = json.loads((root / "phase7-panel.json").read_text())
    if panel["config"]["budgets"] != CANDIDATES or any(
        r["games"] != 800 for r in panel["standings"]
    ):
        raise ValueError("invalid browser panel")
    direct = json.loads((root / "phase7-direct.json").read_text())
    recheck(direct)
    fields = load(root / "phase7")
    validate(fields, "adaptive", 105)
    group = [PLAYER, "ensemble", CHAMPION]
    if set(fields) != set(group):
        raise ValueError("invalid comparison group")
    total = (
        direct["games"]
        + panel["games"]
        + sum(p["games"] for r in fields.values() for p in r["panels"].values())
    )
    evidence = direct["rivals"]
    positive = sum(p["gap"] > 0 for p in evidence)
    lower = sum(p["ci95"][0] > 0 for p in evidence)
    upper = sum(p["ci95"][1] < 0 for p in evidence)
    lines = [
        "# Phase 7 · Opponent-Adaptive",
        "",
        "Opponent-Adaptive estimates each rival’s playing style using completed bids and tricks. At each new hand it chooses between Adaptive Ensemble and League Hybrid Mathematical/DQN. See the [training guide](../training/OPPONENT.md) and [classifier validation](phase7-training.json).",
        "",
        f"The three experiments contain {total:,} verified four-player games. Tied winners divide one unit of first-place credit. Gaps and paired 95% intervals are in percentage points, grouping all four rotations by deal. These are pointwise intervals across many comparisons. A positive estimate alone does not establish a reliable advantage.",
        "",
        "## Fresh comparisons",
        "",
        "The first three rows replace only the tested player against identical rivals. Each field uses 105 fresh deals with four seat rotations. The last row compares both challengers on the same schedule against the incumbent and two elite rivals. The incumbent column in that row shows its share when playing Opponent-Adaptive. Each link includes the complete per-deal results.",
        "",
        "| Field | [Opponent-Adaptive](phase7/opponent-adaptive.json) | [Adaptive Ensemble](phase7/ensemble.json) | [League Hybrid DQN](phase7/league-hybrid-dqn.json) | Adaptive minus Ensemble | Adaptive minus League Hybrid DQN |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for f in ("fixed", "elite", "mixed", "direct"):
        a, b = [fields[n]["panels"][f] for n in group[:2]]
        c = a["incumbent_share"] if f == "direct" else fields[CHAMPION]["panels"][f]["win_share"]
        lines.append(
            f"| {f.title()} | {a['win_share']:.2%} | {b['win_share']:.2%} | {c:.2%} | {gap(paired(a['blocks'], b['blocks']))} | {gap(a)} |"
        )
    lines += [
        "",
        "## Browser rankings",
        "",
        "The dropdown uses the [historical fixed schedule](phase7-panel.json). Every browser policy played the same 200 deals in four seats against Intermediate, Advanced and Statistical. Medium keeps its original menu order. Hard is ordered by first-place share. Higher rank here need not predict better play against elite opponents.",
        "",
        "| Rank | Model ID | Mode | First-place share | Average points | Exact bids |",
        "|---:|---|---|---:|---:|---:|",
    ]
    previous = None
    for i, r in enumerate(panel["standings"], 1):
        if r["win_share"] != previous:
            rank = i
            previous = r["win_share"]
        lines.append(
            f"| {rank} | `{r['name']}` | {mode(r['name'])} | {r['win_share']:.2%} | {r['mean_score']:.2f} | {r['bid_accuracy']:.2%} |"
        )
    lines += [
        "",
        "## Direct games against the full roster",
        "",
        f"Opponent-Adaptive earned {direct['win_share']:.2%} of first-place credit across {direct['games']:,} games. It had higher credit than {positive} of {len(RIVALS)} rivals in shared games. The interval cleared zero in its favor against {lower} rivals and in the other direction against {upper}. These comparisons include all prior browser and research policies.",
        "",
        "Every rival appeared in 60 independently dealt matches rotated through four seats, for 240 shared games. Each game appears in three rows. The two other opponents vary, so compare the two shares within a row. Ahead, tied and behind count final score comparisons between the two players. The [raw scores](phase7-direct.json) store each seed, three rival IDs and four score vectors in challenger-then-rivals order.",
        "",
        "| Rival | Opponent-Adaptive | Rival share | Gap [95% interval] | Ahead / tied / behind |",
        "|---|---:|---:|---:|---:|",
    ]
    for row in sorted(evidence, key=lambda r: r["gap"]):
        lines.append(
            f"| `{row['name']}` | {row['player_share']:.2%} | {row['rival_share']:.2%} | {gap(row)} | {row['ahead']} / {row['tied']} / {row['behind']} |"
        )
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path("reports"))
    args = parser.parse_args()
    print(render(args.root), end="")
