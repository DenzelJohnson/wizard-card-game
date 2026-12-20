# Hybrid Wizard players

[Play Hard mode](https://denzeljohnson.github.io/wizard-card-game/) · [Research progress](../RESEARCH.md)

**Mathematical/DQN ranked first for win share. Mathematical/PPO had the
highest average score and hit its bid most often.** Both gained ground over
their standalone networks. Against the same three fixed opponents, the
difference between the hybrids was too small to identify a clear winner.

## Hard mode rankings

Each of the 16 models played 800 games against Intermediate, Advanced and
Statistical (16 samples). We rotated each player through all four seats on the
same 200 deal seeds for **12,800 verified games**. Tied winners share first-place
credit equally. Win share is the average of that credit. Each row covers a
different set of games. The Hard dropdown shows these rankings.

| Rank | Model | Win share | Mean score | Exact bids |
| ---: | --- | ---: | ---: | ---: |
| **1** | **Hybrid · Mathematical/DQN** | **58.29%** | 233.49 | 73.81% |
| **2** | **Hybrid · Mathematical/PPO** | **57.25%** | **236.30** | **73.92%** |
| 3 | Purely Mathematical | 55.52% | 224.30 | 73.71% |
| 4 | Mathematical · Monte Carlo | 54.94% | 224.73 | 73.80% |
| 5 | Purely Self Trained · PPO | 48.56% | 211.58 | 68.82% |
| 6 | Purely Self Trained · DQN | 47.15% | 215.18 | 70.47% |
| 7 | Simulates Possible Outcomes · 256 samples | 39.19% | 190.19 | 68.94% |
| 8 | Simulates Possible Outcomes · 64 samples | 37.27% | 186.35 | 68.13% |
| 9 | Simulates Possible Outcomes · 16 samples | 33.04% | 178.40 | 66.44% |
| 10 | Simulates Possible Outcomes · 4 samples | 24.67% | 161.78 | 63.44% |
| 11 | Tracks played cards, opponent bids, and missing suits | 21.42% | 147.76 | 60.39% |
| 12 | Bidding, trump and trick management | 15.06% | 130.96 | 56.83% |
| 13 | Classic Medium | 14.75% | 125.96 | 57.82% |
| 14 | Card-strength Calculations | 3.67% | 54.41 | 45.99% |
| 15= | Random | 0.00% | −135.28 | 22.32% |
| 15= | Classic Easy | 0.00% | −136.55 | 22.12% |

All 14 returning players reproduced their [previous results](dqn.md) exactly.
Mathematical/DQN won 451 games outright and shared first in 31.
Mathematical/PPO won 442 outright and shared first in 32.

| Difference in first-place credit | Percentage points | Approximate 95% interval |
| --- | ---: | ---: |
| Mathematical/DQN minus standalone DQN | +11.15 | +7.51 to +14.78 |
| Mathematical/PPO minus standalone PPO | +8.69 | +4.94 to +12.44 |
| Mathematical/DQN minus Purely Mathematical | +2.77 | −1.17 to +6.71 |
| Mathematical/PPO minus Purely Mathematical | +1.73 | −2.08 to +5.54 |
| Mathematical/DQN minus Mathematical/PPO | +1.04 | −2.34 to +4.43 |

Both hybrids improved on their corresponding neural player. The comparisons
with Purely Mathematical still allow for a small disadvantage or an advantage.
[Detailed rankings by hand size and paired comparisons](hybrids-panel.json)

## Both hybrids at the same table

Both hybrids played all **5,600 games**. Each row shows first-place credit
in 800 games with a different pair of opponents. All seven lineups used the
same 200 fresh seeds and four seat rotations. Percentages may differ from
100% by rounding.

| Mathematical/DQN | Mathematical/PPO | Third player | Fourth player |
| ---: | ---: | --- | --- |
| **33.15%** | 31.98% | Purely Mathematical 18.48% | Monte Carlo 16.40% |
| 20.81% | 22.17% | **Standalone PPO 31.29%** | Standalone DQN 25.73% |
| 35.25% | **38.88%** | Simulation 256 14.94% | Simulation 64 10.94% |
| **39.79%** | 39.29% | Simulation 16 12.04% | Simulation 4 8.88% |
| **41.50%** | 41.25% | Advanced 10.06% | Intermediate 7.19% |
| 45.40% | **47.21%** | Classic Medium 6.77% | Card-strength 0.63% |
| **55.50%** | 44.50% | Classic Easy 0.00% | Random 0.00% |

Mathematical/DQN earned **38.77%** of first-place credit across all lineups.
Mathematical/PPO earned **37.90%**. The paired gap was +0.88 percentage points
(95% interval −1.09 to +2.84). Mathematical/DQN finished ahead of
Mathematical/PPO 2,709 times, tied it 203 times and finished behind it 2,688 times.

**The opponents mattered.** Both hybrids beat both mathematical players at
their table. When the two standalone neural players joined, PPO led and DQN
placed second. Mathematical/DQN's largest advantage over Mathematical/PPO
came against Classic Easy and Random. Across the other six lineups,
Mathematical/PPO led by 0.81 points. The results give little reason to
prefer one hybrid over the other across all opponents.

We grouped all seat rotations for a deal together, including all seven lineups
in the pooled comparison. Intervals use the mean ± 1.96 standard errors over
200 independent seeds in each experiment, with no adjustment for multiple
comparisons. These games measured performance against bots only.
[Full direct results](hybrids-direct.json)

## How the hybrids decide

Mathematical/PPO uses the [PPO actor](../src/ai/engine/ppo-actor.json).
Mathematical/DQN uses the [DQN network](../src/ai/engine/dqn-network.json). Each learned from
89,600 self-play matches. We froze the weights and combined their decisions
with search at play time. There was no further training.

- **Trump.** When the dealer turns up a Wizard, its network chooses one of the four suits.
- **Bids and plays.** The network scores each distinct legal choice once, using
  only the acting player's cards and public information. Bids stay hidden until
  all four players have submitted them. The mathematical engine samples unseen
  hands, respects known missing suits and keeps undealt cards in the pool.
- **Close decisions.** A move can lose up to 10 estimated hand points for being
  less attractive to the network. This can break a close call. A larger
  advantage in the search estimates outweighs the penalty. The penalty never
  changes the game score.
- **Short endings.** Forced moves need no search. The engine calculates one-card
  bid odds and the expected score of each play when acting fourth with two cards
  left. These calculations are exact under the mathematical player's assumptions
  about unseen cards and the dealer's choice of trump.

For a network score `s`, the adjustment is `10 × (exp((s − best) / T) − 1)`.
PPO uses logits with `T = 6`. DQN uses action values with `T = 0.1`. We chose
the scales to account for the different sizes of the networks' score gaps
and fixed them before evaluation. The 10-point limit matches
the score bonus for one trick.

Bids and short plays use up to 64 feasible deals shared by the candidate actions.
With four or more cards left to play, information-set tree search has a budget of
64 times the number of distinct legal moves. The network guides how to
allocate those trajectories at the first decision, then adjusts the final
estimates. Deeper nodes and simulated opponents use the mathematical engine's
original policies. If sampling finds no feasible deal, the hybrid follows its
network. The [browser](../src/ai/engine/index.ts) and [tournament](../tools/policy.mjs)
run the same code.

One [regression test](../src/ai/engine/engine.test.ts) shows how the two signals
interact. The player leads a five-card hand with hearts as trump and a bid of one.
Both standalone networks lead the ace of spades. Purely Mathematical leads the
six of diamonds. On the same hand and search seed, Mathematical/PPO leads the
seven of diamonds and Mathematical/DQN leads the two of diamonds.

## Reproduce the results

Use Python 3.12 and Node 24 from the repository root. Both commands require
new output files. Each simulated game is replayed through the independent
[verifier](../wizard_ai/validation.py).

```sh
mkdir -p runs
python3.12 -m wizard_ai.panel --seed 430000 --blocks 200 --workers 4 --out runs/hybrids-panel.json
python3.12 -m wizard_ai.phase3 --hybrids --seed 650000 --blocks 200 --workers 4 --out runs/hybrids-direct.json
```
