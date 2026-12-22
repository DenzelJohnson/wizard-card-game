"""Frozen challenger and paired Katakuri control on the same two expanded fields."""

from __future__ import annotations

import argparse
import json
from itertools import combinations, permutations, product
from pathlib import Path
from random import Random

from .cell import SHARDS, receipt, stem
from .phase16 import STYLES, encode, simulate
from .summit import ANCHORS as OLD_ANCHORS
from .summit import FIELD as OLD_FIELD
from .summit import LABELS as OLD_LABELS

INCUMBENT = "cell-8"
FIELD = (*OLD_FIELD, INCUMBENT)
ANCHORS = (*OLD_ANCHORS, INCUMBENT)
LABELS = {**OLD_LABELS, INCUMBENT: "Katakuri"}
GAMES = {"gauntlet": 10560, "champions": 12320}
TARGETS = {"gauntlet": 70, "champions": 38}


def qualifies(units):
    return all(units[f] * 100 >= TARGETS[f] * GAMES[f] * 12 for f in GAMES)


def schedule(n, trial, shard):
    """Each half covers every combination equally, including all four additions."""
    if n < 9 or trial < 1 or shard not in range(SHARDS):
        raise ValueError("Invalid trial")
    half, part = divmod(shard, SHARDS // 2)
    tag = f"paired/{n}/{trial}/{half}"
    mixed = [
        ("gauntlet", (f"{a}:{level}", f"{b}:0.8", anchor))
        for (a, b), level, anchor in product(permutations(STYLES, 2), ("0.55", "1"), ANCHORS)
    ]
    elite = [("champions", trio) for trio in combinations(FIELD, 3)] * 7
    Random(f"{tag}/gauntlet").shuffle(mixed)
    Random(f"{tag}/champions").shuffle(elite)
    rows = mixed[part::10] + elite[part::10]
    Random(f"{tag}/order/{part}").shuffle(rows)
    start = 80_000_000 + (n - 9) * 100_000 + shard * 5000
    decks = Random(f"{tag}/deals/{part}").sample(range(start, start + 5000), len(rows))
    chairs = Random(f"{tag}/chairs/{part}")
    noise = Random(f"{tag}/decisions/{part}")
    for (field, trio), seed in zip(rows, decks, strict=True):
        order, stream = chairs.sample(range(4), 4), noise.getrandbits(32)
        # Only the focal policy changes. When Katakuri is already a rival,
        # the control game has two independent copies occupying distinct seats.
        yield field, (seed, [f"cell-{n}", *trio], order, stream), (
            seed, [INCUMBENT, *trio], order, stream
        )


def jobs(rows):
    return [job for _, challenger, control in rows for job in (challenger, control)]


def run(root, n, trial, shard, workers):
    tasks = jobs(schedule(n, trial, shard))
    data = simulate(tasks, workers)
    meta = {**receipt(n, shard, tasks, data), "trial": trial}
    root.mkdir(parents=True, exist_ok=True)
    path = root / stem(n, shard)
    with path.with_suffix(".bin").open("xb") as out:
        out.write(data)
    path.with_suffix(".json").write_bytes(encode(meta))
    print(meta, flush=True)


def records(root, n, trial, shard):
    rows = list(schedule(n, trial, shard))
    name = stem(n, shard)
    data = (root / (name + ".bin")).read_bytes()
    meta = json.loads((root / (name + ".json")).read_bytes())
    if meta != {**receipt(n, shard, jobs(rows), data), "trial": trial}:
        raise ValueError("Trial, schedule or score digest mismatch")
    values = memoryview(data).cast("b")

    def block(offset):
        return [tuple(x * 10 for x in values[j : j + 4]) for j in range(offset, offset + 16, 4)]

    for i, (field, challenger, control) in enumerate(rows):
        yield field, challenger, control, block(i * 32), block(i * 32 + 16)


def samples(n, trial, shard):
    rows = list(schedule(n, trial, shard))
    picker = Random(f"paired/replay/{n}/{trial}/{shard}")
    return [picker.choice([row for row in rows if row[0] == f]) for f in GAMES]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("candidate", type=int)
    parser.add_argument("trial", type=int)
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--shard", type=int, required=True)
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()
    run(args.root, args.candidate, args.trial, args.shard, args.workers)
