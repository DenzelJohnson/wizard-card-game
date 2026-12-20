# Phase 3 · Purely Self Trained · PPO

[PPO in Hard mode](https://denzeljohnson.github.io/wizard-card-game/) · [Training and reproduction](../training/README.md) · [Research progress](../RESEARCH.md)

**PPO ranked third of 13 on the standard benchmark and first at the table with the
three strongest earlier models.** The two tests ask different questions. The dropdown
compares every candidate against the same opponents. The direct tournament shows
what happened when PPO and its competitors played one another.

## Hard mode rankings

Each model played **800 games** against Intermediate, Advanced and the 16-sample
Statistical player. All 13 candidates used the same 200 deals in all four seats.
First-place ties split credit equally. Each row covers a separate set of games,
so the win shares across models do not sum to 100%.

| Rank | Model | Win share | Mean score | Exact bids |
| ---: | --- | ---: | ---: | ---: |
| 1 | Purely Mathematical | 55.52% | 224.30 | 73.71% |
| 2 | Mathematical · Monte Carlo | 54.94% | 224.72 | 73.80% |
| **3** | **Purely Self Trained · PPO** | **48.56%** | **211.58** | **68.82%** |
| 4 | Simulates Possible Outcomes · 256 samples | 39.19% | 190.19 | 68.94% |
| 5 | Simulates Possible Outcomes · 64 samples | 37.27% | 186.35 | 68.13% |
| 6 | Simulates Possible Outcomes · 16 samples | 33.04% | 178.40 | 66.44% |
| 7 | Simulates Possible Outcomes · 4 samples | 24.67% | 161.78 | 63.44% |
| 8 | Tracks played cards, opponent bids, and missing suits | 21.42% | 147.76 | 60.39% |
| 9 | Bidding, trump and trick management | 15.06% | 130.96 | 56.83% |
| 10 | Classic Medium | 14.75% | 125.96 | 57.82% |
| 11 | Card-strength Calculations | 3.67% | 54.41 | 45.99% |
| 12= | Random | 0.00% | −135.28 | 22.32% |
| 12= | Classic Easy | 0.00% | −136.55 | 22.12% |

PPO won outright 376 times and shared first 25 times. Its approximate 95% interval
for win share was 45.34%–51.79%. Purely Mathematical led PPO by 6.96 percentage
points (paired 95% interval 2.53–11.39). All 12 previous models reproduced their
[Phase 2.5 results](phase-25.md) on this schedule. The [full results](phase-3-panel.json)
cover 10,400 replay-verified games.

One area for improvement is the longest hands. On seven-card hands PPO hit its
bid 60.81% of the time and Purely Mathematical hit 70.88%. Their one-card results
were closer at 85.00% and 85.38%.

## Direct games on fresh deals

We grouped the 12 previous players by their Phase 2.5 standings. Each table played
100 fresh deals in all four seating rotations, for **400 games per table**. The
four percentages in each row show the players' shares of first place.

| PPO | Opponent 1 | Opponent 2 | Opponent 3 |
| ---: | --- | --- | --- |
| **39.00%** | Purely Mathematical 26.75% | Monte Carlo 22.00% | Simulation 256 12.25% |
| **48.17%** | Simulation 64 18.54% | Simulation 16 17.00% | Simulation 4 16.29% |
| **56.08%** | Advanced 17.63% | Intermediate 16.71% | Classic Medium 9.58% |
| **84.50%** | Card-strength 15.50% | Classic Easy 0.00% | Random 0.00% |

At the strongest table PPO finished ahead of Purely Mathematical in 233 games,
tied it in 17 and finished behind it in 150. PPO led that table by 12.25 percentage
points of first-place credit (paired 95% interval 4.81–19.69). The reversal suggests
opponent choice matters. These games do not establish performance against expert humans.

The [direct results](phase-3-direct.json) include all 1,600 replay-verified games.
Intervals in both experiments use variation across deal seeds after averaging the
four rotations per seed. They are approximate and unadjusted for multiple comparisons.

## Learning from self-play

All four seats learned from their own outcomes. Each player saw its own hand and
public information. No teacher, search policy or human game records supplied moves.
The 1,400th and final update produced the [released weights](../src/ai/engine/ppo-actor.json).
Earlier checkpoints were used only to measure learning.

| Training matches | Win share on 160 validation games | Exact bids |
| ---: | ---: | ---: |
| 0 | 0.63% | 42.21% |
| 12,800 | 48.75% | 69.62% |
| 89,600 | 53.44% | 70.34% |

All three checkpoints played the same 40 validation deals in all four seats.
Those deals are separate from the ranking and direct tournaments. The observed
win share varies across samples. The larger standard benchmark determines the rank.

[Validation data](phase-3-validation.json) · [Training settings](phase-3-config.json) · [Training progress](phase-3-training.jsonl)
