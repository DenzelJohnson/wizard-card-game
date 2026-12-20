# Wizard · Gauntlet and Amazo results

[Evaluation plan](amazo-protocol.md) · [Training](../training/AMAZO.md) · [All statistics](amazo-results.json) · [Human trial](human-evaluation.md)

## Phase 15 · Unseen strategies

Each of the 17 entries played 384 matches against two held-out decision rules and a neural opponent. First-place credit splits equally on a tie. The last column compares scores with one designated opponent, even if a different player won. All results are simulated.

| Place | Model | First-place share | 95% interval | Mean score | Ahead / tied / behind the target |
|---:|---|---:|---:|---:|---:|
| 1 | Naruto | 30.38% | 26.25%–34.51% | 225.31 | 195 / 19 / 170 |
| 2 | Council of Wells | 30.21% | 26.66%–33.76% | 226.43 | 214 / 16 / 154 |
| 3 | Trump + Council | 29.77% | 26.27%–33.28% | 225.55 | 216 / 15 / 153 |
| 4 | Amazo S2 | 29.21% | 25.26%–33.17% | 223.39 | 213 / 18 / 153 |
| 5 | The Penguin | 28.52% | 25.22%–31.82% | 200.70 | 188 / 17 / 179 |
| 6 | Doomsday | 28.39% | 24.77%–32.00% | 223.78 | 209 / 16 / 159 |
| 7 | Bid + Council | 27.99% | 24.75%–31.23% | 200.16 | 188 / 17 / 179 |
| 8 | Darwin | 27.86% | 24.69%–31.04% | 223.83 | 207 / 16 / 161 |
| 9 | Blackbeard | 27.73% | 24.42%–31.04% | 199.53 | 187 / 16 / 181 |
| 10 | Darwin II | 27.69% | 23.74%–31.64% | 210.29 | 191 / 10 / 183 |
| 11 | Shikamaru | 27.60% | 23.96%–31.25% | 190.39 | 181 / 20 / 183 |
| 12 | Doomsday II | 27.56% | 23.92%–31.20% | 214.24 | 189 / 14 / 181 |
| 13 | Amazo without past hands | 27.43% | 24.06%–30.80% | 221.51 | 205 / 22 / 157 |
| 14 | Amazo S1 | 27.43% | 24.24%–30.62% | 219.06 | 205 / 16 / 163 |
| 15 | Trafalgar Law | 26.82% | 23.25%–30.40% | 218.65 | 203 / 14 / 167 |
| 16 | Amazo | 26.48% | 23.17%–29.78% | 214.43 | 199 / 16 / 169 |
| 17 | Doctor Strange | 24.91% | 21.28%–28.54% | 211.54 | 192 / 13 / 179 |

## What changed on matched deals?

Each cell shows the first model’s lead over the second in percentage points of first-place credit, followed by an approximate 95% interval. Each difference uses identical deals, seats and opposing policies. Four rotations count as one observation. Intervals are unadjusted for multiple comparisons.

| Comparison | Unseen | Familiar styles | Champions |
|---|---:|---:|---:|
| Darwin II minus Darwin | -0.17 [-4.43, +4.08] | -4.04 [-8.88, +0.80] | -1.56 [-7.25, +4.13] |
| Doomsday II minus Doomsday | -0.82 [-5.57, +3.92] | +2.84 [-2.70, +8.38] | -10.16 [-18.27, -2.04] |
| Amazo minus Amazo without past hands | -0.95 [-4.37, +2.46] | +2.84 [-1.61, +7.29] | -3.65 [-9.02, +1.73] |
| Amazo minus Darwin II | -1.22 [-5.99, +3.56] | +5.74 [+0.99, +10.50] | +0.26 [-5.62, +6.14] |
| Amazo minus Darwin | -1.39 [-5.40, +2.62] | +1.70 [-3.20, +6.61] | -1.30 [-8.29, +5.69] |
| Amazo S1 minus Amazo | +0.95 [-1.39, +3.30] | -1.14 [-4.43, +2.16] | +1.69 [-2.29, +5.67] |
| Amazo S2 minus Amazo | +2.73 [-0.84, +6.31] | -0.95 [-4.13, +2.24] | -2.60 [-8.97, +3.77] |
| Amazo S2 minus Amazo S1 | +1.78 [-1.82, +5.38] | +0.19 [-2.87, +3.25] | -4.30 [-9.75, +1.16] |

The history control removes all completed-hand records, including the original Darwin adviser’s past-hand input. It retains public scores and the current hand. The comparison measures the effect of access to past hands.

## Phase 15 · Familiar styles on new deals

Each model played 264 games against the eleven scripted styles at new intensities. Each row below covers all 11 targets.

