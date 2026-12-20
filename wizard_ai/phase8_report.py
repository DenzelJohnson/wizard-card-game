"""Audit the frozen selector experiment and regenerate its Markdown report."""

from __future__ import annotations

import argparse
import hashlib
import json
from math import sqrt
from pathlib import Path
from statistics import mean, variance

from .challenge import PANELS, paired, share
from .elite import CHAMPION, ROOT
from .phase7_report import gap
from .phase8_table import BLOCKS, PLAYER, PREVIOUS, START, TABLE
from .research import load, validate
from .tournament import Match

FIELDS = PANELS[:-1]
NAMES = {
    PLAYER: "Move Selector",
    PREVIOUS: "Opponent-Adaptive",
    "ensemble": "Adaptive Ensemble",
    CHAMPION: "League Hybrid Mathematical/DQN",
    "ensemble-bid": "Ensemble bids, hybrid plays",
    "hybrid-bid": "Hybrid bids, ensemble plays",
}


def compare(player, other):
    """Stratified paired difference. Each field has independent deal seeds."""
    gaps = []
    for field in FIELDS:
        a, b = player[field]["blocks"], other[field]["blocks"]
        if len(a) != len(b) or len(a) < 2:
            raise ValueError("unmatched rotations")
        gaps.append([x - y for x, y in zip(a, b)])
    mu = mean(map(mean, gaps))
    width = 1.96 * sqrt(sum(variance(d) / len(d) for d in gaps)) / len(gaps)
    return {"gap": mu, "ci95": [mu - width, mu + width]}


def criteria(primary, direct, fixed, elite):
    return {
        "Primary lower bound above zero": primary["ci95"][0] > 0,
        "Direct lower bound above zero": direct["ci95"][0] > 0,
        "Fixed gap against hybrid at least −3 points": fixed["gap"] >= -0.03,
        "Elite gap against ensemble at least −3 points": elite["gap"] >= -0.03,
    }


def four_way(raw):
    if (
        raw["seed"] != START
        or raw["samples"] != 64
        or tuple(raw["players"]) != TABLE
        or raw["games"] != 4 * BLOCKS
        or len(raw["scores"]) != BLOCKS
    ):
        raise ValueError("incorrect four-way configuration")
    shares = {name: [] for name in TABLE}
    for scores in raw["scores"]:
        if len(scores) != 4 or any(
            len(row) != 4 or any(type(x) is not int or x % 10 for x in row) for row in scores
        ):
            raise ValueError("expected four complete score rows")
        games = [Match(TABLE, tuple(row), ()) for row in scores]
        for name in TABLE:
            shares[name].append(share(games, name))
    return shares


def audit_fit(fit, weights):
    manifest = fit["shards"]
    if (
        hashlib.sha256(weights).hexdigest() != fit["sha256"]
        or fit["selected"] != json.loads(weights)["kind"]
        or fit["selected"] != max(fit["validation"], key=fit["validation"].get)
        or fit["games"] != [6144, 1024, 1024]
        or [s["start"] for s in manifest] != list(range(9100000, 9108192, 2048))
        or any(s["games"] != 2048 or s["samples"] != 64 or s["width"] != 97 for s in manifest)
        or sum(fit["rows"]) != sum(s["rows"] for s in manifest)
        or fit["rows"][2] != sum(v["decisions"] for v in fit["holdout"]["by_phase"].values())
    ):
        raise ValueError("incorrect training manifest or weights")


