# Phase 7 · Opponent-Adaptive

Opponent-Adaptive estimates each rival’s playing style using completed bids and tricks. At each new hand it chooses between Adaptive Ensemble and League Hybrid Mathematical/DQN. See the [training guide](../training/OPPONENT.md) and [classifier validation](phase7-training.json).

The three experiments contain 25,420 verified four-player games. Tied winners divide one unit of first-place credit. Gaps and paired 95% intervals are in percentage points, grouping all four rotations by deal. These are pointwise intervals across many comparisons. A positive estimate alone does not establish a reliable advantage.

## Fresh comparisons

The first three rows replace only the tested player against identical rivals. Each field uses 105 fresh deals with four seat rotations. The last row compares both challengers on the same schedule against the incumbent and two elite rivals. The incumbent column in that row shows its share when playing Opponent-Adaptive. Each link includes the complete per-deal results.

| Field | [Opponent-Adaptive](phase7/opponent-adaptive.json) | [Adaptive Ensemble](phase7/ensemble.json) | [League Hybrid DQN](phase7/league-hybrid-dqn.json) | Adaptive minus Ensemble | Adaptive minus League Hybrid DQN |
|---|---:|---:|---:|---:|---:|
| Fixed | 54.25% | 52.02% | 57.26% | +2.22 [-1.83, +6.28] | -3.02 [-7.75, +1.72] |
| Elite | 32.34% | 35.60% | 26.63% | -3.25 [-6.01, -0.49] | +5.71 [+1.75, +9.68] |
| Mixed | 46.79% | 48.81% | 47.62% | -2.02 [-5.49, +1.44] | -0.83 [-6.03, +4.36] |
| Direct | 30.52% | 33.85% | 24.96% | -3.33 [-7.56, +0.89] | +5.56 [+0.26, +10.85] |

## Browser rankings

The dropdown uses the [historical fixed schedule](phase7-panel.json). Every browser policy played the same 200 deals in four seats against Intermediate, Advanced and Statistical. Medium keeps its original menu order. Hard is ordered by first-place share. Higher rank here need not predict better play against elite opponents.

| Rank | Model ID | Mode | First-place share | Average points | Exact bids |
|---:|---|---|---:|---:|---:|
| 1 | `league-hybrid-dqn` | Hard | 59.88% | 235.89 | 74.40% |
| 2 | `hybrid-dqn` | Hard | 58.29% | 233.49 | 73.81% |
| 2 | `league-hybrid-ppo` | Hard | 58.29% | 233.06 | 73.54% |
| 4 | `hybrid-ppo` | Hard | 57.25% | 236.30 | 73.92% |
| 5 | `opponent-adaptive` | Hard | 55.69% | 229.89 | 73.07% |
| 6 | `math` | Hard | 55.52% | 224.30 | 73.71% |
| 7 | `flat` | Hard | 54.94% | 224.72 | 73.80% |
| 8 | `ensemble` | Hard | 53.25% | 222.49 | 71.22% |
| 9 | `league-dqn` | Hard | 50.52% | 221.00 | 71.93% |
| 10 | `ppo` | Hard | 48.56% | 211.57 | 68.82% |
| 11 | `league-ppo` | Hard | 47.85% | 214.07 | 69.44% |
| 12 | `dqn` | Hard | 47.15% | 215.18 | 70.47% |
| 13 | `stat-256` | Medium | 39.19% | 190.19 | 68.94% |
| 14 | `stat-64` | Medium | 37.27% | 186.35 | 68.13% |
| 15 | `statistical` | Medium | 33.04% | 178.40 | 66.44% |
| 16 | `stat-4` | Medium | 24.67% | 161.78 | 63.44% |
| 17 | `advanced` | Medium | 21.42% | 147.76 | 60.39% |
| 18 | `intermediate` | Medium | 15.06% | 130.96 | 56.83% |
| 19 | `classic-medium` | Medium | 14.75% | 125.96 | 57.82% |
| 20 | `basic` | Medium | 3.67% | 54.41 | 45.99% |
| 21 | `random` | Benchmark | 0.00% | -135.28 | 22.32% |
| 21 | `classic-easy` | Easy | 0.00% | -136.55 | 22.12% |

## Direct games against the full roster

Opponent-Adaptive earned 33.82% of first-place credit across 3,200 games. It had higher credit than 32 of 40 rivals in shared games. The interval cleared zero in its favor against 21 rivals and in the other direction against 0. These comparisons include all prior browser and research policies.

Every rival appeared in 60 independently dealt matches rotated through four seats, for 240 shared games. Each game appears in three rows. The two other opponents vary, so compare the two shares within a row. Ahead, tied and behind count final score comparisons between the two players. The [raw scores](phase7-direct.json) store each seed, three rival IDs and four score vectors in challenger-then-rivals order.

