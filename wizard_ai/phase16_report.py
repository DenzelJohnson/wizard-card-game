"""Recompute the four Phase 16 fields from the archived scores, in qualification order."""

from __future__ import annotations

import argparse
import json
from collections import Counter, defaultdict
from contextlib import contextmanager
from itertools import combinations, groupby
from math import comb, sqrt
from pathlib import Path
from statistics import NormalDist, mean
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
from zipfile import Path as Archive

from .phase16 import CONFIG, NAMES, ROOT, STYLES, credits, records, roster

REPORTS = ROOT / "reports"
ORDER = ("open", "elite", "champions", "gauntlet")
NEXT = {"open": 16, "elite": 8}
TITLES = {"open": "Open", "elite": "Elite", "champions": "Champions", "gauntlet": "Gauntlet"}
# Prefixes of full cycles with equal counts for every model. These are
# subsets of the main run, not additional games.
EARLY = {"open": 236, "elite": 450, "champions": 455, "gauntlet": 250}


@contextmanager
def sheets(path):
    if path.is_file():
        with ZipFile(path) as archive:
            yield Archive(archive)
    else:
        yield path


def pack(root, path):
    """Save an exact copy of the score bytes and their individual receipts."""
    with ZipFile(path, "w") as archive:
        for field, (_, shards, _, _) in CONFIG.items():
            for i in range(shards):
                for ext in ("bin", "json"):
                    name = f"{field}-{i:03}.{ext}"
                    archive.writestr(ZipInfo(name), (root / name).read_bytes(), ZIP_DEFLATED)


def totals():
    # [games, twelfths of first-place credit, points]
    return defaultdict(lambda: [0, 0, 0])


def add(board, name, games, units, points):
    row = board[name]
    row[0] += games
    row[1] += units
    row[2] += points


def combine(boards):
    merged = totals()
    for board in boards:
        for name, values in board.items():
            add(merged, name, *values)
    return merged


def rank(board):
    if len({x[0] for x in board.values()}) != 1:
        raise ValueError("Incomplete ranking")
    return sorted(board, key=lambda n: (-board[n][1], -board[n][2], n))


def stability(boards, top):
    orders = [rank(b) for b in boards]
    places = [{p: i + 1 for i, p in enumerate(order)} for order in orders]
    n = len(orders[0])
    correlations, overlap, same = [], [], []
    for i, j in combinations(range(len(boards)), 2):
        d2 = sum((r - places[j][p]) ** 2 for p, r in places[i].items())
        correlations.append(1 - 6 * d2 / (n * (n * n - 1)))
        overlap.append(len(set(orders[i][:top]) & set(orders[j][:top])))
        same.append(orders[i][0] == orders[j][0])
    return {
        "games": boards[0][orders[0][0]][0],
        "runs": len(orders),
        "top": top,
        "rho": mean(correlations),
        "same_leader": mean(same),
        "common": mean(overlap),
        "orders": orders,
    }


def interval(gap, se, z=1.95996398454):
    return [gap - z * se, gap + z * se]


