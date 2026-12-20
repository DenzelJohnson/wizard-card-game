# Purely Self Trained · DQN

[Play Hard mode](https://denzeljohnson.github.io/wizard-card-game/) · [Training instructions](../training/DQN.md) · [Research progress](../RESEARCH.md)

**DQN placed fourth out of 14** on the standard schedule. PPO took slightly more
first-place credit there. DQN earned more points and met its bid more often.
When the two models played together, DQN had a small lead in first-place credit
overall. Neither experiment established a clear winner between them.

## Hard mode rankings

Each model faced Intermediate, Advanced and Statistical (16 samples) in 800 games.
We rotated all four seats across the same 200 deals, for **11,200 verified games**.
Ties split first-place credit equally. Each row measures its own set of games.
All 13 earlier models reproduced their [previous results](phase-3.md).

| Rank | Model | Win share | Mean score | Exact bids |
| ---: | --- | ---: | ---: | ---: |
| 1 | Purely Mathematical | 55.52% | 224.30 | 73.71% |
| 2 | Mathematical · Monte Carlo | 54.94% | 224.73 | 73.80% |
| 3 | Purely Self Trained · PPO | 48.56% | 211.58 | 68.82% |
| **4** | **Purely Self Trained · DQN** | **47.15%** | **215.18** | **70.47%** |
| 5 | Simulates Possible Outcomes · 256 samples | 39.19% | 190.19 | 68.94% |
| 6 | Simulates Possible Outcomes · 64 samples | 37.27% | 186.35 | 68.13% |
| 7 | Simulates Possible Outcomes · 16 samples | 33.04% | 178.40 | 66.44% |
| 8 | Simulates Possible Outcomes · 4 samples | 24.67% | 161.78 | 63.44% |
| 9 | Tracks played cards, opponent bids, and missing suits | 21.42% | 147.76 | 60.39% |
| 10 | Bidding, trump and trick management | 15.06% | 130.96 | 56.83% |
| 11 | Classic Medium | 14.75% | 125.96 | 57.82% |
| 12 | Card-strength Calculations | 3.67% | 54.41 | 45.99% |
| 13= | Random | 0.00% | −135.28 | 22.32% |
| 13= | Classic Easy | 0.00% | −136.55 | 22.12% |

DQN won 355 games outright and shared first place in 45. Its approximate 95%
interval for win share was 44.02%–50.27%. The paired difference for DQN minus
PPO was −1.42 percentage points (95% interval −5.15 to +2.31). DQN led the
256-sample model by 7.96 points (95% interval +3.97 to +11.95).

On seven-card hands, DQN hit its bid 63.13% of the time, compared with 60.81%
for PPO and 70.88% for Purely Mathematical. See the [complete panel](dqn-panel.json)
for results by hand size. The dropdown uses these fixed-opponent standings.

## DQN and PPO at the same table

Both learned models played all **4,800 verified games**. Each pair of remaining
opponents joined them for 800 games, using the same 200 fresh deals across all six
lineups. Each entry is that player's share of first place.

| DQN | PPO | Third player | Fourth player |
| ---: | ---: | --- | --- |
| 34.32% | **37.18%** | Purely Mathematical 14.74% | Monte Carlo 13.76% |
| 37.04% | **38.19%** | Simulation 256 12.85% | Simulation 64 11.92% |
| 37.63% | **40.81%** | Simulation 16 12.94% | Simulation 4 8.63% |
| 38.67% | **41.04%** | Advanced 10.88% | Intermediate 9.42% |
| **46.44%** | 43.81% | Classic Medium 7.63% | Card-strength 2.13% |
| **55.88%** | 44.13% | Classic Easy 0.00% | Random 0.00% |

DQN's largest lead came against the two weakest opponents. PPO led in the four
strongest lineups. Overall, DQN earned **41.66%** of first-place credit and PPO
earned **40.86%**. DQN finished ahead of PPO in 2,349 games, tied it in 161
and finished behind it in 2,290.

The overall paired difference was +0.80 percentage points (95% interval −1.79
to +3.40). We grouped all six lineups and all four seat rotations for each deal
before estimating uncertainty. Intervals use the mean ± 1.96 standard errors
over independent deal seeds, with no adjustment for multiple comparisons.
No human players were tested. [Full direct comparison](dqn-direct.json)

## Learning progress

The player learned from random initialization over **89,600 four-player matches**
and **17,669,610 non-forced decisions**. The trainer used only self-play. The
models share an observation format and reward schedule. They have separate
weights, training deals and learning algorithms.

| Training matches | DQN win share on 160 validation games | Exact bids |
| ---: | ---: | ---: |
| 0 | 3.75% | 42.02% |
| 12,800 | 46.25% | 70.63% |
| 89,600 | 50.52% | 70.53% |

We used the final checkpoint for both tournaments and Hard mode. Validation
used a separate set of 40 deals rotated through all four seats.

[Validation](dqn-validation.json) · [Settings](dqn-config.json) · [Training log](dqn-training.jsonl) · [Released weights](../src/ai/engine/dqn-network.json)
