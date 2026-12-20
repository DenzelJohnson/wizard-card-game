# Phase 16 · Ranking stability

All targets are full **13-hand games per entrant**. A deal set plays four times
with the same shuffled decks and starting dealer. The players rotate clockwise
so each sees every seat once. Every decision uses the existing model and its
published Open search budget (64 for the subsequent entries). The game checks
legality and independently reconstructs all hands, winners and totals. The
[runner](../research/phase16.mjs) keeps the stock and other hands out of
decision inputs and reveals bids together. No model learns during the test.

| Competition | Entrants | Games per entrant | Full games | Independent deal sets per entrant | First seed |
|---|---:|---:|---:|---:|---:|
| Open | 60 | 100,000 | 1,500,000 | 25,000 | 30,000,000 |
| Gauntlet | 17 | 100,000 | 1,700,000 | 25,000 | 31,000,000 |
| Elite | 16 | 25,000 | 100,000 | 6,250 | 32,000,000 |
| Champions | 8 | 50,000 | 100,000 | 12,500 | 33,000,000 |

Open includes the original 52 plus Hiruzen, Kabuto, Darwin II, Doomsday II,
Amazo, its no-history control and S1 and S2. The first 16 by first-place share
qualify for Elite. Elite's first eight qualify for Champions. Split ties equally.
Use total points then stable model ID for exact ties. Keep the original IDs
and use the nicknames from [the research register](../RESEARCH.md). Rankings
are specific to their field. The Gauntlet has no influence on qualification.

## Pairing and evaluation

The [schedule](../wizard_ai/phase16.py) uses independent, relabeled balanced
cycles. Every pair shares three sets in a full cycle. Each shard ends with
random partitions to reach the exact targets. The Gauntlet instead replaces
one entrant at a time in identical lineups, using all 17 Phase 15 entries.
The target cycles across the [11 personalities](../training/GAUNTLET.md)
at 55% and 100% intensity, with a different style at 80% and League PPO
or League DQN. Each candidate faces identical seats, deals and random streams.

Lock the game counts before seeing the results. Compare ten independent
equal-size batches, cumulative standings and two disjoint halves. Report
rank correlation, leaders and qualification turnover, first-place share
and mean score. Estimate uncertainty in pairwise gaps by keeping all
four rotations together and accounting for shared tables or paired
Gauntlet deals. Report statistical uncertainty separately from the official
tiebreaks. No extra games based on observed leads.

The [manual workflow](../.github/workflows/phase16.yml) runs independent
shards. Each stores one signed byte per score in units of ten points, ordered
by schedule row, rotation, then player index in that row. Each companion
JSON records the game count and hashes of the schedule and score sheet.

## Reproduction and uncertainty

The [original benchmark run](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50609034413)
uses the frozen model code at `daf00a7`. The [separate replay](../wizard_ai/phase16_verify.py)
recreates the decks and decision seeds in Python and calls the two historical
policy adapters. The replay sample uses one table chosen by a fixed random
stream per competition and shard. In total this checks 880 games against the
separate Python simulation in addition to the per-game audit.

After retrieving the shards into one directory, run
`python3.12 -m wizard_ai.phase16_report --pack <directory>`. The report derives
the qualifiers from the score sheets and verifies each schedule hash before
using the next set of scores. Run the same module without arguments to verify
the archived report.

For each model let X be the fraction of first-place credit earned on one
deal set, averaged across the four rotations. With n deal sets per model,
the estimated variance of its mean is the sum of squared deviations from
the model's mean divided by n(n−1). For the covariance of two means, sum
products of those deviations only for shared deal sets and divide by the
same denominator. All Gauntlet deal sets are shared. Apply a two-sided
normal interval to each gap, using a Bonferroni adjustment across all
pairs within a competition for simultaneous comparisons. A model's best
plausible rank is one plus the count of models clearly ahead of it. Its
worst is the field size minus the count clearly behind it. This is a
conservative range conditional on this field. No extra rounds are used
to separate statistical ties.

### Replaying on different processors

Use **Node 24.24.0 x64** for exact policy replays. The score recount only
needs Python. During verification, the fourth rotation of Open seed
30,118,243 returned different scores on native Apple Silicon. Both the
historical policy adapters and the in-process runner agreed with each
other on each architecture. With the same Node release under x64 both
reproduced the archived GitHub scores. The competition kept the original
x64 results throughout. The workflow now pins that Node release and
architecture for subsequent reruns.
