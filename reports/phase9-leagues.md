# Wizard · Open, Elite and Champions rankings

**Move Selector** won Elite. **Adaptive Ensemble** won Champions. Of the eight Open leaders, 6 also finished in the Elite top eight.

Each cell shows the model’s rank and share of first-place credit in that league. The top 16 and top eight were both selected from the original Open standings. A dash means the player did not enter that league.

| Model | Open (52) | Elite (16) | Champions (8) |
|---|---:|---:|---:|
| Policy & Value Search · Generation 2 | #1 · 33.76% | #10 · 24.58% | #7 · 23.97% |
| Bid Specialist · Ensemble Play | #2 · 33.58% | #5 · 25.84% | #5 · 25.00% |
| Trump Specialist · Ensemble Play | #3 · 33.43% | #6 · 25.77% | #8 · 23.35% |
| Move Selector | #4 · 33.23% | #1 · 28.42% | #2 · 25.87% |
| Trump + Bid Specialists | #5 · 33.13% | #3 · 27.28% | #4 · 25.46% |
| Purely Self Trained · PPO | #6 · 32.92% | #7 · 25.24% | #3 · 25.64% |
| Opponent-Adaptive | #7 · 32.46% | #12 · 24.51% | #6 · 23.97% |
| Adaptive Ensemble | #8 · 32.34% | #2 · 27.74% | #1 · 26.74% |
| Bid + Play Specialists | #9 · 32.12% | #4 · 26.07% | — |
| Policy & Value Search · Generation 3 | #10 · 31.99% | #13 · 24.16% | — |
| League Trained · PPO | #11 · 31.94% | #9 · 24.80% | — |
| League Trained · DQN | #12 · 31.50% | #11 · 24.55% | — |
| Policy & Value Search · Generation 1 | #13 · 31.40% | #14 · 23.93% | — |
| Hand Score · DQN | #14 · 31.33% | #16 · 20.28% | — |
| Policy & Value Search · Generation 0 | #15 · 31.11% | #8 · 24.92% | — |
| Transformer | #16 · 31.10% | #15 · 21.90% | — |

## How the fields differ

| League | Matches | Games per model | Games per pair | Lineups tested |
|---|---:|---:|---:|---|
| [Open](phase9.md#all-models) | 14,144 | 1,088 | 64 | Balanced across all pairs |
| Elite | 7,280 | 1,820 | 364 | All 1,820 lineups, one deal set each |
| Champions | 3,640 | 1,820 | 780 | All 70 lineups, 13 deal sets each |

A game covers 13 hands from seven cards down to one and back to seven. Each four-player table plays the same deals four times with rotated seats. Tied winners share one unit of credit. Total points break exact ties in credit, then model ID. The average first-place share is 25% in each field. The roster changes between leagues, so a lower share can come with a higher rank.

The new leagues use fresh seeds, unchanged models and the Open search budgets. Approximate 95% intervals use variation across 455 sets of deals per model, with all four rotations kept together. Open used 16 cycles. Intervals describe each estimate separately and do not adjust for selection or multiple comparisons. The two leaders’ shared games below also include two other players. Their results cover a subset of the games used for ranking.

## Elite League

| Rank | Model | First-place share | 95% interval | Mean score | Solo wins | Tied first |
|---:|---|---:|---:|---:|---:|---:|
| 1 | Move Selector | 28.42% | 26.72%–30.11% | 221.17 | 483 | 70 |
| 2 | Adaptive Ensemble | 27.74% | 26.06%–29.42% | 222.66 | 475 | 62 |
| 3 | Trump + Bid Specialists | 27.28% | 25.60%–28.96% | 193.87 | 459 | 77 |
| 4 | Bid + Play Specialists | 26.07% | 24.48%–27.66% | 182.60 | 443 | 65 |
| 5 | Bid Specialist · Ensemble Play | 25.84% | 24.33%–27.36% | 194.90 | 439 | 65 |
| 6 | Trump Specialist · Ensemble Play | 25.77% | 24.03%–27.51% | 210.58 | 437 | 65 |
| 7 | Purely Self Trained · PPO | 25.24% | 23.70%–26.78% | 220.66 | 424 | 72 |
| 8 | Policy & Value Search · Generation 0 | 24.92% | 23.32%–26.52% | 212.73 | 422 | 64 |
| 9 | League Trained · PPO | 24.80% | 23.26%–26.33% | 215.74 | 419 | 66 |
| 10 | Policy & Value Search · Generation 2 | 24.58% | 23.03%–26.13% | 213.42 | 409 | 79 |
| 11 | League Trained · DQN | 24.55% | 22.94%–26.16% | 215.26 | 417 | 61 |
| 12 | Opponent-Adaptive | 24.51% | 22.86%–26.17% | 216.72 | 418 | 57 |
| 13 | Policy & Value Search · Generation 3 | 24.16% | 22.52%–25.80% | 210.56 | 411 | 59 |
| 14 | Policy & Value Search · Generation 1 | 23.93% | 22.30%–25.57% | 212.97 | 413 | 47 |
| 15 | Transformer | 21.90% | 20.31%–23.48% | 204.16 | 375 | 48 |
| 16 | Hand Score · DQN | 20.28% | 18.77%–21.80% | 203.51 | 337 | 66 |

In the 364 games they shared, Move Selector earned 30.91% of first-place credit and Adaptive Ensemble earned 26.60%. The difference was +4.30 percentage points (approximate 95% interval -2.17 to +10.78).

## Champions League

| Rank | Model | First-place share | 95% interval | Mean score | Solo wins | Tied first |
|---:|---|---:|---:|---:|---:|---:|
| 1 | Adaptive Ensemble | 26.74% | 25.18%–28.31% | 221.10 | 446 | 85 |
| 2 | Move Selector | 25.87% | 24.21%–27.53% | 221.40 | 437 | 70 |
| 3 | Purely Self Trained · PPO | 25.64% | 24.02%–27.26% | 219.41 | 432 | 71 |
| 4 | Trump + Bid Specialists | 25.46% | 23.95%–26.97% | 199.12 | 431 | 67 |
| 5 | Bid Specialist · Ensemble Play | 25.00% | 23.38%–26.63% | 193.24 | 418 | 77 |
| 6 | Opponent-Adaptive | 23.97% | 22.38%–25.55% | 216.46 | 401 | 71 |
| 7 | Policy & Value Search · Generation 2 | 23.97% | 22.36%–25.57% | 212.25 | 402 | 70 |
| 8 | Trump Specialist · Ensemble Play | 23.35% | 21.79%–24.90% | 213.35 | 392 | 68 |

Opponent-Adaptive and Policy & Value Search · Generation 2 tied on first-place credit. Mean score decided places 6 and 7.

In the 780 games they shared, Adaptive Ensemble earned 25.79% of first-place credit and Move Selector earned 26.13%. The difference was -0.34 percentage points (approximate 95% interval -4.16 to +3.47).

## Reproduce the comparison

[Frozen schedule](phase9-leagues-protocol.md) · [Open](phase9-ranking.json) · [Elite scores](phase9-elite.jsonl) · [Champions scores](phase9-champions.jsonl) · [Results](phase9-leagues.json)

Run from the repository root with Python 3.12 and Node 24. The first command verifies the published reports from the score sheets. The remaining commands replay the games into fresh files for comparison.

```sh
python3.12 -m wizard_ai.phase9_league_report
out=$(mktemp -d)
for league in elite champions; do
  python3.12 -m wizard_ai.phase9_leagues "$league" --out "$out/$league.jsonl"
  cmp "$out/$league.jsonl" "reports/phase9-$league.jsonl"
done
```