| Place | Model | First-place share | 95% interval | Mean score | Ahead / tied / behind the target |
|---:|---|---:|---:|---:|---:|
| 1 | Amazo | 49.05% | 44.03%–54.08% | 235.27 | 227 / 2 / 35 |
| 2 | Amazo S2 | 48.11% | 43.08%–53.13% | 236.02 | 232 / 2 / 30 |
| 3 | Amazo S1 | 47.92% | 43.63%–52.20% | 235.61 | 227 / 3 / 34 |
| 4 | Darwin | 47.35% | 41.64%–53.06% | 235.30 | 230 / 5 / 29 |
| 5 | Amazo without past hands | 46.21% | 42.05%–50.38% | 234.85 | 228 / 3 / 33 |
| 6 | Doomsday II | 45.64% | 40.16%–51.13% | 229.39 | 233 / 4 / 27 |
| 7 | Shikamaru | 44.70% | 39.46%–49.94% | 219.55 | 216 / 8 / 40 |
| 8 | Darwin II | 43.31% | 38.46%–48.16% | 228.98 | 221 / 5 / 38 |
| 9 | Doctor Strange | 42.80% | 37.28%–48.33% | 229.89 | 232 / 2 / 30 |
| 10 | Doomsday | 42.80% | 37.41%–48.20% | 229.73 | 231 / 4 / 29 |
| 11 | The Penguin | 42.61% | 37.82%–47.40% | 221.44 | 222 / 6 / 36 |
| 12 | Trafalgar Law | 42.36% | 37.37%–47.35% | 226.86 | 225 / 5 / 34 |
| 13 | Blackbeard | 42.23% | 37.31%–47.16% | 221.93 | 223 / 5 / 36 |
| 14 | Trump + Council | 42.05% | 36.77%–47.33% | 232.20 | 227 / 5 / 32 |
| 15 | Bid + Council | 41.86% | 37.02%–46.69% | 221.06 | 222 / 6 / 36 |
| 16 | Council of Wells | 41.29% | 35.97%–46.60% | 231.70 | 227 / 5 / 32 |
| 17 | Naruto | 40.91% | 36.07%–45.74% | 227.61 | 225 / 4 / 35 |

## Phase 15 · Champions

Each entrant played 128 games against Blackbeard, Darwin and Council of Wells. When the entrant was one of these three, the two copies made independent decisions. This is a fixed opponent panel, separate from previous Champions seasons.

| Place | Model | First-place share | 95% interval | Mean score |
|---:|---|---:|---:|---:|
| 1 | Amazo without past hands | 28.91% | 23.70%–34.12% | 220.78 |
| 2 | Amazo S1 | 26.95% | 21.44%–32.47% | 214.84 |
| 3 | Darwin | 26.56% | 20.98%–32.14% | 218.12 |
| 4 | Doomsday | 26.17% | 19.91%–32.43% | 218.05 |
| 5 | Shikamaru | 26.17% | 21.33%–31.01% | 185.70 |
| 6 | Amazo | 25.26% | 20.19%–30.33% | 216.09 |
| 7 | Darwin II | 25.00% | 20.08%–29.92% | 203.83 |
| 8 | Doctor Strange | 24.22% | 18.40%–30.03% | 213.98 |
| 9 | The Penguin | 23.44% | 18.08%–28.80% | 192.66 |
| 10 | Council of Wells | 23.05% | 18.24%–27.86% | 224.45 |
| 11 | Trump + Council | 23.05% | 18.24%–27.86% | 224.22 |
| 12 | Amazo S2 | 22.66% | 16.79%–28.52% | 213.91 |
| 13 | Blackbeard | 22.66% | 17.11%–28.20% | 193.05 |
| 14 | Bid + Council | 22.66% | 17.11%–28.20% | 192.34 |
| 15 | Naruto | 22.27% | 17.02%–27.51% | 222.89 |
| 16 | Trafalgar Law | 22.27% | 16.79%–27.74% | 209.38 |
| 17 | Doomsday II | 16.02% | 10.17%–21.86% | 207.11 |

## Each target style

Each entry shows first-place share and the number of times the model outscored the named rival. The first four rows have 96 games each. The other rows have 24 games each. Individual styles are small samples.