def render(root):
    reports = load(root / "phase8")
    if reports.keys() != NAMES.keys() or any(r["samples"] != 64 for r in reports.values()):
        raise ValueError("need all six policies at 64 samples")
    validate(reports, "decisions", 105)
    fit = json.loads((root / "phase8-training.json").read_text())
    audit_fit(fit, (ROOT / "research/weights/selector.json").read_bytes())
    raw = json.loads((root / "phase8-table.json").read_text())
    table = four_way(raw)
    fields = {name: r["panels"] for name, r in reports.items()}
    games = sum(p["games"] for panels in fields.values() for p in panels.values())
    player = fields[PLAYER]
    primary = compare(player, fields[PREVIOUS])
    direct = player["direct"]
    elite = paired(player["elite"]["blocks"], fields["ensemble"]["elite"]["blocks"])
    checks = criteria(primary, direct, player["fixed"], elite)
    verdict = "Qualifies for independent confirmation" if all(checks.values()) else "No promotion"
    lines = [
        "# Phase 8 · Choosing an expert for each move",
        "",
        (
            f"**{verdict}.** The selector changed first-place share by **{gap(primary)}** "
            "percentage points against Phase 7 across the three matched fields. "
            f"Its same-table gap against League Hybrid Mathematical/DQN was **{gap(direct)}** points."
        ),
        "",
        (
            f"The [protocol](phase8-protocol.md) preceded tournament scoring. The {games:,} scheduled "
            f"games and {raw['games']:,} additional four-way games used four seats and the full "
            "7 → 1 → 7 format. The verifier checked every replay. Tied winners divide one unit of "
            "first-place credit equally. These results cover simulated opponents only."
        ),
        "",
        "## Changing one player at a time",
        "",
        (
            "Each field uses 105 independent deals with four rotations per deal. The same opponents, "
            "seats and deals are used for each replacement. Fixed uses three benchmarks, elite cycles "
            "through seven strong rivals and mixed combines skill levels. The mean weights each field "
            "equally. The last column shows the selector’s lead over each alternative in percentage "
            "points. Brackets give 95% intervals using paired deals and independent field variances."
        ),
        "",
        "| Player | Fixed | Elite | Mixed | Mean | Selector minus player |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    averages = {k: mean(p[f]["win_share"] for f in FIELDS) for k, p in fields.items()}
    for k in sorted(fields, key=averages.get, reverse=True):
        shares = " | ".join(f"{fields[k][f]['win_share']:.2%}" for f in FIELDS)
        diff = "—" if k == PLAYER else gap(compare(player, fields[k]))
        lines.append(f"| [{NAMES[k]}](phase8/{k}.json) | {shares} | {averages[k]:.2%} | {diff} |")
    ahead, tied, behind = direct["ahead_tie_behind"]
    lines += [
        "",
        (
            "Both split players use their bidding expert for trump. Each expert has its original "
            "64-sample budget. The selector evaluates both experts, so its search costs more per decision."
        ),
        "",
        "## Direct games and decision rule",
        "",
        (
            f"With two other elite opponents at the table, the selector earned {direct['win_share']:.2%} "
            f"of first-place credit and the hybrid earned {direct['incumbent_share']:.2%}. "
            f"The selector finished ahead of the hybrid {ahead} times, tied it {tied} times and "
            f"finished behind {behind} times. The direct interval uses the two players’ credit on "
            "the same deals."
        ),
        "",
        "| Requirement for confirmation | Estimate and 95% interval (points) | Result |",
        "|---|---:|---|",
    ]
    for (name, passed), value in zip(checks.items(), [primary, direct, player["fixed"], elite]):
        lines.append(f"| {name} | {gap(value)} | {'Pass' if passed else 'Fail'} |")
    lines += [
        "",
        "## Four players at one table",
        "",
        (
            f"This extra check uses {BLOCKS} fresh deals starting at {START}, each played four ways. "
            "It has no role in selection. Scores are saved in [player order](phase8-table.json) for "
            "every rotation. All secondary intervals are pointwise and exploratory."
        ),
        "",
        "| Player | First-place share | Selector minus player (points) |",
        "|---|---:|---:|",
    ]
    for name in sorted(TABLE, key=lambda k: mean(table[k]), reverse=True):
        diff = "—" if name == PLAYER else gap(paired(table[PLAYER], table[name]))
        lines.append(f"| {NAMES[name]} | {mean(table[name]):.2%} | {diff} |")
    holdout = fit["holdout"]
    total = sum(fit["rows"])
    verified = sum(s["checks"] for s in fit["shards"])
    train, dev, test = fit["rows"]
    examples = total + sum(s["agreeing"] for s in fit["shards"])
    lines += [
        "",
        "## What the selector learned",
        "",
        (
            f"The experts disagreed on {total:,} of {examples:,} observed decisions "
            f"({total / examples:.1%}) in 8,192 separate data-generation games. "
            f"The original move matched a proposal {verified:,} times. In every such case the replay "
            "reproduced the original hand score. The split by game yielded "
            f"{train:,} training examples, {dev:,} for validation and {test:,} held out. "
            f"Validation chose `{fit['selected']}`. The selector used the hybrid’s proposal in "
            f"{holdout['hybrid_rate']:.1%} of held-out disagreements."
        ),
        "",
        "| Decision | Disagreements | Hybrid chosen |",
        "|---|---:|---:|",
    ]
    for phase, row in holdout["by_phase"].items():
        lines.append(f"| {phase.title()} | {row['decisions']:,} | {row['hybrid_rate']:.1%} |")
    lines += [
        "",
        (
            "The trump sample is small because the observed player must be the dealer, "
            "a Wizard must turn up and the experts must disagree. These rates describe which "
            "move the model picked. They do not measure accuracy."
        ),
        "",
        "### One-decision forecasts on the held-out matches",
        "",
        (
            "Values below are scaled forecast units per disagreement. Positive values favor the "
            "selector. The 95% intervals keep all decisions from a match together. They cannot "
            "be converted directly to win percentages."
        ),
        "",
        "| Alternative | Selector minus alternative |",
        "|---|---:|",
    ]
    for k, label in NAMES.items():
        if k == PLAYER:
            continue
        value = holdout["policies"][k]["selector_minus_policy"]
        lo, hi = value["ci95"]
        lines.append(f"| {label} | {value['gap']:+.3f} [{lo:+.3f}, {hi:+.3f}] |")
    lines += [
        "",
        (
            "The label estimates how changing one decision affects first-place credit after finishing "
            "the hand with fixed continuation policies. A sequence of selector decisions can lead to "
            "different positions, and its simulated opponents can behave differently in the tournament. "
            "Only the full games above measure actual first-place share."
        ),
        "",
        (
            "[Training details and reproduction](../training/SELECTOR.md) · "
            "[Validation and holdout results](phase8-training.json) · [Frozen model](../research/weights/selector.json)"
        ),
    ]
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT / "reports")
    args = parser.parse_args()
    print(render(args.root), end="")


if __name__ == "__main__":
    main()
