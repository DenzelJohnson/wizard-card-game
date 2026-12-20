# Wizard AI tournament results

Recomputed with `python3.12 -m wizard_ai.research`. See the [protocol](elite-protocol.md) for the roster, fixed seeds, rotations and decision rule. Higher is better. Ties divide one unit of first-place credit.

## Player names

- The [eight returning players](elite-season.json) include the deployed reference `league-hybrid-dqn` and its neural guide `league-dqn`.
- [Hand and win](../training/MATCH-WIN.md) use the same search with different objectives. Numeric suffixes count additional match-reward training games. [Belief](belief.md) adds learned hidden-card probabilities.
- [Ensemble](ensemble.md) learns when to trust four experts. The [Transformer](transformer.md) learns from search demonstrations.
- [Zero](../training/ZERO.md) uses policy, value and belief search. Generation 0 has the original prior, with three later generations trained on their predecessors’ self-play.

## Development results

Each model played 140 games per field across 35 independently dealt matches with four rotations. The first three columns show first-place share. Direct shows the challenger and incumbent at the same table. The last column averages the elite and direct gaps against the incumbent in percentage points. The links include paired intervals, exact bids, scores and deal-level outcomes.

| Model | Fixed | Elite | Mixed | Direct vs incumbent | Mean gap |
|---|---:|---:|---:|---:|---:|
| [league-hybrid-dqn](screen/league-hybrid-dqn.json) | 55.36% | 26.79% | 45.12% | Reference | — |
| [ensemble](screen/ensemble.json) | 56.79% | 33.57% | 43.21% | 38.93% vs 20.00% | +12.86 |
| [league-dqn](screen/league-dqn.json) | 54.29% | 35.71% | 43.21% | 35.24% vs 22.86% | +10.65 |
| [zero-3](screen/zero-3.json) | 57.14% | 29.52% | 41.07% | 36.31% vs 24.17% | +7.44 |
| [zero-0](screen/zero-0.json) | 59.29% | 30.36% | 41.43% | 34.64% vs 24.29% | +6.96 |
| [ppo](screen/ppo.json) | 47.86% | 27.14% | 39.05% | 35.00% vs 21.43% | +6.96 |
| [transformer](screen/transformer.json) | 56.19% | 32.14% | 45.36% | 29.17% vs 21.67% | +6.43 |
| [hybrid-dqn](screen/hybrid-dqn.json) | 55.71% | 31.31% | 43.57% | 30.60% vs 22.38% | +6.37 |
| [zero-2](screen/zero-2.json) | 57.86% | 28.93% | 40.71% | 38.33% vs 27.98% | +6.25 |
| [hybrid-ppo](screen/hybrid-ppo.json) | 57.50% | 29.52% | 45.00% | 30.00% vs 22.14% | +5.30 |
| [win-ppo-8192](screen/win-ppo-8192.json) | 61.07% | 28.93% | 44.29% | 30.36% vs 22.74% | +4.88 |
| [hand-ppo](screen/hand-ppo.json) | 56.43% | 25.36% | 38.93% | 33.81% vs 22.62% | +4.88 |
| [win-ppo-250000](screen/win-ppo-250000.json) | 52.50% | 29.29% | 46.43% | 25.00% vs 21.31% | +3.10 |
| [league-hybrid-ppo](screen/league-hybrid-ppo.json) | 57.14% | 25.00% | 40.36% | 30.60% vs 22.62% | +3.10 |
| [zero-1](screen/zero-1.json) | 52.86% | 27.02% | 41.07% | 31.79% vs 27.50% | +2.26 |
| [hand-dqn](screen/hand-dqn.json) | 56.07% | 24.64% | 46.19% | 31.79% vs 27.86% | +0.89 |
| [win-ppo-1000000](screen/win-ppo-1000000.json) | 61.79% | 22.50% | 41.79% | 25.71% vs 25.60% | -2.08 |
| [win-dqn](screen/win-dqn.json) | 61.43% | 23.21% | 42.14% | 24.64% vs 25.71% | -2.32 |
| [win-ppo-500000](screen/win-ppo-500000.json) | 60.36% | 24.17% | 48.57% | 26.43% vs 28.81% | -2.50 |
| [win-dqn-8192](screen/win-dqn-8192.json) | 60.36% | 24.88% | 39.29% | 26.79% vs 30.00% | -2.56 |
| [win-dqn-500000](screen/win-dqn-500000.json) | 58.57% | 23.93% | 39.88% | 23.93% vs 27.14% | -3.04 |
| [win-ppo](screen/win-ppo.json) | 54.64% | 25.00% | 40.36% | 24.76% vs 29.29% | -3.15 |
| [belief-dqn](screen/belief-dqn.json) | 59.29% | 25.36% | 45.60% | 23.93% vs 29.64% | -3.57 |
| [win-dqn-250000](screen/win-dqn-250000.json) | 56.79% | 21.13% | 37.14% | 23.57% vs 25.24% | -3.66 |
| [belief-ppo](screen/belief-ppo.json) | 58.21% | 21.43% | 47.14% | 22.86% vs 28.10% | -5.30 |
| [win-dqn-1000000](screen/win-dqn-1000000.json) | 58.21% | 20.18% | 36.31% | 17.38% vs 28.81% | -9.02 |
| [math](screen/math.json) | 58.21% | 14.29% | 35.36% | 19.64% vs 31.07% | -11.96 |
| [flat](screen/flat.json) | 50.00% | 14.52% | 33.57% | 11.79% vs 33.57% | -17.02 |

