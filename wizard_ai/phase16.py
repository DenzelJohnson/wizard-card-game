"""Frozen Phase 16 schedules, in-process Node workers and score-sheet checks."""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import tempfile
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from random import Random

from .amazo_league import FINAL
from .gauntlet import ROOT, STYLES
from .phase9 import BUDGETS
from .phase9_report import LABELS, credits

NAMES = {**LABELS, **FINAL}
# entrants, shards, deal blocks per entrant per shard, first seed
CONFIG = {
    "open": (60, 100, 250, 30_000_000),
    "gauntlet": (17, 100, 250, 31_000_000),
    "elite": (16, 10, 625, 32_000_000),
    "champions": (8, 10, 1250, 33_000_000),
}
# Translate modulo n-1, holding the last player fixed. Each nonzero cyclic
# distance appears three times. Every pair shares three tables per cycle.
BASES = {
    60: [
        [54, 17, 27, 2],
        [4, 37, 40, 21],
        [34, 27, 21, 29],
        [12, 53, 22, 8],
        [57, 3, 33, 2],
        [12, 16, 3, 50],
        [52, 43, 27, 4],
        [6, 26, 48, 47],
        [31, 19, 17, 46],
        [10, 5, 13, 28],
        [22, 3, 46, 35],
        [29, 23, 58, 32],
        [16, 36, 10, 58],
        [1, 58, 11, 39],
        [32, 40, 33, 59],
    ],
    16: [[9, 10, 5, 1], [11, 2, 14, 12], [0, 6, 8, 13], [3, 7, 4, 15]],
    8: [[0, 1, 2, 5], [4, 3, 6, 7]],
}


def cycle(n):
    for i in range(n - 1):
        for row in BASES[n]:
            yield [(x + i) % (n - 1) if x < n - 1 else x for x in row]


def roster(field, qualifiers=None):
    if field in ("open", "gauntlet"):
        return sorted(NAMES if field == "open" else FINAL)
    n = CONFIG[field][0]
    if (
        not qualifiers
        or len(set(qualifiers)) != n
        or len(qualifiers) != n
        or set(qualifiers) - NAMES.keys()
    ):
        raise ValueError(f"Expected {n} distinct qualifiers")
    return list(qualifiers)


def schedule(field, shard, qualifiers=None):
    players = roster(field, qualifiers)
    n, shards, count, start = CONFIG[field]
    if not 0 <= shard < shards or n != len(players):
        raise ValueError("Invalid schedule")
    rand = Random(f"wizard16-{field}-{shard}")
    if field == "gauntlet":
        for i in range(shard * count, (shard + 1) * count):
            k, s = divmod(i, len(STYLES))
            style = STYLES[s]
            other = STYLES[(s + 1 + (k // 2) % (len(STYLES) - 1)) % len(STYLES)]
            rivals = [
                style + (":1" if k % 2 else ":0.55"),
                other + ":0.8",
                ("league-dqn", "league-ppo")[(k + k // 2) % 2],
            ]
            order = rand.sample(range(4), 4)
            for player in players:
                yield start + i, [player, *rivals], order
        return
    seed = start + shard * count * n // 4
    for _ in range(count // (n - 1)):
        rand.shuffle(players)
        for row in cycle(n):
            yield seed, [players[j] for j in row], rand.sample(range(4), 4)
            seed += 1
    for _ in range(count % (n - 1)):
        rand.shuffle(players)
        for j in range(0, n, 4):
            yield seed, players[j : j + 4], rand.sample(range(4), 4)
            seed += 1


def encode(data):
    return json.dumps(data, separators=(",", ":")).encode()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def simulate(tasks, workers):
    if workers < 1 or not tasks:
        raise ValueError("Need work and a positive worker count")
    with tempfile.TemporaryDirectory() as tmp:

        def worker(index):
            chunk = tasks[index::workers]
            job = Path(tmp) / f"{index}.json"
            out = job.with_suffix(".bin")
            job.write_bytes(encode({"tasks": chunk, "budgets": BUDGETS}))
            subprocess.run(
                ["node", "--experimental-strip-types", ROOT / "research/phase16.mjs", job, out],
                check=True,
            )
            raw = out.read_bytes()
            if len(raw) != 16 * len(chunk):
                raise ValueError("Truncated worker output")
            return raw

        with ThreadPoolExecutor(max_workers=workers) as pool:
            parts = list(pool.map(worker, range(workers)))
        return b"".join(
            parts[i % workers][16 * (i // workers) : 16 * (i // workers + 1)]
            for i in range(len(tasks))
        )


def run(root, field, shard, qualifiers, workers):
    jobs = list(schedule(field, shard, qualifiers))
    data = simulate(jobs, workers)
    root.mkdir(parents=True, exist_ok=True)
    path = root / f"{field}-{shard:03}.bin"
    meta = {"schedule": digest(encode(jobs)), "scores": digest(data), "games": len(jobs) * 4}
    path.write_bytes(data)
    path.with_suffix(".json").write_bytes(encode(meta))
    print(path, meta, flush=True)


def records(root, field, shard, qualifiers=None):
    jobs = list(schedule(field, shard, qualifiers))
    path = root / f"{field}-{shard:03}.bin"
    data = path.read_bytes()
    meta = json.loads((root / f"{field}-{shard:03}.json").read_bytes())
    expected = {"schedule": digest(encode(jobs)), "scores": digest(data), "games": len(jobs) * 4}
    if len(data) != len(jobs) * 16 or meta != expected:
        raise ValueError(f"Mismatched schedule or scores: {path}")
    scores = memoryview(data).cast("b")
    for i, (seed, names, _) in enumerate(jobs):
        games = [tuple(x * 10 for x in scores[j : j + 4]) for j in range(i * 16, i * 16 + 16, 4)]
        yield seed, names, games


def standings(root, field, qualifiers=None, shards=None):
    count, points, wins = Counter(), Counter(), Counter()
    players = roster(field, qualifiers)
    length = CONFIG[field][1] if shards is None else shards
    for shard in range(length):
        for _, names, games in records(root, field, shard, qualifiers):
            entrants = names[:1] if field == "gauntlet" else names
            for game in games:
                for name, score, credit in zip(entrants, game, credits(game)):
                    wins[name] += credit
                    points[name] += score
                    count[name] += 1
    if count != dict.fromkeys(players, length * CONFIG[field][2] * 4):
        raise ValueError("Unequal game totals")
    order = sorted(players, key=lambda x: (-wins[x], -points[x], x))
    return [
        {"name": p, "label": NAMES[p], "games": count[p], "credit12": wins[p], "points": points[p]}
        for p in order
    ]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("field", choices=CONFIG)
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--qualifiers", type=json.loads)
    parser.add_argument("--shard", type=int)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.shard is not None:
        run(args.root, args.field, args.shard, args.qualifiers, args.workers)
        return
    rows = standings(args.root, args.field, args.qualifiers)
    print(json.dumps(rows, indent=2))
    if args.output:
        size = {"open": 16, "elite": 8}[args.field]
        selected = [r["name"] for r in rows[:size]]
        with args.output.open("a") as out:
            print("qualifiers=" + encode(selected).decode(), file=out)


if __name__ == "__main__":
    main()
