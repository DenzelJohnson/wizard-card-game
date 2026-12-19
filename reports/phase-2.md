# Phase 2 · Benchmark tournament

**Statistical led every lineup it entered.** It earned 51.13% of first-place credit,
14.13 percentage points ahead of Advanced. The approximate 95% interval for that
gap was 12.82 to 15.43 points. Statistical also finished ahead of Advanced in
6,919 of their 12,000 shared games. They tied on score 389 times.

## Overall results

Each opponent played 16,000 games. There were 949 ties for first across the
20,000 games. A two-way tie gives each winner half a win, a three-way tie a
third, and a four-way tie a quarter. Finish is the average rank, with tied
players sharing the midpoint of their positions.

| Player | Win share | Approx. 95% interval | Outright wins | Shared firsts | Avg. score | Finish | Exact bids |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Statistical | 51.13% | 50.31%–51.94% | 7,885 | 599 | 182.92 | 1.68 | 66.95% |
| Advanced | 37.00% | 36.29%–37.71% | 5,644 | 558 | 159.75 | 1.93 | 62.14% |
| Intermediate | 30.45% | 29.72%–31.18% | 4,590 | 571 | 146.26 | 2.07 | 59.29% |
| Basic | 6.39% | 5.97%–6.81% | 927 | 193 | 65.93 | 2.87 | 47.56% |
| Random | 0.03% | 0.01%–0.06% | 5 | 1 | -132.41 | 3.96 | 22.55% |

## Who was at the table?

Each row covers 4,000 games with one opponent sitting out. Win shares within
a row sum to 100% before rounding. The overall column of win shares above
sums to 125% because only four of the five opponents play each game.

| Sitting out | Statistical | Advanced | Intermediate | Basic | Random |
| --- | ---: | ---: | ---: | ---: | ---: |
| Random | 46.91% | 27.97% | 21.51% | 3.61% | — |
| Basic | 45.54% | 30.34% | 24.12% | — | 0.00% |
| Intermediate | 54.20% | 39.26% | — | 6.54% | 0.00% |
| Advanced | 57.87% | — | 35.12% | 6.99% | 0.03% |
| Statistical | — | 50.42% | 41.04% | 8.43% | 0.11% |

## Where bidding gets harder

The top two used the same one-card bid rule and both hit about 85% of
those bids. On seven-card hands, Statistical made 56.91% of bids compared
with 50.54% for Advanced. The gap reflects both bidding and subsequent
card play. Each player made 16,000 one-card bids and 32,000 bids at every
other hand size.

| Exact bid rate | 1 card | 2 | 3 | 4 | 5 | 6 | 7 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Statistical | 84.92% | 76.56% | 72.66% | 66.31% | 61.31% | 58.99% | 56.91% |
| Advanced | 84.88% | 73.97% | 66.02% | 61.49% | 56.07% | 53.37% | 50.54% |
| Intermediate | 83.09% | 73.54% | 64.34% | 57.56% | 52.42% | 49.36% | 46.63% |
| Basic | 79.54% | 64.12% | 53.29% | 45.39% | 39.62% | 35.52% | 31.42% |
| Random | 49.80% | 33.28% | 25.15% | 19.88% | 16.93% | 14.06% | 12.39% |

## Direct comparisons

Each cell gives the percentage of shared games in which the row player
outscored the column player. Ties count for neither side. Each pair played
12,000 games together.

| Player | Statistical | Advanced | Intermediate | Basic | Random |
| --- | ---: | ---: | ---: | ---: | ---: |
| Statistical | — | 57.66% | 62.51% | 85.90% | 99.59% |
| Advanced | 39.10% | — | 52.92% | 80.20% | 99.47% |
| Intermediate | 34.15% | 43.35% | — | 76.08% | 99.21% |
| Basic | 12.28% | 17.37% | 21.02% | — | 96.30% |
| Random | 0.29% | 0.43% | 0.64% | 3.01% | — |

## Method and limits

We adjusted the Advanced bidding rule during an 80-seed pilot. These results
use 1,000 separate seeds from 300000 through 300999. Each seed defines one
set of 13 deals, reused for five lineups and four seat rotations. Each game
went through the independent replay checker. The Statistical player targeted
16 samples per decision when simulating bids and short endgames.

The intervals use variation between seeds. They account for the 20 related
games per seed and use paired differences for gaps. They describe uncertainty
for this roster and budget only. The normal approximation is especially
rough for Random, which shared or won first only six times. No human or
trained model participated.

For the first trained model, use fresh seeds and compare its results against
Statistical on identical deals with the same three opponents. The four-player
lineup without Random gives a useful reference for that test.

## Reproduce the comparison

Run from the project root with Python 3.12.10. The report path must be new.

```sh
mkdir -p runs
python3.12 -m wizard_ai.tournament --blocks 1000 --workers 4 --samples 16 --seed 300000 --out runs/recheck.json
```

[Full tournament data](phase-2.json) · [Opponent and runner guide](../RESEARCH.md#phase-2-tournaments)