## Controlled changes

Each cell is the change in the candidate’s own first-place share in percentage points, with its paired 95% interval. In the direct field the same incumbent is present in both sets of games. Intervals are exploratory, with no correction for the number of comparisons.

| Change | Fixed | Elite | Mixed | Direct |
|---|---:|---:|---:|---:|
| hand-dqn → win-dqn | +5.4 [-2.7, +13.4] | -1.4 [-11.0, +8.1] | -4.0 [-12.1, +4.0] | -7.1 [-15.3, +1.0] |
| win-dqn → win-dqn-8192 | -1.1 [-8.2, +6.1] | +1.7 [-7.4, +10.7] | -2.9 [-10.4, +4.7] | +2.1 [-7.6, +11.9] |
| win-dqn → belief-dqn | -2.1 [-8.6, +4.3] | +2.1 [-6.6, +10.9] | +3.5 [-4.9, +11.8] | -0.7 [-8.4, +7.0] |
| win-dqn-8192 → win-dqn-1000000 | -2.1 [-9.4, +5.2] | -4.7 [-13.2, +3.8] | -3.0 [-12.8, +6.8] | -9.4 [-15.4, -3.4] |
| hand-ppo → win-ppo | -1.8 [-10.9, +7.4] | -0.4 [-7.8, +7.1] | +1.4 [-7.4, +10.3] | -9.0 [-18.9, +0.8] |
| win-ppo → win-ppo-8192 | +6.4 [-1.7, +14.5] | +3.9 [-4.2, +12.0] | +3.9 [-4.6, +12.4] | +5.6 [-1.1, +12.3] |
| win-ppo → belief-ppo | +3.6 [-4.2, +11.4] | -3.6 [-11.5, +4.4] | +6.8 [-1.0, +14.6] | -1.9 [-9.9, +6.1] |
| win-ppo-8192 → win-ppo-1000000 | +0.7 [-6.6, +8.0] | -6.4 [-15.0, +2.1] | -2.5 [-9.3, +4.3] | -4.6 [-12.4, +3.1] |
| league-dqn → ensemble | +2.5 [-6.3, +11.3] | -2.1 [-9.9, +5.6] | +0.0 [-8.5, +8.5] | +3.7 [-3.9, +11.2] |
| league-dqn → transformer | +1.9 [-5.4, +9.2] | -3.6 [-13.6, +6.5] | +2.1 [-6.4, +10.7] | -6.1 [-14.1, +2.0] |
| zero-0 → zero-1 | -6.4 [-15.8, +2.9] | -3.3 [-9.9, +3.2] | -0.4 [-7.7, +7.0] | -2.9 [-11.2, +5.5] |
| zero-0 → zero-2 | -1.4 [-8.9, +6.0] | -1.4 [-9.6, +6.7] | -0.7 [-9.3, +7.9] | +3.7 [-4.0, +11.3] |
| zero-0 → zero-3 | -2.1 [-11.2, +6.9] | -0.8 [-10.0, +8.3] | -0.4 [-6.7, +6.0] | +1.7 [-8.8, +12.2] |

## Scaling decision

- DQN recorded -3.66, -3.04, -9.02 percentage points at 250k, 500k and 1M. Stop at one million under the stated criterion.
- PPO recorded +3.10, -2.50, -2.08 percentage points at 250k, 500k and 1M. Stop at one million under the stated criterion.

## Independent confirmation

The selection rule chose [ensemble](confirm/ensemble.json). Each field used 210 fresh deals and 840 games per entrant. The [incumbent](confirm/league-hybrid-dqn.json) was rotated through the same seats. Direct compares both at one table. Intervals are pointwise 95% estimates grouped by deal.

| Field | Finalist | Incumbent | Gap in percentage points | 95% interval |
|---|---:|---:|---:|---:|
| Fixed | 53.20% | 60.58% | -7.37 | [-10.83, -3.91] |
| Elite | 34.72% | 27.24% | +7.48 | [+4.06, +10.90] |
| Mixed | 44.15% | 42.62% | +1.53 | [-1.80, +4.86] |
| Direct | 32.58% | 23.75% | +8.83 | [+4.57, +13.09] |

The finalist did not pass the promotion rule. This study covers 21,420 field games plus 1,680 opening league games. No human games were included.
