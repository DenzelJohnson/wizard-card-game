# Phase 17 · Kakashi and Kakashi II

Kakashi combines Hiruzen with Darwin. Kakashi II combines Hiruzen with Darwin II. Hiruzen handles trump. Each hybrid learned when to follow either parent on disputed bids and plays.

[Frozen test plan](phase17-protocol.md) · [Training details](../training/KAKASHI.md) · [Full results](phase17.json) · [Scores and checksums](phase17-scores.zip)

## Matched comparison

Each of the five contenders played the same 8,960 games. The Mixed field used all 60 previous models (2,560 games). The Champions field used every triple of the Phase 16 finalists (3,584). The Gauntlet used 11 scripted styles (2,816). Together these account for 44,800 of the 48,640 tests. The [Phase 16 league standings](phase16.md) remain separate.

Percentages show first-place share. Tied winners split the credit equally. Overall share and mean points give each field one third of the weight. These players took turns in the same seat, so the columns can add up to more than 100%.

| Rank | Player | Mixed | Champions | Gauntlet | Overall | 95% interval | Mean points |
|---:|---|---:|---:|---:|---:|---:|---:|
| 1 | Kakashi II | 32.17% | 24.67% | 48.25% | **35.03%** | 34.20% to 35.86% | 218.04 |
| 2 | Darwin II | 31.22% | 24.96% | 48.59% | **34.92%** | 34.08% to 35.77% | 213.21 |
| 3 | Kakashi | 32.23% | 25.03% | 46.88% | **34.71%** | 33.87% to 35.56% | 226.06 |
| 4 | Darwin | 31.60% | 24.36% | 47.89% | **34.61%** | 33.78% to 35.45% | 225.92 |
| 5 | Hiruzen | 31.52% | 24.74% | 46.30% | **34.19%** | 33.36% to 35.02% | 225.15 |

## How much did combining the models help?

Positive gaps favor the first player. Values are percentage points. The simultaneous 95% intervals use a Bonferroni correction across the five planned overall comparisons. The estimate for each deal keeps all four seat rotations together and pairs contenders on the same deal. An interval spanning zero leaves the direction of the difference uncertain.

| Comparison | Mixed | Champions | Gauntlet | Overall | Simultaneous 95% interval |
|---|---:|---:|---:|---:|---:|
| Kakashi vs Kakashi II | +0.05 | +0.36 | -1.37 | **-0.32** | -1.42 to +0.78 |
| Kakashi vs Hiruzen | +0.71 | +0.29 | +0.57 | **+0.52** | -0.53 to +1.57 |
| Kakashi vs Darwin | +0.63 | +0.67 | -1.01 | **+0.10** | -0.71 to +0.90 |
| Kakashi II vs Hiruzen | +0.66 | -0.07 | +1.95 | **+0.84** | -0.30 to +1.99 |
| Kakashi II vs Darwin II | +0.95 | -0.29 | -0.34 | **+0.11** | -0.67 to +0.89 |

## Both challengers at the same table

The 3,840 direct games below are separate from the matched ranking. The first four percentages give first-place share. The last three counts compare the two challengers’ final scores even when someone else won.

| Other two players | Games | Kakashi | Kakashi II | Hiruzen | Darwin or Darwin II | Kakashi higher | Equal | Kakashi II higher |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Pairs from all 60 | 1,920 | 28.95% | 31.09% | – | – | 900 | 67 | 953 |
| Hiruzen and Darwin | 960 | 25.12% | 24.90% | 25.40% | 24.58% | 474 | 31 | 455 |
| Hiruzen and Darwin II | 960 | 23.21% | 25.03% | 25.17% | 26.58% | 453 | 38 | 469 |
| All tables | 3,840 | 26.56% | 28.03% | – | – | 1,827 | 136 | 1,877 |

The last row pools all shared games by game count. The first-place gap for Kakashi minus Kakashi II was -1.47 percentage points (descriptive 95% interval -3.45 to +0.50).

## Scripted opponents

First-place share in 256 games per contender and target style. Each game also included a second script and a league-trained neural player. These small slices are useful for spotting patterns to check on new deals.