| Target | Darwin | Amazo | Amazo S1 | Amazo S2 |
|---|---:|---:|---:|---:|
| Closer | 30.21% · 56/96 | 31.60% · 54/96 | 31.77% · 54/96 | 37.15% · 58/96 |
| Mimic | 27.60% · 50/96 | 24.83% · 51/96 | 26.91% · 49/96 | 26.22% · 52/96 |
| Reversal | 26.04% · 50/96 | 27.60% · 47/96 | 27.60% · 47/96 | 25.35% · 51/96 |
| Pressure | 27.60% · 51/96 | 21.88% · 47/96 | 23.44% · 55/96 | 28.12% · 52/96 |
| Gambler | 58.33% · 23/24 | 47.92% · 21/24 | 47.92% · 22/24 | 39.58% · 23/24 |
| Coward | 56.25% · 23/24 | 68.75% · 24/24 | 60.42% · 24/24 | 68.75% · 23/24 |
| Bully | 43.75% · 24/24 | 52.08% · 22/24 | 45.83% · 22/24 | 47.92% · 23/24 |
| Saboteur | 52.08% · 23/24 | 50.00% · 18/24 | 41.67% · 19/24 | 52.08% · 21/24 |
| Hoarder | 31.25% · 20/24 | 45.83% · 21/24 | 43.75% · 21/24 | 52.08% · 22/24 |
| Sprinter | 56.25% · 19/24 | 54.17% · 20/24 | 50.00% · 18/24 | 54.17% · 18/24 |
| Accountant | 33.33% · 19/24 | 37.50% · 20/24 | 41.67% · 20/24 | 33.33% · 20/24 |
| Wildcard | 54.17% · 22/24 | 45.83% · 22/24 | 52.08% · 22/24 | 41.67% · 22/24 |
| Chameleon | 50.00% · 19/24 | 54.17% · 21/24 | 50.00% · 21/24 | 50.00% · 21/24 |
| Beginner | 45.83% · 19/24 | 43.75% · 19/24 | 50.00% · 19/24 | 45.83% · 20/24 |
| Opportunist | 39.58% · 19/24 | 39.58% · 19/24 | 43.75% · 19/24 | 43.75% · 19/24 |

## Phases 10–14 · Development results

These 440 Gauntlet games per model informed the self-play curriculum. Every player also faced the same three fixed league opponents in 88 reference games. The reference field is small and uses different players than Champions. Trump + Council and Bid + Council replace only the named decision in Council of Wells with a Phase 9 specialist.

| Model | Gauntlet first-place share | Outscored target | Reference first-place share |
|---|---:|---:|---:|
| Darwin | 45.91% | 83.64% | 22.54% |
| Bid + Council | 44.39% | 79.77% | 31.06% |
| Doctor Strange | 44.32% | 82.73% | 22.16% |
| Blackbeard | 44.28% | 80.00% | 31.06% |
| Amazo | 44.20% | 81.59% | 31.25% |
| Amazo without past hands | 44.09% | 81.36% | 31.82% |
| Darwin II | 44.09% | 78.64% | 34.47% |
| Trafalgar Law | 43.64% | 82.95% | 24.24% |
| Doomsday II | 43.56% | 79.32% | 19.32% |
| The Penguin | 43.48% | 79.55% | 29.92% |
| Shikamaru | 43.26% | 75.23% | 27.27% |
| Amazo S1 | 42.84% | 82.05% | 31.82% |
| Amazo S2 | 42.27% | 82.50% | 28.41% |
| Doomsday | 41.36% | 82.50% | 21.97% |
| Trump + Council | 41.33% | 82.95% | 32.58% |
| Council of Wells | 41.10% | 82.73% | 31.44% |
| Naruto | 39.32% | 78.64% | 30.30% |

## Does past-hand history help?

First-place share with history minus share without it, in percentage points with approximate 95% intervals. The base comparison was planned. The two self-play comparisons were added after seeing the primary results and are exploratory. All three use the same deals and opponent seats. The additional [1,552 games](memory-games.jsonl) are excluded from the 17-entry rankings.

| Version | Unseen | Familiar styles | Champions |
|---|---:|---:|---:|
| Amazo | -0.95 [-4.37, +2.46] | +2.84 [-1.61, +7.29] | -3.65 [-9.02, +1.73] |
| Amazo S1 | -0.95 [-4.53, +2.62] | +0.95 [-2.53, +4.43] | -1.95 [-7.89, +3.98] |
| Amazo S2 | -1.74 [-5.76, +2.29] | +3.09 [-0.71, +6.90] | -2.73 [-9.12, +3.66] |

## Verification

Run `python3.12 -m wizard_ai.amazo_report` from the repository root to recompute the tables, verify schedules and check the published weights. Each score row stores the deal seed, target, three opponents, entrant and four rotations. Scores follow the order entrant, target, other two rivals.

[phase10](./phase10-games.jsonl) · [phase13](./phase13-games.jsonl) · [phase14a](./phase14a-games.jsonl) · [phase14b](./phase14b-games.jsonl) · [phase15](./phase15-games.jsonl)
