# PPO and DQN after training against the mathematical and hybrid players

[Play Hard mode](https://denzeljohnson.github.io/wizard-card-game/) · [Research progress](../RESEARCH.md) · [Training details](../training/LEAGUE.md)

**League Trained · DQN ranked fifth of 18 players.** Its share of first place
rose by 3.38 percentage points over the original DQN against the fixed
benchmarks. **League Trained · PPO ranked seventh.** It earned more points
and hit more bids than the original PPO, while its win share slipped by
0.71 percentage points. Hybrid Mathematical/DQN retained the top ranking.

The 24,000 evaluation games cover three comparisons. The new DQN showed the
clearest improvement on the standard benchmark. Against the opponents used
for training, both challengers' small gains remained uncertain. When the
new players shared a table, the difference between them was also small.

## Hard mode rankings

Each of the 18 policies played 800 games against Intermediate, Advanced and
Statistical (16 samples). Each player rotated through all seats on the same
200 deal seeds. These **14,400 games** give the rankings in the dropdown.
Tied winners split first-place credit equally. The win share in each row is
the average credit in that player's own games. All 16 previous players
matched their [previous results](hybrids.md) exactly.

| Rank | Model | Win share | Mean score | Exact bids |
| ---: | --- | ---: | ---: | ---: |
| 1 | Hybrid · Mathematical/DQN | 58.29% | 233.49 | 73.81% |
| 2 | Hybrid · Mathematical/PPO | 57.25% | 236.30 | 73.92% |
| 3 | Purely Mathematical | 55.52% | 224.30 | 73.71% |
| 4 | Mathematical · Monte Carlo | 54.94% | 224.73 | 73.80% |
| 5 | **League Trained · DQN** | **50.52%** | 221.00 | 71.93% |
| 6 | Purely Self Trained · PPO | 48.56% | 211.58 | 68.82% |
| 7 | **League Trained · PPO** | **47.85%** | 214.08 | 69.44% |
| 8 | Purely Self Trained · DQN | 47.15% | 215.18 | 70.47% |
| 9 | Simulates Possible Outcomes · 256 samples | 39.19% | 190.19 | 68.94% |
| 10 | Simulates Possible Outcomes · 64 samples | 37.27% | 186.35 | 68.13% |
| 11 | Simulates Possible Outcomes · 16 samples | 33.04% | 178.40 | 66.44% |
| 12 | Simulates Possible Outcomes · 4 samples | 24.67% | 161.78 | 63.44% |
| 13 | Tracks played cards, opponent bids, and missing suits | 21.42% | 147.76 | 60.39% |
| 14 | Bidding, trump and trick management | 15.06% | 130.96 | 56.83% |
| 15 | Classic Medium | 14.75% | 125.96 | 57.82% |
| 16 | Card-strength Calculations | 3.67% | 54.41 | 45.99% |
| 17 | Random | 0.00% | −135.28 | 22.32% |
| 17 | Classic Easy | 0.00% | −136.55 | 22.12% |

[All scores, results by hand size and paired differences](league-panel.json)

## Did practice against the search players help?

We ran another **3,200 games** on 200 fresh seeds. For each seed we left
out one of the four training opponents, then rotated the four seats against
the other three. Each neural player saw the same opponents, deals and seat
rotations. All four possible trios appeared equally often.

| Neural player | Win share | Mean score | Exact bids |
| --- | ---: | ---: | ---: |
| League Trained · DQN | 35.21% | 225.46 | 72.21% |
| League Trained · PPO | 34.69% | 227.26 | 71.13% |
| Purely Self Trained · PPO | 34.40% | 226.65 | 70.86% |
| Purely Self Trained · DQN | 34.02% | 223.15 | 71.29% |

The following differences measure the change from the original self-play
network to the league version on each schedule.

| Opponents | Model | Change in percentage points | Approximate 95% interval |
| --- | --- | ---: | ---: |
| Three fixed benchmarks | PPO | −0.71 | −3.91 to +2.50 |
| Three fixed benchmarks | DQN | +3.38 | +0.21 to +6.54 |
| Rotating search players | PPO | +0.29 | −2.89 to +3.47 |
| Rotating search players | DQN | +1.19 | −2.01 to +4.38 |

Both league players scored slightly higher against the search opponents than
their original versions. Both intervals for the change in win share include
zero. We need more independent deals to distinguish small gains from chance.
Differences are calculated before rounding the percentages.

[Full comparison against training opponents](league-transfer.json)

## Both new players at the same table

Both league players sat together for **6,400 games**. Each pair of earlier
opponents joined them for 800 games on the same 200 fresh seeds, rotated
through all four seats. The entries show first-place credit.

| League PPO | League DQN | Third player | Fourth player |
| ---: | ---: | --- | --- |
| **36.52%** | 35.58% | Monte Carlo 14.02% | Purely Mathematical 13.88% |
| **39.54%** | 36.19% | Simulation 256 12.92% | Simulation 64 11.35% |
| 37.17% | **40.79%** | Simulation 16 12.73% | Simulation 4 9.31% |
| 39.46% | **39.69%** | Advanced 11.83% | Intermediate 9.02% |
| **46.88%** | 42.31% | Classic Medium 8.52% | Card-strength 2.29% |
| 47.31% | **52.69%** | Random 0.00% | Classic Easy 0.00% |
| 23.31% | 22.08% | **Self-play PPO 27.96%** | Self-play DQN 26.65% |
| **27.19%** | 25.13% | Hybrid DQN 24.50% | Hybrid PPO 23.19% |

League PPO earned **37.17%** of first-place credit and League DQN earned
**36.81%**. League DQN finished ahead of League PPO in 3,083 games,
tied it in 231 and finished behind it in 3,086. The gap in first-place credit
for League DQN minus League PPO was −0.36 percentage points (95% interval
−2.43 to +1.70).

Both league players finished ahead of the two mathematical models in their
shared lineup. Against the two hybrids, League PPO led the table at 27.19%.
When the original self-play networks joined them, both originals finished
ahead of their newer counterparts. These outcomes depend on the opponents.

Uncertainty estimates group all rotations of a seed together. The pooled
direct comparison groups all eight tables for a seed as well. Intervals use
the paired mean ± 1.96 standard errors across seeds, without adjustment for
multiple comparisons. We independently replayed each evaluation game through
the [verifier](../wizard_ai/validation.py). These tests include no human players.

[Direct games and pairwise comparisons](league-direct.json)

## What changed

Both players started from their published 89,600-match self-play networks.
They each played **8,192 more matches** against Purely Mathematical, Monte Carlo,
Hybrid Mathematical/PPO and Hybrid Mathematical/DQN. Each of those opponents
appeared 6,144 times per learner at the same search budget used in Hard mode.
The networks learned only from their own decisions and outcomes. They use the
final checkpoint from update 256 and make decisions without running a search.

| Player | Additional decisions | Training records | Published weights |
| --- | ---: | --- | --- |
| League PPO | 409,763 | [Settings](league-ppo-config.json) · [Log](league-ppo-training.jsonl) | [Actor](../src/ai/engine/league-ppo.json) |
| League DQN | 409,655 | [Settings](league-dqn-config.json) · [Log](league-dqn-training.jsonl) | [Network](../src/ai/engine/league-dqn.json) |

[Training details and reproduction commands](../training/LEAGUE.md)

## Solo hints

In solo Hard mode, tap the **?** at the bottom right on your turn. The
highlight and text now show [League Hybrid Mathematical/DQN](league-hybrids.md)
recommendations for trump, bids and card play. This works with any opponent
selection. The hint sees only your cards and public information. You can
dismiss it or make any legal move.