| Target style | Kakashi | Kakashi II | Hiruzen | Darwin | Darwin II |
|---|---:|---:|---:|---:|---:|
| Gambler | 52.15% | 53.32% | 51.95% | 55.66% | 53.32% |
| Coward | 47.66% | 46.29% | 49.61% | 48.24% | 46.29% |
| Bully | 44.73% | 48.05% | 46.88% | 44.73% | 48.63% |
| Saboteur | 44.08% | 45.70% | 42.51% | 46.55% | 45.25% |
| Hoarder | 48.05% | 47.85% | 43.95% | 48.83% | 45.90% |
| Sprinter | 40.82% | 43.68% | 36.07% | 42.12% | 44.08% |
| Accountant | 44.34% | 47.07% | 47.79% | 46.42% | 49.41% |
| Wildcard | 53.26% | 52.93% | 50.78% | 51.89% | 54.36% |
| Chameleon | 49.80% | 47.07% | 46.68% | 50.39% | 47.98% |
| Beginner | 47.66% | 48.83% | 49.74% | 48.05% | 50.59% |
| Opportunist | 43.10% | 49.93% | 43.36% | 43.88% | 48.70% |

## Results against all 60 previous models

Each row covers 128 Mixed games per challenger with that rival present. Higher / equal / lower compares the challenger's points with that rival. First shows the share of games won at the four-player table. Each Mixed game appears in three rows. These results depend on the other two players as well.