| Rival | Opponent-Adaptive | Rival share | Gap [95% interval] | Ahead / tied / behind |
|---|---:|---:|---:|---:|
| `ppo` | 28.61% | 34.44% | -5.83 [-14.60, +2.93] | 113 / 12 / 115 |
| `zero-1` | 29.93% | 34.03% | -4.10 [-12.67, +4.48] | 111 / 15 / 114 |
| `zero-3` | 27.08% | 30.83% | -3.75 [-13.04, +5.54] | 111 / 12 / 117 |
| `win-dqn-8192` | 27.22% | 29.51% | -2.29 [-10.48, +5.89] | 123 / 10 / 107 |
| `zero-2` | 30.56% | 32.85% | -2.29 [-10.64, +6.06] | 111 / 13 / 116 |
| `zero-0` | 31.91% | 33.65% | -1.74 [-10.03, +6.56] | 108 / 7 / 125 |
| `league-dqn` | 31.04% | 32.64% | -1.60 [-11.13, +7.93] | 115 / 7 / 118 |
| `league-hybrid-dqn` | 31.67% | 32.85% | -1.18 [-9.29, +6.93] | 123 / 7 / 110 |
| `hybrid-dqn` | 29.69% | 29.27% | +0.42 [-8.30, +9.13] | 123 / 13 / 104 |
| `league-hybrid-ppo` | 29.17% | 28.33% | +0.83 [-7.66, +9.33] | 108 / 10 / 122 |
| `hybrid-ppo` | 31.87% | 30.63% | +1.25 [-7.48, +9.98] | 115 / 12 / 113 |
| `ensemble` | 32.92% | 30.83% | +2.08 [-6.60, +10.76] | 117 / 8 / 115 |
| `dqn` | 32.29% | 29.58% | +2.71 [-5.95, +11.37] | 120 / 8 / 112 |
| `win-ppo-1000000` | 28.75% | 26.04% | +2.71 [-5.08, +10.50] | 126 / 14 / 100 |
| `hand-dqn` | 31.87% | 27.50% | +4.38 [-4.76, +13.51] | 131 / 6 / 103 |
| `win-ppo-500000` | 33.96% | 29.38% | +4.58 [-6.31, +15.48] | 124 / 8 / 108 |
| `transformer` | 37.50% | 32.29% | +5.21 [-3.78, +14.20] | 125 / 9 / 106 |
| `win-ppo-8192` | 33.12% | 27.08% | +6.04 [-2.89, +14.98] | 140 / 7 / 93 |
| `hand-ppo` | 31.25% | 24.72% | +6.53 [-2.48, +15.54] | 129 / 11 / 100 |
| `win-ppo-250000` | 34.38% | 25.83% | +8.54 [+0.94, +16.15] | 136 / 10 / 94 |
| `win-dqn` | 33.75% | 25.00% | +8.75 [+0.35, +17.15] | 140 / 9 / 91 |
| `league-ppo` | 36.04% | 26.67% | +9.38 [+1.84, +16.91] | 137 / 4 / 99 |
| `win-dqn-250000` | 30.42% | 20.42% | +10.00 [+2.19, +17.81] | 148 / 9 / 83 |
| `win-dqn-1000000` | 33.54% | 23.26% | +10.28 [+1.00, +19.55] | 144 / 7 / 89 |
| `win-ppo` | 31.46% | 20.97% | +10.49 [+3.10, +17.87] | 134 / 10 / 96 |
| `belief-ppo` | 33.68% | 22.01% | +11.67 [+3.75, +19.58] | 149 / 9 / 82 |
| `win-dqn-500000` | 34.58% | 22.29% | +12.29 [+3.68, +20.90] | 151 / 6 / 83 |
| `belief-dqn` | 36.39% | 22.92% | +13.47 [+4.78, +22.16] | 139 / 9 / 92 |
| `math` | 36.04% | 17.08% | +18.96 [+10.65, +27.27] | 147 / 17 / 76 |
| `flat` | 35.42% | 15.00% | +20.42 [+13.26, +27.57] | 158 / 9 / 73 |
| `stat-256` | 34.17% | 11.88% | +22.29 [+13.99, +30.59] | 161 / 6 / 73 |
| `stat-64` | 35.73% | 13.23% | +22.50 [+14.98, +30.02] | 163 / 10 / 67 |
| `statistical` | 37.71% | 13.54% | +24.17 [+17.95, +30.38] | 169 / 9 / 62 |
| `intermediate` | 37.50% | 5.62% | +31.87 [+25.73, +38.02] | 182 / 9 / 49 |
| `advanced` | 42.29% | 7.57% | +34.72 [+28.87, +40.57] | 181 / 8 / 51 |
| `stat-4` | 42.71% | 6.46% | +36.25 [+29.75, +42.75] | 181 / 5 / 54 |
| `classic-easy` | 36.67% | 0.00% | +36.67 [+31.40, +41.94] | 240 / 0 / 0 |
| `classic-medium` | 42.08% | 5.14% | +36.94 [+30.01, +43.88] | 186 / 10 / 44 |
| `random` | 37.43% | 0.00% | +37.43 [+31.47, +43.39] | 240 / 0 / 0 |
| `basic` | 40.42% | 1.04% | +39.38 [+33.64, +45.11] | 221 / 2 / 17 |
