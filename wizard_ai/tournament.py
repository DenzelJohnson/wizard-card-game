"""Play every four-player lineup on matched deals with balanced seating."""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass, field
from functools import partial
from itertools import combinations
from math import sqrt
from pathlib import Path
from random import Random
from statistics import mean, stdev
from typing import Any, Iterable, Iterator, Mapping, NamedTuple, Sequence

from .opponents import Factory, benchmarks
from .rules import HAND_SIZES
from .simulator import SEATS, Simulation
from .validation import verify


class Match(NamedTuple):
    players: tuple[str, ...]
    scores: tuple[int, ...]
    hits: tuple[tuple[int, ...], ...]  # exact bids by seat, then hand sizes 1 to 7


def lineups(names: Sequence[str], seed: int) -> Iterator[tuple[str, ...]]:
    """Vary relative order between seeds. Rotate each table through all four seats."""
    if len(names) < 4 or len(set(names)) != len(names):
        raise ValueError("select at least four distinct opponents")
    rng = Random(f"order-{seed}")
    for group in combinations(sorted(names), 4):
        order = tuple(rng.sample(group, 4))
        for index in SEATS:
            yield order[index:] + order[:index]


def play_block(seed: int, factories: Mapping[str, Factory]) -> list[Match]:
    """Each policy instance gets its own random stream, separate from the deck."""
    games = []
    for index, names in enumerate(lineups(tuple(factories), seed)):
        policies = [factories[name](Random(f"policy-{seed}-{index}-{name}")) for name in names]
        result = Simulation(seed=seed).run(policies)
        verify(result, seed)
        hits = [[0] * 7 for _ in SEATS]
        for size, hand in zip(HAND_SIZES, result.hands):
            for seat in SEATS:
                hits[seat][size - 1] += hand.bids[seat] == hand.tricks_won[seat]
        games.append(Match(names, result.scores, tuple(tuple(h) for h in hits)))
    return games


@dataclass
class _Stats:
    games: int = 0
    outright: int = 0
    shared: int = 0
    credit: float = 0
    score: int = 0
    ranks: float = 0
    hits: list[int] = field(default_factory=lambda: [0] * 7)

    def add(self, score: int, rank: float, credit: float, hits: Sequence[int]) -> None:
        self.games += 1
        self.outright += credit == 1
        self.shared += 0 < credit < 1
        self.credit += credit
        self.score += score
        self.ranks += rank
        for i, n in enumerate(hits):
            self.hits[i] += n

    def row(self, name: str) -> dict[str, Any]:
        return {
            "name": name,
            "games": self.games,
            "outright": self.outright,
            "shared": self.shared,
            "win_share": self.credit / self.games,
            "mean_score": self.score / self.games,
            "mean_rank": self.ranks / self.games,
            "bid_accuracy": sum(self.hits) / (self.games * len(HAND_SIZES)),
            "accuracy_by_size": [
                hits / (self.games * HAND_SIZES.count(i)) for i, hits in enumerate(self.hits, 1)
            ],
        }


def _interval(values: Sequence[float], lower: float = 0) -> list[float] | None:
    """Normal approximation over independent seeds, never over correlated rotations."""
    if len(values) < 2:
        return None
    center = mean(values)
    width = 1.96 * stdev(values) / sqrt(len(values))
    return [max(lower, center - width), min(1.0, center + width)]


def _standings(stats: Mapping[str, _Stats]) -> list[dict[str, Any]]:
    rows = [t.row(name) for name, t in stats.items()]
    return sorted(rows, key=lambda row: (-row["win_share"], -row["mean_score"], row["name"]))