| Rival | Kakashi higher / equal / lower | First | Kakashi II higher / equal / lower | First |
|---|---:|---:|---:|---:|
| Amazo | 63 / 6 / 59 | 30.08% | 65 / 2 / 61 | 30.08% |
| Amazo S1 | 59 / 9 / 60 | 28.91% | 56 / 5 / 67 | 29.56% |
| Amazo S2 | 62 / 2 / 64 | 29.30% | 61 / 6 / 61 | 29.69% |
| Amazo without past hands | 66 / 9 / 53 | 30.86% | 61 / 4 / 63 | 29.69% |
| Belief Search · DQN | 74 / 3 / 51 | 29.30% | 65 / 7 / 56 | 26.95% |
| Belief Search · PPO | 76 / 3 / 49 | 26.56% | 76 / 2 / 50 | 30.86% |
| Bidding, trump and trick management | 100 / 4 / 24 | 31.90% | 102 / 1 / 25 | 36.72% |
| Blackbeard | 63 / 3 / 62 | 28.12% | 63 / 2 / 63 | 24.22% |
| Card Play Specialist | 63 / 7 / 58 | 30.86% | 62 / 10 / 56 | 30.08% |
| Card-strength Calculations | 119 / 2 / 7 | 43.36% | 118 / 1 / 9 | 40.62% |
| Classic Easy | 128 / 0 / 0 | 41.41% | 128 / 0 / 0 | 44.14% |
| Classic Medium | 98 / 1 / 29 | 39.84% | 105 / 2 / 21 | 43.75% |
| Council of Wells | 57 / 6 / 65 | 25.78% | 55 / 3 / 70 | 27.34% |
| Darwin | 67 / 3 / 58 | 28.12% | 67 / 6 / 55 | 33.59% |
| Darwin II | 61 / 3 / 64 | 26.04% | 63 / 5 / 60 | 29.69% |
| Doctor Strange | 55 / 5 / 68 | 25.78% | 56 / 8 / 64 | 29.56% |
| Doomsday | 60 / 11 / 57 | 34.38% | 62 / 4 / 62 | 35.55% |
| Doomsday II | 68 / 5 / 55 | 26.17% | 66 / 6 / 56 | 25.39% |
| Ensemble Bids · Hybrid Play | 72 / 4 / 52 | 33.85% | 65 / 4 / 59 | 27.73% |
| Hand Score · DQN | 71 / 6 / 51 | 31.25% | 65 / 7 / 56 | 29.30% |
| Hand Score · PPO | 75 / 4 / 49 | 30.47% | 74 / 5 / 49 | 29.56% |
| Hiruzen | 56 / 8 / 64 | 31.64% | 57 / 5 / 66 | 33.07% |
| Hybrid Bids · Ensemble Play | 59 / 5 / 64 | 27.21% | 54 / 5 / 69 | 28.52% |
| Hybrid · Mathematical/DQN | 72 / 8 / 48 | 35.16% | 72 / 4 / 52 | 39.84% |
| Hybrid · Mathematical/PPO | 69 / 4 / 55 | 28.12% | 66 / 4 / 58 | 28.52% |
| Kabuto | 62 / 8 / 58 | 25.78% | 67 / 6 / 55 | 28.52% |
| League Hybrid · Mathematical/DQN | 67 / 5 / 56 | 25.78% | 67 / 6 / 55 | 28.12% |
| League Hybrid · Mathematical/PPO | 83 / 5 / 40 | 42.97% | 77 / 4 / 47 | 38.28% |
| League Trained · DQN | 67 / 4 / 57 | 30.86% | 66 / 2 / 60 | 33.59% |
| League Trained · PPO | 61 / 2 / 65 | 29.69% | 66 / 3 / 59 | 30.08% |
| Match Win · DQN | 66 / 7 / 55 | 30.08% | 71 / 2 / 55 | 32.42% |
| Match Win · DQN · 1,000,000 | 85 / 1 / 42 | 35.16% | 78 / 2 / 48 | 33.59% |
| Match Win · DQN · 250,000 | 86 / 3 / 39 | 29.30% | 75 / 4 / 49 | 26.56% |
| Match Win · DQN · 500,000 | 87 / 4 / 37 | 33.59% | 85 / 1 / 42 | 29.69% |
| Match Win · DQN · 8,192 | 79 / 8 / 41 | 34.38% | 71 / 6 / 51 | 33.20% |
| Match Win · PPO | 68 / 8 / 52 | 32.81% | 70 / 8 / 50 | 27.73% |
| Match Win · PPO · 1,000,000 | 66 / 3 / 59 | 32.42% | 69 / 7 / 52 | 33.59% |
| Match Win · PPO · 250,000 | 74 / 2 / 52 | 33.98% | 72 / 2 / 54 | 33.98% |
| Match Win · PPO · 500,000 | 73 / 5 / 50 | 35.03% | 71 / 7 / 50 | 31.64% |
| Match Win · PPO · 8,192 | 67 / 2 / 59 | 26.82% | 71 / 2 / 55 | 28.39% |
| Mathematical · Monte Carlo | 96 / 5 / 27 | 41.02% | 80 / 4 / 44 | 37.11% |
| Naruto | 64 / 13 / 51 | 31.25% | 61 / 6 / 61 | 32.42% |
| Policy & Value Search · Generation 0 | 69 / 6 / 53 | 31.25% | 68 / 7 / 53 | 30.47% |
| Policy & Value Search · Generation 1 | 64 / 6 / 58 | 31.90% | 62 / 6 / 60 | 33.85% |
| Policy & Value Search · Generation 3 | 65 / 3 / 60 | 31.25% | 54 / 8 / 66 | 32.81% |
| Purely Mathematical | 96 / 1 / 31 | 39.06% | 83 / 5 / 40 | 30.08% |
| Purely Self Trained · DQN | 75 / 5 / 48 | 28.91% | 64 / 7 / 57 | 23.44% |
| Random | 128 / 0 / 0 | 35.16% | 128 / 0 / 0 | 36.72% |
| Shikamaru | 76 / 2 / 50 | 33.59% | 71 / 5 / 52 | 33.20% |
| Simulates Possible Outcomes | 96 / 7 / 25 | 35.16% | 95 / 4 / 29 | 40.62% |
| Simulates Possible Outcomes · 256 samples | 96 / 4 / 28 | 37.37% | 89 / 3 / 36 | 37.50% |
| Simulates Possible Outcomes · 4 samples | 99 / 5 / 24 | 36.72% | 91 / 2 / 35 | 32.03% |
| Simulates Possible Outcomes · 64 samples | 100 / 5 / 23 | 44.92% | 86 / 1 / 41 | 35.16% |
| The Penguin | 70 / 6 / 52 | 32.03% | 77 / 2 / 49 | 38.67% |
| Three Specialists | 73 / 10 / 45 | 33.59% | 68 / 5 / 55 | 26.56% |
| Tracks played cards, opponent bids, and missing suits | 102 / 2 / 24 | 37.76% | 95 / 0 / 33 | 37.89% |
| Trafalgar Law | 67 / 6 / 55 | 33.20% | 57 / 4 / 67 | 30.86% |
| Transformer | 60 / 6 / 62 | 26.56% | 58 / 7 / 63 | 30.08% |
| Trump + Play Specialists | 67 / 4 / 57 | 32.03% | 63 / 6 / 59 | 33.98% |
| Trump Specialist · Hybrid Play | 65 / 6 / 57 | 27.73% | 68 / 2 / 58 | 33.59% |
