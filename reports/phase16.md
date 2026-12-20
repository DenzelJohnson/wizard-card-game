# Phase 16 · How stable are the rankings?

The Open top 16 entered Elite. The Elite top eight entered Champions. Gauntlet entrants played the same opponents on the same deals. Each game covered 13 hands. Tied winners split first place equally.

[Interactive results](phase16.html) · [Full statistics](phase16.json) · [Score sheets](phase16-scores.zip) · [Frozen plan](phase16-protocol.md)

## Results

| Field | Full games | Games each | First | Second | Lead (pp) | Simultaneous 95% interval (pp) |
|---|---:|---:|---|---|---:|---:|
| [Open](#open) | 1,500,000 | 100,000 | Darwin (32.46%) | Darwin II (32.30%) | 0.16 | -0.62 to +0.94 |
| [Elite](#elite) | 100,000 | 25,000 | Council of Wells (25.95%) | Hiruzen (25.93%) | 0.02 | -1.12 to +1.17 |
| [Champions](#champions) | 100,000 | 50,000 | Hiruzen (25.79%) | Council of Wells (25.58%) | 0.20 | -0.50 to +0.91 |
| [Gauntlet](#gauntlet) | 1,700,000 | 100,000 | Doctor Strange (48.27%) | Darwin II (48.20%) | 0.06 | -0.48 to +0.61 |

## Independent repeats

Each row compares every pair of disjoint runs of the same length. The three rows per field reuse the underlying games at different scales. At the largest scale there are only two halves, so leader agreement is one observation. Spearman correlation measures how similarly the whole field ranks, from −1 (reverse) to 1 (identical). The last column is the average number of names in both top groups.

| Field | Games each per run | Runs | Mean rank correlation | Same winner | Top group in common |
|---|---:|---:|---:|---:|---:|
| Open | 944 | 100 | 0.890 | 8.5% | 10.85 of 16 |
| Open | 10,000 | 10 | 0.980 | 13.3% | 14.16 of 16 |
| Open | 50,000 | 2 | 0.995 | 100.0% | 15.00 of 16 |
| Elite | 1,800 | 10 | 0.375 | 4.4% | 4.67 of 8 |
| Elite | 2,500 | 10 | 0.441 | 13.3% | 5.31 of 8 |
| Elite | 12,500 | 2 | 0.909 | 0.0% | 8.00 of 8 |
| Champions | 1,820 | 10 | 0.080 | 24.4% | 1.20 of 3 |
| Champions | 5,000 | 10 | 0.210 | 33.3% | 1.40 of 3 |
| Champions | 25,000 | 2 | 0.619 | 0.0% | 2.00 of 3 |
| Gauntlet | 1,000 | 100 | 0.515 | 26.7% | 1.52 of 3 |
| Gauntlet | 10,000 | 10 | 0.876 | 46.7% | 2.62 of 3 |
| Gauntlet | 50,000 | 2 | 0.985 | 0.0% | 3.00 of 3 |

## Qualification and repeatability

* **Open** — Darwin led the first half and Darwin led the second. Wins across ten equal batches went to Darwin II (3), Hiruzen (2), Amazo S2 (2), Darwin (2), Kabuto (1).
  The first half alone would have advanced Policy & Value Search · Generation 1 in place of Policy & Value Search · Generation 0 from the second half.
* **Elite** — Council of Wells led the first half and Hiruzen led the second. Wins across ten equal batches went to Council of Wells (3), Blackbeard (3), Amazo S1 (1), Darwin II (1), Amazo (1), Hiruzen (1).
  Both halves selected the same qualifiers.
* **Champions** — Hiruzen led the first half and Council of Wells led the second. Wins across ten equal batches went to Hiruzen (6), The Penguin (1), Amazo S1 (1), Blackbeard (1), Council of Wells (1).
* **Gauntlet** — Doctor Strange led the first half and Darwin II led the second. Wins across ten equal batches went to Doctor Strange (6), Darwin II (4).

## How to read the tables

First-place share is a fraction of all games. The two half ranks use independent deals. Batch wins count leads in ten separate runs. The rank interval gives the range left after accounting for uncertainty in all pairwise gaps within that field. A tied share goes to the higher total score, then model ID.

The model intervals are approximate, pointwise 95% intervals. For each pair, the calculation subtracts twice the covariance on shared tables, or matched deals for the Gauntlet, from the sum of the two variances. The unit is the entire four-rotation deal set. The lead intervals above and rank bounds use a Bonferroni adjustment across all pairs in that competition. These conservative bounds are conditional on the qualifiers and tested opponents. Short repeats in the three leagues use complete balanced cycles within each shard. Every comparison is simulated.

## Open

| Rank | Player | First-place share | 95% interval | Mean score | Half ranks | Batch wins | Rank interval |
|---:|---|---:|---:|---:|---:|---:|---:|
| 1 | Darwin | 32.46% | 32.21%–32.72% | 221.33 | 1 / 1 | 2 | 1–9 |
| 2 | Darwin II | 32.30% | 32.05%–32.56% | 209.17 | 4 / 2 | 3 | 1–10 |
| 3 | Hiruzen | 32.28% | 32.02%–32.53% | 221.65 | 2 / 3 | 2 | 1–10 |
| 4 | Amazo S2 | 32.18% | 31.92%–32.43% | 218.68 | 3 / 6 | 2 | 1–11 |
| 5 | Council of Wells | 32.13% | 31.88%–32.39% | 221.49 | 5 / 5 | 0 | 1–11 |
| 6 | Kabuto | 32.09% | 31.83%–32.34% | 199.12 | 7 / 4 | 1 | 1–11 |
| 7 | The Penguin | 31.93% | 31.68%–32.18% | 198.90 | 6 / 9 | 0 | 1–13 |
| 8 | Blackbeard | 31.84% | 31.58%–32.09% | 198.98 | 9 / 7 | 0 | 1–16 |
| 9 | Amazo S1 | 31.76% | 31.51%–32.01% | 215.50 | 10 / 8 | 0 | 1–16 |
| 10 | Amazo | 31.63% | 31.38%–31.88% | 212.19 | 8 / 11 | 0 | 2–17 |
| 11 | Amazo without past hands | 31.50% | 31.25%–31.75% | 217.84 | 11 / 10 | 0 | 4–17 |
| 12 | Three Specialists | 31.18% | 30.93%–31.43% | 192.31 | 14 / 13 | 0 | 7–20 |
| 13 | Shikamaru | 31.17% | 30.92%–31.42% | 192.37 | 16 / 12 | 0 | 7–20 |
| 14 | Doctor Strange | 31.15% | 30.90%–31.41% | 214.25 | 15 / 14 | 0 | 8–20 |
| 15 | Policy & Value Search · Generation 3 | 31.15% | 30.89%–31.40% | 214.01 | 13 / 15 | 0 | 8–20 |
| 16 | Policy & Value Search · Generation 1 | 31.12% | 30.86%–31.37% | 214.75 | 12 / 17 | 0 | 8–20 |
| 17 | Policy & Value Search · Generation 0 | 30.98% | 30.73%–31.24% | 214.63 | 17 / 16 | 0 | 10–20 |
| 18 | Hybrid Bids · Ensemble Play | 30.68% | 30.43%–30.93% | 215.44 | 18 / 18 | 0 | 12–23 |
| 19 | Doomsday | 30.56% | 30.31%–30.81% | 217.70 | 19 / 19 | 0 | 12–24 |
| 20 | Trafalgar Law | 30.50% | 30.25%–30.75% | 215.42 | 20 / 20 | 0 | 12–24 |
| 21 | League Trained · DQN | 30.07% | 29.82%–30.32% | 215.30 | 21 / 21 | 0 | 18–27 |
| 22 | League Trained · PPO | 29.99% | 29.74%–30.24% | 218.01 | 23 / 22 | 0 | 18–27 |
| 23 | Doomsday II | 29.96% | 29.71%–30.21% | 211.41 | 22 / 23 | 0 | 18–27 |
| 24 | Card Play Specialist | 29.81% | 29.56%–30.06% | 209.39 | 24 / 24 | 0 | 19–27 |
| 25 | Naruto | 29.73% | 29.49%–29.98% | 217.61 | 26 / 25 | 0 | 21–27 |
| 26 | Purely Self Trained · DQN | 29.73% | 29.48%–29.98% | 215.33 | 25 / 26 | 0 | 21–27 |
| 27 | Trump + Play Specialists | 29.68% | 29.43%–29.93% | 208.99 | 27 / 27 | 0 | 21–28 |
| 28 | Ensemble Bids · Hybrid Play | 28.93% | 28.68%–29.18% | 214.67 | 28 / 28 | 0 | 27–29 |
| 29 | Transformer | 28.61% | 28.36%–28.86% | 212.65 | 29 / 29 | 0 | 28–30 |
| 30 | Hybrid · Mathematical/DQN | 27.85% | 27.60%–28.10% | 210.66 | 30 / 30 | 0 | 29–35 |
| 31 | Hybrid · Mathematical/PPO | 27.66% | 27.41%–27.91% | 211.50 | 31 / 31 | 0 | 30–36 |
| 32 | League Hybrid · Mathematical/DQN | 27.50% | 27.25%–27.75% | 209.48 | 32 / 35 | 0 | 30–37 |
| 33 | Hand Score · PPO | 27.47% | 27.22%–27.72% | 211.19 | 34 / 32 | 0 | 30–38 |
| 34 | Hand Score · DQN | 27.40% | 27.16%–27.65% | 209.40 | 33 / 33 | 0 | 30–38 |
| 35 | Trump Specialist · Hybrid Play | 27.29% | 27.04%–27.54% | 208.95 | 35 / 34 | 0 | 30–42 |
| 36 | League Hybrid · Mathematical/PPO | 27.07% | 26.82%–27.32% | 210.80 | 36 / 36 | 0 | 31–43 |
| 37 | Match Win · PPO · 8,192 | 26.77% | 26.53%–27.02% | 189.44 | 37 / 40 | 0 | 32–44 |
| 38 | Match Win · PPO · 1,000,000 | 26.74% | 26.48%–26.99% | 188.07 | 38 / 38 | 0 | 33–44 |
| 39 | Match Win · DQN | 26.64% | 26.38%–26.89% | 187.66 | 42 / 37 | 0 | 35–44 |
| 40 | Match Win · PPO · 500,000 | 26.63% | 26.38%–26.88% | 188.06 | 40 / 41 | 0 | 35–44 |
| 41 | Match Win · PPO · 250,000 | 26.62% | 26.37%–26.88% | 188.40 | 41 / 39 | 0 | 35–44 |
| 42 | Match Win · PPO | 26.61% | 26.36%–26.86% | 189.51 | 39 / 42 | 0 | 35–44 |
| 43 | Belief Search · PPO | 26.37% | 26.12%–26.62% | 188.87 | 43 / 43 | 0 | 36–44 |
| 44 | Belief Search · DQN | 26.25% | 26.01%–26.50% | 186.70 | 44 / 44 | 0 | 37–44 |
| 45 | Match Win · DQN · 8,192 | 25.34% | 25.09%–25.58% | 180.20 | 45 / 45 | 0 | 45–45 |
| 46 | Match Win · DQN · 1,000,000 | 23.28% | 23.03%–23.52% | 160.40 | 46 / 46 | 0 | 46–48 |
| 47 | Match Win · DQN · 500,000 | 23.24% | 23.00%–23.49% | 166.42 | 47 / 47 | 0 | 46–48 |
| 48 | Match Win · DQN · 250,000 | 22.67% | 22.43%–22.91% | 165.73 | 48 / 48 | 0 | 46–48 |
| 49 | Purely Mathematical | 16.74% | 16.52%–16.96% | 175.90 | 49 / 49 | 0 | 49–50 |
| 50 | Mathematical · Monte Carlo | 16.63% | 16.41%–16.85% | 175.38 | 50 / 50 | 0 | 49–50 |
| 51 | Simulates Possible Outcomes · 256 samples | 12.62% | 12.42%–12.81% | 162.47 | 51 / 51 | 0 | 51–51 |
| 52 | Simulates Possible Outcomes · 64 samples | 11.99% | 11.79%–12.18% | 160.70 | 52 / 52 | 0 | 52–52 |
| 53 | Simulates Possible Outcomes | 11.00% | 10.81%–11.19% | 155.15 | 53 / 53 | 0 | 53–53 |
| 54 | Tracks played cards, opponent bids, and missing suits | 9.78% | 9.61%–9.96% | 154.38 | 54 / 54 | 0 | 54–54 |
| 55 | Simulates Possible Outcomes · 4 samples | 8.95% | 8.77%–9.12% | 145.98 | 55 / 55 | 0 | 55–55 |
| 56 | Bidding, trump and trick management | 8.06% | 7.90%–8.22% | 148.65 | 56 / 56 | 0 | 56–56 |
| 57 | Classic Medium | 6.16% | 6.02%–6.30% | 132.91 | 57 / 57 | 0 | 57–57 |
| 58 | Card-strength Calculations | 1.57% | 1.50%–1.65% | 79.24 | 58 / 58 | 0 | 58–58 |
| 59 | Classic Easy | 0.00% | 0.00%–0.01% | -138.85 | 59 / 60 | 0 | 59–60 |
| 60 | Random | 0.00% | 0.00%–0.00% | -139.04 | 60 / 59 | 0 | 59–60 |

## Elite

| Rank | Player | First-place share | 95% interval | Mean score | Half ranks | Batch wins | Rank interval |
|---:|---|---:|---:|---:|---:|---:|---:|
| 1 | Council of Wells | 25.95% | 25.51%–26.39% | 218.76 | 1 / 2 | 3 | 1–13 |
| 2 | Hiruzen | 25.93% | 25.49%–26.36% | 219.12 | 2 / 1 | 1 | 1–13 |
| 3 | Blackbeard | 25.68% | 25.24%–26.12% | 191.78 | 3 / 3 | 3 | 1–13 |
| 4 | Amazo S1 | 25.53% | 25.11%–25.96% | 212.75 | 4 / 7 | 1 | 1–13 |
| 5 | Amazo S2 | 25.52% | 25.10%–25.95% | 216.05 | 5 / 6 | 0 | 1–13 |
| 6 | Amazo | 25.41% | 24.98%–25.84% | 208.19 | 7 / 4 | 1 | 1–13 |
| 7 | The Penguin | 25.36% | 24.93%–25.79% | 191.41 | 8 / 5 | 0 | 1–13 |
| 8 | Darwin II | 25.31% | 24.87%–25.75% | 203.04 | 6 / 8 | 1 | 1–13 |
| 9 | Three Specialists | 25.09% | 24.67%–25.52% | 184.00 | 11 / 9 | 0 | 1–13 |
| 10 | Kabuto | 25.06% | 24.62%–25.49% | 190.91 | 10 / 11 | 0 | 1–13 |
| 11 | Amazo without past hands | 25.04% | 24.61%–25.46% | 214.05 | 12 / 10 | 0 | 1–13 |
| 12 | Darwin | 25.00% | 24.56%–25.43% | 217.25 | 9 / 13 | 0 | 1–13 |
| 13 | Shikamaru | 24.84% | 24.40%–25.27% | 185.27 | 13 / 12 | 0 | 1–14 |
| 14 | Policy & Value Search · Generation 1 | 23.77% | 23.33%–24.20% | 210.18 | 14 / 14 | 0 | 13–16 |
| 15 | Doctor Strange | 23.34% | 22.91%–23.77% | 209.80 | 16 / 15 | 0 | 14–16 |
| 16 | Policy & Value Search · Generation 3 | 23.18% | 22.75%–23.62% | 208.57 | 15 / 16 | 0 | 14–16 |

## Champions

| Rank | Player | First-place share | 95% interval | Mean score | Half ranks | Batch wins | Rank interval |
|---:|---|---:|---:|---:|---:|---:|---:|
| 1 | Hiruzen | 25.79% | 25.49%–26.08% | 221.80 | 1 / 2 | 6 | 1–2 |
| 2 | Council of Wells | 25.58% | 25.29%–25.88% | 221.32 | 2 / 1 | 1 | 1–4 |
| 3 | Darwin II | 24.98% | 24.68%–25.28% | 205.34 | 3 / 5 | 0 | 2–8 |
| 4 | Blackbeard | 24.91% | 24.61%–25.21% | 192.65 | 5 / 4 | 1 | 2–8 |
| 5 | Amazo S2 | 24.85% | 24.55%–25.14% | 218.62 | 7 / 3 | 0 | 3–8 |
| 6 | Amazo S1 | 24.74% | 24.45%–25.04% | 215.02 | 4 / 6 | 1 | 3–8 |
| 7 | The Penguin | 24.59% | 24.29%–24.88% | 193.39 | 6 / 8 | 1 | 3–8 |
| 8 | Amazo | 24.56% | 24.27%–24.86% | 211.05 | 8 / 7 | 0 | 3–8 |

## Gauntlet

| Rank | Player | First-place share | 95% interval | Mean score | Half ranks | Batch wins | Rank interval |
|---:|---|---:|---:|---:|---:|---:|---:|
| 1 | Doctor Strange | 48.27% | 48.00%–48.54% | 228.33 | 1 / 2 | 6 | 1–2 |
| 2 | Darwin II | 48.20% | 47.93%–48.47% | 225.59 | 2 / 1 | 4 | 1–2 |
| 3 | Darwin | 47.74% | 47.47%–48.01% | 233.58 | 3 / 3 | 0 | 3–3 |
| 4 | Amazo without past hands | 46.87% | 46.60%–47.14% | 229.65 | 4 / 5 | 0 | 4–7 |
| 5 | Amazo | 46.86% | 46.59%–47.12% | 225.97 | 5 / 4 | 0 | 4–7 |
| 6 | Amazo S2 | 46.64% | 46.37%–46.91% | 228.86 | 7 / 6 | 0 | 4–10 |
| 7 | Amazo S1 | 46.64% | 46.37%–46.91% | 227.30 | 6 / 7 | 0 | 4–10 |
| 8 | The Penguin | 46.37% | 46.10%–46.63% | 216.05 | 9 / 8 | 0 | 6–13 |
| 9 | Kabuto | 46.36% | 46.10%–46.63% | 216.02 | 8 / 9 | 0 | 6–13 |
| 10 | Blackbeard | 46.35% | 46.08%–46.62% | 215.99 | 10 / 10 | 0 | 6–13 |
| 11 | Shikamaru | 46.16% | 45.89%–46.43% | 210.93 | 11 / 11 | 0 | 8–15 |
| 12 | Hiruzen | 46.11% | 45.84%–46.37% | 229.83 | 13 / 12 | 0 | 8–15 |
| 13 | Council of Wells | 46.10% | 45.83%–46.37% | 229.85 | 12 / 13 | 0 | 8–15 |
| 14 | Trafalgar Law | 45.89% | 45.61%–46.16% | 228.42 | 15 / 14 | 0 | 11–15 |
| 15 | Doomsday | 45.69% | 45.42%–45.96% | 229.52 | 14 / 15 | 0 | 11–15 |
| 16 | Doomsday II | 44.28% | 44.02%–44.55% | 223.14 | 16 / 16 | 0 | 16–16 |
| 17 | Naruto | 43.06% | 42.79%–43.33% | 224.58 | 17 / 17 | 0 | 17–17 |

## Outscoring the targeted opponent

The first percentage measures how often the model scored strictly higher than the designated personality. First-place share measures how often it won the table. Each row selects the highest observed outscore rate for that style.

| Target | Best outscore rate | Player | Games | First-place share |
|---|---:|---|---:|---:|
| Gambler | 93.47% | Darwin | 9,092 | 50.06% |
| Coward | 90.76% | Darwin | 9,092 | 48.43% |
| Bully | 90.35% | Darwin | 9,092 | 49.04% |
| Saboteur | 80.82% | Darwin | 9,092 | 47.56% |
| Hoarder | 78.02% | Darwin | 9,092 | 44.95% |
| Sprinter | 75.45% | Darwin | 9,092 | 46.55% |
| Accountant | 81.13% | Darwin | 9,092 | 47.42% |
| Wildcard | 88.70% | Darwin | 9,092 | 48.47% |
| Chameleon | 84.80% | Darwin | 9,088 | 47.38% |
| Beginner | 89.90% | Darwin | 9,088 | 48.91% |
| Opportunist | 77.82% | Darwin | 9,088 | 46.32% |

## Reproduce

From the repository root with Python 3.12, run `python3.12 -m wizard_ai.phase16_report` to recount the archived scores. Use `python3.12 -m wizard_ai.phase16_verify reports/phase16-scores.zip` with Node 24.24.0 x64 to replay a predetermined table from each shard through the original Python simulator. The manual workflow reproduces all four competitions. See the [protocol](phase16-protocol.md) for schedules and score encoding.