def summarize(blocks: Iterable[list[Match]]) -> dict[str, Any]:
    """One block per independent deal seed. All blocks must use the same schedule design."""
    overall: dict[str, _Stats] = defaultdict(_Stats)
    tables: dict[tuple[str, ...], dict[str, _Stats]] = defaultdict(lambda: defaultdict(_Stats))
    shares: dict[str, list[float]] = defaultdict(list)
    comparisons: dict[tuple[str, str], list[int]] = defaultdict(lambda: [0, 0, 0])
    games = ties = 0
    for block in blocks:
        totals: dict[str, _Stats] = defaultdict(_Stats)
        for players, scores, hits in block:
            games += 1
            best = max(scores)
            winners = scores.count(best)
            ties += winners > 1
            group = tuple(sorted(players))
            table = tables[group]
            for seat, name in enumerate(players):
                score = scores[seat]
                rank = 1 + sum(s > score for s in scores) + (scores.count(score) - 1) / 2
                credit = 1 / winners if score == best else 0.0
                for tracker in (overall, table, totals):
                    tracker[name].add(score, rank, credit, hits[seat])
            by_name = dict(zip(players, scores))
            for a, b in combinations(group, 2):
                diff = by_name[a] - by_name[b]
                comparisons[a, b][0 if diff > 0 else 1 if diff == 0 else 2] += 1
        for name, stats in totals.items():
            shares[name].append(stats.credit / stats.games)

    standings = _standings(overall)
    for row in standings:
        row["win_share_ci95"] = _interval(shares[row["name"]])
    pairs = []
    for (a, b), (ahead, tied, behind) in sorted(comparisons.items()):
        gaps = [x - y for x, y in zip(shares[a], shares[b])]
        pairs.append(
            {
                "a": a,
                "b": b,
                "ahead": ahead,
                "tied": tied,
                "behind": behind,
                "gap": mean(gaps),
                "gap_ci95": _interval(gaps, -1),
            }
        )
    return {
        "games": games,
        "ties": ties,
        "standings": standings,
        "pairs": pairs,
        "tables": [_standings(table) for table in tables.values()],
    }


def _builtin_block(seed: int, *, names: Sequence[str], samples: int) -> list[Match]:
    roster = benchmarks(samples)
    return play_block(seed, {name: roster[name] for name in names})


def run_tournament(
    *,
    blocks: int = 10,
    seed: int = 0,
    samples: int = 16,
    workers: int = 1,
    players: Sequence[str] | None = None,
) -> dict[str, Any]:
    roster = benchmarks(samples)
    names = sorted(roster if players is None else players)
    if len(names) < 4 or len(set(names)) != len(names) or set(names) - roster.keys():
        raise ValueError("select four or more distinct benchmark names")
    if (
        any(type(i) is not int for i in (blocks, seed, workers))
        or blocks < 1
        or seed < 0
        or workers < 1
    ):
        raise ValueError("blocks and workers must be positive integers and seed nonnegative")
    run = partial(_builtin_block, names=names, samples=samples)
    seeds = range(seed, seed + blocks)
    if workers == 1:
        report = summarize(map(run, seeds))
    else:
        with ProcessPoolExecutor(max_workers=min(workers, blocks)) as pool:
            report = summarize(pool.map(run, seeds))
    report["config"] = {"seed": seed, "blocks": blocks, "samples": samples, "players": names}
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--blocks", type=int, default=10, help="independent deal seeds")
    parser.add_argument("--seed", type=int, default=0, help="first deal seed")
    parser.add_argument(
        "--samples", type=int, default=16, help="target worlds per statistical decision"
    )
    parser.add_argument("--workers", type=int, default=1, help="parallel worker processes")
    parser.add_argument("--players", nargs="+", choices=sorted(benchmarks()))
    parser.add_argument("--out", type=Path, help="write detailed JSON to a new file")
    args = parser.parse_args()
    if args.out and args.out.exists():
        parser.error("output file already exists")
    try:
        report = run_tournament(
            blocks=args.blocks,
            seed=args.seed,
            samples=args.samples,
            workers=args.workers,
            players=args.players,
        )
        if args.out:
            with args.out.open("x", encoding="utf-8") as stream:
                json.dump(report, stream, indent=2)
                stream.write("\n")
    except (ValueError, OSError) as error:
        parser.error(str(error))

    print(
        f"{report['games']:,} games verified, {report['ties']:,} ties for first, "
        f"{args.blocks:,} independent deal seeds"
    )
    print("Player           Games   Win share   Avg score   Avg rank   Exact bids")
    for row in report["standings"]:
        print(
            f"{row['name']:<15} {row['games']:>6,} {row['win_share']:>10.2%} "
            f"{row['mean_score']:>11.2f} {row['mean_rank']:>10.3f} {row['bid_accuracy']:>11.2%}"
        )


if __name__ == "__main__":
    main()