def compare(root, field, qualifiers=None):
    n, shards, size, _ = CONFIG[field]
    players = roster(field, qualifiers)
    gauntlet = field == "gauntlet"
    # Per deal, x is first-place credit across four rotations in units of 1/48.
    # Pair moments include only common deals. Zero covariance for disjoint tables.
    squares = defaultdict(int)
    moments = defaultdict(lambda: [0, 0, 0, 0, 0, 0])
    style_rows = defaultdict(lambda: [0, 0, 0, 0])
    pieces, prefixes = [], []
    for shard in range(shards):
        board, early = totals(), totals()
        tables = records(root, field, shard, qualifiers)
        for group_no, (seed, group) in enumerate(groupby(tables, key=lambda r: r[0])):
            samples = {}
            for _, names, games in group:
                earned = list(zip(*(credits(game) for game in games)))
                for i, p in enumerate(names[:1] if gauntlet else names):
                    units = sum(earned[i])
                    scores = [game[i] for game in games]
                    samples[p] = (units, scores)
                    add(board, p, 4, units, sum(scores))
                    squares[p] += units * units
                    if group_no < EARLY[field] * (1 if gauntlet else n // 4):
                        add(early, p, 4, units, sum(scores))
                    if gauntlet:
                        style = names[1].split(":")[0]
                        rec = style_rows[p, style]
                        rec[0] += 4
                        rec[1] += units
                        rec[2] += sum(g[0] > g[1] for g in games)
                        rec[3] += sum(g[0] == g[1] for g in games)
            if len(samples) != (n if gauntlet else 4):
                raise ValueError(f"Bad group for {field} at seed {seed}")
            for a, b in combinations(sorted(samples), 2):
                x, points_a = samples[a]
                y, points_b = samples[b]
                pair = moments[a, b]
                pair[0] += 1
                pair[1] += x
                pair[2] += y
                pair[3] += x * y
                if not gauntlet:
                    for left, right in zip(points_a, points_b):
                        pair[4] += left > right
                        pair[5] += left == right
        for table, length in ((board, size), (early, EARLY[field])):
            if set(table) != set(players) or any(v[0] != length * 4 for v in table.values()):
                raise ValueError("Incorrect game counts")
        pieces.append(board)
        prefixes.append(early)

    width = shards // 10
    batches = [combine(pieces[i : i + width]) for i in range(0, shards, width)]
    halves = [combine(batches[:5]), combine(batches[5:])]
    top = NEXT.get(field, 3)
    comparisons = [stability(s, top) for s in (prefixes, batches, halves)]
    if not gauntlet:
        for p in pieces:
            if sum(r[1] for r in p.values()) != size * n * 12:
                raise ValueError("First-place credit lost")
    full = combine(batches)
    order = rank(full)
    count = size * shards
    cumulative = [combine(batches[:i]) for i in range(1, 11)]
    means = {p: full[p][1] / count for p in players}
    ss = {p: squares[p] - count * means[p] ** 2 for p in players}
    scale = 1 / (48 * sqrt(count * (count - 1)))
    z = NormalDist().inv_cdf(1 - 0.025 / comb(n, 2))
    pairs = []
    ahead = defaultdict(int)
    behind = defaultdict(int)
    for a, b in combinations(order, 2):
        f, g = sorted([a, b])
        shared, x, y, xy, higher, equal = moments[f, g]
        cross = xy - x * means[g] - y * means[f] + shared * means[f] * means[g]
        se = sqrt(max(0, ss[f] + ss[g] - 2 * cross)) * scale
        gap = (means[a] - means[b]) / 48
        simultaneous = interval(gap, se, z)
        if simultaneous[0] > 0:
            ahead[a] += 1
            behind[b] += 1
        row = {"a": a, "b": b, "gap": gap, "ci95": interval(gap, se), "simultaneous": simultaneous}
        if not gauntlet:
            if a == g:
                x, y, higher = y, x, shared * 4 - higher - equal
            row.update(
                shared_games=shared * 4,
                first_a=x / (48 * shared),
                first_b=y / (48 * shared),
                higher=higher,
                equal=equal,
            )
        pairs.append(row)
    rows = []
    for r, p in enumerate(order, 1):
        share = means[p] / 48
        row = {
            "rank": r,
            "name": p,
            "label": NAMES[p],
            "games": 4 * count,
            "credit12": full[p][1],
            "points": full[p][2],
            "first": share,
            "mean": full[p][2] / (4 * count),
            "ci95": interval(share, sqrt(max(0, ss[p])) * scale),
            "rank_range": [1 + behind[p], n - ahead[p]],
            "batches": [rank(batch).index(p) + 1 for batch in batches],
            "halves": [rank(half).index(p) + 1 for half in halves],
            "cumulative": [rank(batch).index(p) + 1 for batch in cumulative],
            "shares": [batch[p][1] / (12 * batch[p][0]) for batch in cumulative],
        }
        if gauntlet:
            row["styles"] = {}
            for s in STYLES:
                total, units, higher, equal = style_rows[p, s]
                row["styles"][s] = {
                    "games": total,
                    "first": units / (12 * total),
                    "higher": higher,
                    "equal": equal,
                    "lower": total - higher - equal,
                }
            row["higher"] = sum(x["higher"] for x in row["styles"].values())
        rows.append(row)
    return {
        "standings": rows,
        "stability": comparisons,
        "pairs": pairs,
        "games": 4 * count * n if gauntlet else count * n,
        "z": z,
    }


def compute(root):
    boards, qualifiers = {}, None
    for field in ORDER:
        boards[field] = board = compare(root, field, qualifiers)
        print(field, board["games"], "games tallied", flush=True)
        if field in NEXT:
            qualifiers = [r["name"] for r in board["standings"][: NEXT[field]]]
        else:
            qualifiers = None
    return boards


def gap_text(bounds):
    return f"{100 * bounds[0]:+.2f} to {100 * bounds[1]:+.2f}"


def render(boards):
    lines = [
        "# Phase 16 · How stable are the rankings?",
        "",
        (
            "The Open top 16 entered Elite. The Elite top eight entered Champions. "
            "Gauntlet entrants played the same opponents on the same deals. Each game "
            "covered 13 hands. Tied winners split first place equally."
        ),
        "",
        (
            "[Interactive results](phase16.html) · [Full statistics](phase16.json) · "
            "[Score sheets](phase16-scores.zip) · [Frozen plan](phase16-protocol.md)"
        ),
        "",
        "## Results",
        "",
        "| Field | Full games | Games each | First | Second | Lead (pp) | Simultaneous 95% interval (pp) |",
        "|---|---:|---:|---|---|---:|---:|",
    ]
    for field, data in boards.items():
        a, b = data["standings"][:2]
        gap = data["pairs"][0]
        lines.append(
            f"| [{TITLES[field]}](#{field}) | {data['games']:,} | {a['games']:,} | "
            f"{a['label']} ({a['first']:.2%}) | {b['label']} ({b['first']:.2%}) | "
            f"{100 * gap['gap']:.2f} | {gap_text(gap['simultaneous'])} |"
        )
    lines.extend(
        [
            "",
            "## Independent repeats",
            "",
            (
                "Each row compares every pair of disjoint runs of the same length. "
                "The three rows per field reuse the underlying games at different scales. "
                "At the largest scale there are only two halves, so leader agreement is one observation. "
                "Spearman correlation measures how similarly the whole field ranks, from −1 (reverse) "
                "to 1 (identical). The last column is the average number of names in both top groups."
            ),
            "",
            "| Field | Games each per run | Runs | Mean rank correlation | Same winner | Top group in common |",
            "|---|---:|---:|---:|---:|---:|",
        ]
    )
    for field, data in boards.items():
        for s in data["stability"]:
            lines.append(
                f"| {TITLES[field]} | {s['games']:,} | {s['runs']} | "
                f"{s['rho']:.3f} | {s['same_leader']:.1%} | {s['common']:.2f} of {s['top']} |"
            )
    lines.extend(["", "## Qualification and repeatability", ""])
    for field, data in boards.items():
        batches, halves = data["stability"][1:]
        winners = Counter(NAMES[o[0]] for o in batches["orders"])
        left, right = halves["orders"]
        lines.append(
            f"* **{TITLES[field]}** — {NAMES[left[0]]} led the first half and "
            f"{NAMES[right[0]]} led the second. Wins across ten equal batches went to "
            + ", ".join(f"{p} ({k})" for p, k in winners.most_common())
            + "."
        )
        if field in NEXT:
            cutoff = NEXT[field]
            only_a = [NAMES[p] for p in left[:cutoff] if p not in right[:cutoff]]
            only_b = [NAMES[p] for p in right[:cutoff] if p not in left[:cutoff]]
            if only_a:
                lines.append(
                    f"  The first half alone would have advanced {', '.join(only_a)} "
                    f"in place of {', '.join(only_b)} from the second half."
                )
            else:
                lines.append("  Both halves selected the same qualifiers.")
    lines.extend(
        [
            "",
            "## How to read the tables",
            "",
            (
                "First-place share is a fraction of all games. The two half ranks use independent deals. "
                "Batch wins count leads in ten separate runs. The rank interval gives the range left "
                "after accounting for uncertainty in all pairwise gaps within that field. "
                "A tied share goes to the higher total score, then model ID."
            ),
            "",
            (
                "The model intervals are approximate, pointwise 95% intervals. "
                "For each pair, the calculation subtracts twice the covariance on shared tables, "
                "or matched deals for the Gauntlet, from the sum of the two variances. "
                "The unit is the entire four-rotation deal set. The lead intervals above and rank "
                "bounds use a Bonferroni adjustment across all pairs in that competition. "
                "These conservative bounds are conditional on the qualifiers and tested opponents. "
                "Short repeats in the three leagues use complete balanced cycles within each shard. "
                "Every comparison is simulated."
            ),
            "",
        ]
    )
    for field, data in boards.items():
        lines.extend(
            [
                f"## {TITLES[field]}",
                "",
                "| Rank | Player | First-place share | 95% interval | Mean score | Half ranks | Batch wins | Rank interval |",
                "|---:|---|---:|---:|---:|---:|---:|---:|",
            ]
        )
        for row in data["standings"]:
            lo, hi = row["ci95"]
            a, b = row["halves"]
            left, right = row["rank_range"]
            lines.append(
                f"| {row['rank']} | {row['label']} | {row['first']:.2%} | "
                f"{max(0, lo):.2%}–{min(1, hi):.2%} | {row['mean']:.2f} | {a} / {b} | "
                f"{row['batches'].count(1)} | {left}–{right} |"
            )
        lines.append("")
    lines.extend(
        [
            "## Outscoring the targeted opponent",
            "",
            (
                "The first percentage measures how often the model scored strictly higher than "
                "the designated personality. First-place share measures how often it won the table. "
                "Each row selects the highest observed outscore rate for that style."
            ),
            "",
            "| Target | Best outscore rate | Player | Games | First-place share |",
            "|---|---:|---|---:|---:|",
        ]
    )
    entries = boards["gauntlet"]["standings"]
    for style in STYLES:
        best = max(entries, key=lambda r: r["styles"][style]["higher"])
        stats = best["styles"][style]
        lines.append(
            f"| {style.title()} | {stats['higher'] / stats['games']:.2%} | {best['label']} "
            f"| {stats['games']:,} | {stats['first']:.2%} |"
        )
    lines.extend(
        [
            "",
            "## Reproduce",
            "",
            (
                "From the repository root with Python 3.12, run "
                "`python3.12 -m wizard_ai.phase16_report` to recount the archived scores. "
                "Use `python3.12 -m wizard_ai.phase16_verify reports/phase16-scores.zip` "
                "with Node 24.24.0 x64 to replay a predetermined table from each shard through the original Python simulator. "
                "The manual workflow reproduces all four competitions. "
                "See the [protocol](phase16-protocol.md) for schedules and score encoding."
            ),
        ]
    )
    return "\n".join(lines) + "\n"


def outputs(boards):
    template = (ROOT / "research/phase16.html").read_text()
    data = json.dumps(boards, ensure_ascii=False, separators=(",", ":"))
    return {
        "phase16.json": json.dumps(boards, ensure_ascii=False, indent=2) + "\n",
        "phase16.md": render(boards),
        "phase16.html": template.replace("/*RESULTS*/ null", data.replace("<", r"\u003c")),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pack", type=Path, help="Save all downloaded shards and write reports")
    args = parser.parse_args()
    archive = REPORTS / "phase16-scores.zip"
    source = archive
    if args.pack:
        source = archive.with_suffix(".tmp")
        pack(args.pack, source)
    with sheets(source) as root:
        reports = outputs(compute(root))
    if args.pack:
        source.replace(archive)
    for name, content in reports.items():
        path = REPORTS / name
        if args.pack:
            path.write_text(content)
        elif path.read_text() != content:
            raise ValueError(f"Report mismatch in {name}")
    print("Verified standings, qualifications, intervals and stability comparisons.")


if __name__ == "__main__":
    main()
