# League hybrids in Hard mode

[Play Wizard](https://denzeljohnson.github.io/wizard-card-game/) · [Research progress](../RESEARCH.md) · [League training](../training/LEAGUE.md)

**League Hybrid · Mathematical/DQN ranked first out of 20** with 59.88%
of first-place credit against the fixed benchmarks. **League Hybrid · Mathematical/PPO
tied the original Hybrid · Mathematical/DQN for second** at 58.29%.
Both new hybrids improved on their standalone league networks in this test.
The smaller gains over their original hybrids remain uncertain.

The two new hybrids also played each other alongside all 18 earlier
opponents. DQN led the six lineups with rule-based and mathematical
opponents. PPO earned more first-place credit than DQN in the three
lineups with other neural players.

## Model rankings

Each model played **800 games** against the same three opponents. They were
Intermediate, Advanced and Statistical with 16 samples. We used 200 deal seeds
and rotated each model through all four seats. The resulting **16,000 games**
supply the ranks in the Medium and Hard menus. A tie for first gives each winner an
equal fraction of one win. Win share is the average of that credit over each
model’s own games. All 18 previous models reproduced their [earlier results](league.md)
exactly.

The [engine](../src/ai/engine/index.ts) and [menu catalog](../src/ai/catalog.ts)
use the IDs below. Random remains available to the tournament system. Easy
starts with Classic Easy. Medium lists its eight options in their original
order. Hard follows this table from the top down.

| Rank | Model | Win share | Mean score | Exact bids | Solo mode | Model ID |
| ---: | --- | ---: | ---: | ---: | --- | --- |
| 1 | **League Hybrid · Mathematical/DQN** | **59.88%** | 235.89 | 74.40% | Hard 🔥🔥🔥🔥 | `league-hybrid-dqn` |
| 2 | Hybrid · Mathematical/DQN | 58.29% | 233.49 | 73.81% | Hard 🔥🔥🔥 | `hybrid-dqn` |
| 2 | **League Hybrid · Mathematical/PPO** | **58.29%** | 233.06 | 73.54% | Hard 🔥🔥🔥 | `league-hybrid-ppo` |
| 4 | Hybrid · Mathematical/PPO | 57.25% | 236.30 | 73.92% | Hard 🔥🔥🔥 | `hybrid-ppo` |
| 5 | Purely Mathematical | 55.52% | 224.30 | 73.71% | Hard 🔥🔥 | `math` |
| 6 | Mathematical · Monte Carlo | 54.94% | 224.73 | 73.80% | Hard 🔥🔥 | `flat` |
| 7 | League Trained · DQN | 50.52% | 221.00 | 71.93% | Hard 🔥 | `league-dqn` |
| 8 | Purely Self Trained · PPO | 48.56% | 211.58 | 68.82% | Hard 🔥 | `ppo` |
| 9 | League Trained · PPO | 47.85% | 214.08 | 69.44% | Hard 🔥 | `league-ppo` |
| 10 | Purely Self Trained · DQN | 47.15% | 215.18 | 70.47% | Hard 🔥 | `dqn` |
| 11 | Simulates Possible Outcomes · 256 samples | 39.19% | 190.19 | 68.94% | Medium | `stat-256` |
| 12 | Simulates Possible Outcomes · 64 samples | 37.27% | 186.35 | 68.13% | Medium | `stat-64` |
| 13 | Simulates Possible Outcomes · 16 samples | 33.04% | 178.40 | 66.44% | Medium | `statistical` |
| 14 | Simulates Possible Outcomes · 4 samples | 24.67% | 161.78 | 63.44% | Medium | `stat-4` |
| 15 | Tracks played cards, opponent bids, and missing suits | 21.42% | 147.76 | 60.39% | Medium | `advanced` |
| 16 | Bidding, trump and trick management | 15.06% | 130.96 | 56.83% | Medium | `intermediate` |
| 17 | Classic Medium | 14.75% | 125.96 | 57.82% | Medium | `classic-medium` |
| 18 | Card-strength Calculations | 3.67% | 54.41 | 45.99% | Medium | `basic` |
| 19 | Random | 0.00% | −135.28 | 22.32% | Benchmark only | `random` |
| 19 | Classic Easy | 0.00% | −136.55 | 22.12% | Easy | `classic-easy` |

[Full standings, bid accuracy by hand size and all 190 comparisons](league-hybrids-panel.json)

## What changed with league training and search?

Comparing each new hybrid with its original hybrid isolates the change in
network weights. Comparing it with its standalone league player measures
the effect of adding mathematical search and exact decisions. The table
shows differences in win share in percentage points, calculated before rounding.

| Model | Compared with | Difference | Approximate 95% interval |
| --- | --- | ---: | ---: |
| League Hybrid DQN | Original Hybrid DQN | +1.58 | −1.73 to +4.89 |
| League Hybrid PPO | Original Hybrid PPO | +1.04 | −2.15 to +4.24 |
| League Hybrid DQN | League DQN | +9.35 | +5.33 to +13.37 |
| League Hybrid PPO | League PPO | +10.44 | +6.81 to +14.06 |
| League Hybrid DQN | League Hybrid PPO | +1.58 | −1.87 to +5.04 |
| League Hybrid DQN | Purely Mathematical | +4.35 | +0.56 to +8.15 |
| League Hybrid PPO | Purely Mathematical | +2.77 | −0.89 to +6.44 |

Both gains over standalone league players exceed nine percentage points,
with intervals entirely above zero. Both comparisons with the original
hybrids include zero. More independent deals would help determine whether
league training improves an already strong hybrid. The original Hybrid PPO
still had the highest average score, while League Hybrid DQN had the most
accurate bids and the largest share of first place.

## Both league hybrids at the same table

The two new hybrids played together in **7,200 games** on 200 fresh deal
seeds. For each seed we rotated all four seats in nine lineups. Each of the
18 previous opponents met both league hybrids in 800 games. Win shares
sum to 100% within each row, subject to rounding. The strongest result in
each lineup appears in bold.

| League Hybrid PPO | League Hybrid DQN | Third player | Fourth player |
| ---: | ---: | --- | --- |
| 32.42% | **34.17%** | Monte Carlo 16.85% | Purely Mathematical 16.56% |
| 34.81% | **37.94%** | Simulation 64 13.77% | Simulation 256 13.48% |
| 38.48% | **39.67%** | Simulation 16 12.63% | Simulation 4 9.23% |
| 39.52% | **41.42%** | Advanced 10.73% | Intermediate 8.33% |
| 41.69% | **49.94%** | Classic Medium 6.31% | Card-strength 2.06% |
| 48.88% | **51.13%** | Classic Easy 0.00% | Random 0.00% |
| 23.13% | 22.46% | **Self-play DQN 29.38%** | Self-play PPO 25.04% |
| 24.54% | 23.58% | **Original Hybrid PPO 27.52%** | Original Hybrid DQN 24.35% |
| 24.24% | 21.57% | **League PPO 27.78%** | League DQN 26.41% |

Across all nine lineups, **League Hybrid DQN earned 35.76%** of first-place
credit and **League Hybrid PPO earned 34.19%**. The difference for DQN minus
PPO was +1.57 percentage points (approximate 95% interval
−0.28 to +3.43). Comparing their final scores directly, DQN finished ahead
in 3,504 games, behind in 3,394 and tied with PPO in 302.

The overall interval includes zero. DQN’s biggest lead over PPO came with
Classic Medium and Card-strength Calculations at the table, an 8.25-point
gap in win share. Both standalone league players finished ahead of both new
hybrids in their shared lineup. The fixed benchmarks and the direct games
measure performance against different opponents, so the ranking alone
cannot predict which model will win every matchup.

[Full direct tournament results](league-hybrids-direct.json)

## How the models play

We combined the frozen [league PPO actor](../src/ai/engine/league-ppo.json)
and [league DQN network](../src/ai/engine/league-dqn.json) with the
[original hybrids’ search settings](hybrids.md#how-the-hybrids-decide).
The networks required no further training. The [browser engine](../src/ai/engine/index.ts)
also makes the decisions in both tournaments.

- The network chooses trump when the dealer turns up a Wizard. It sees only its
  own cards and public information. Bids stay secret until all four players bid.
- For bids and short plays, the engine compares legal choices across up to
  64 possible deals. With four or more cards left to play, information-set tree
  search has a budget of 64 simulations per distinct legal move, allocated
  across the moves. Network preferences can change estimated values by up to
  10 hand points. They also guide which moves get more simulations.
- Forced plays, one-card bids and fourth-seat decisions with two cards left
  use the mathematical engine directly. Exact calculations depend on its
  assumptions about unseen cards and trump selection.

In one [test hand](../src/ai/engine/engine.test.ts), hearts are trump and the
leader has bid one. Purely Mathematical leads the six of diamonds. Standalone
league PPO chooses the ace of spades and league DQN chooses the nine of spades.
The league hybrids choose the two of diamonds (PPO) and seven of diamonds (DQN).

## Reproduce the results

Each game used the 13-hand 7 → 1 → 7 schedule and passed the independent
[replay verifier](../wizard_ai/validation.py). Each interval uses the paired
mean ± 1.96 standard errors across 200 seeds. We grouped all rotations of
each seed together, including all nine lineups for the pooled direct result.
The intervals have no adjustment for multiple comparisons. These tests
cover computer opponents only.

From the repository root, use Python 3.12 and Node 24 with fresh output paths.

```sh
mkdir -p runs
python3.12 -m wizard_ai.panel --seed 430000 --blocks 200 --workers 3 --out runs/league-hybrids-panel.json
python3.12 -m wizard_ai.phase3 --league-hybrids --seed 690000 --blocks 200 --workers 5 --out runs/league-hybrids-direct.json
```
