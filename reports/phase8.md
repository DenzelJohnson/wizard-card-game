# Phase 8 · Choosing an expert for each move

**No promotion.** The selector changed first-place share by **+1.47 [-1.00, +3.94]** percentage points against Phase 7 across the three matched fields. Its same-table gap against League Hybrid Mathematical/DQN was **+7.98 [+1.94, +14.01]** points.

The [protocol](phase8-protocol.md) preceded tournament scoring. The 9,660 scheduled games and 840 additional four-way games used four seats and the full 7 → 1 → 7 format. The verifier checked every replay. Tied winners divide one unit of first-place credit equally. These results cover simulated opponents only.

## Changing one player at a time

Each field uses 105 independent deals with four rotations per deal. The same opponents, seats and deals are used for each replacement. Fixed uses three benchmarks, elite cycles through seven strong rivals and mixed combines skill levels. The mean weights each field equally. The last column shows the selector’s lead over each alternative in percentage points. Brackets give 95% intervals using paired deals and independent field variances.

| Player | Fixed | Elite | Mixed | Mean | Selector minus player |
|---|---:|---:|---:|---:|---:|
| [Hybrid bids, ensemble plays](phase8/hybrid-bid.json) | 61.79% | 29.17% | 48.57% | 46.51% | -0.33 [-3.03, +2.36] |
| [Move Selector](phase8/move-selector.json) | 59.37% | 30.83% | 48.33% | 46.18% | — |
| [League Hybrid Mathematical/DQN](phase8/league-hybrid-dqn.json) | 62.50% | 24.52% | 48.81% | 45.28% | +0.90 [-1.65, +3.44] |
| [Opponent-Adaptive](phase8/opponent-adaptive.json) | 58.93% | 27.22% | 47.98% | 44.71% | +1.47 [-1.00, +3.94] |
| [Ensemble bids, hybrid plays](phase8/ensemble-bid.json) | 57.86% | 27.58% | 48.02% | 44.48% | +1.69 [-0.94, +4.33] |
| [Adaptive Ensemble](phase8/ensemble.json) | 53.65% | 30.04% | 48.29% | 43.99% | +2.18 [-0.33, +4.69] |

Both split players use their bidding expert for trump. Each expert has its original 64-sample budget. The selector evaluates both experts, so its search costs more per decision.

## Direct games and decision rule

With two other elite opponents at the table, the selector earned 31.55% of first-place credit and the hybrid earned 23.57%. The selector finished ahead of the hybrid 232 times, tied it 10 times and finished behind 178 times. The direct interval uses the two players’ credit on the same deals.

| Requirement for confirmation | Estimate and 95% interval (points) | Result |
|---|---:|---|
| Primary lower bound above zero | +1.47 [-1.00, +3.94] | Fail |
| Direct lower bound above zero | +7.98 [+1.94, +14.01] | Pass |
| Fixed gap against hybrid at least −3 points | -3.13 [-7.71, +1.44] | Fail |
| Elite gap against ensemble at least −3 points | +0.79 [-2.62, +4.21] | Pass |

## Four players at one table

This extra check uses 210 fresh deals starting at 9800000, each played four ways. It has no role in selection. Scores are saved in [player order](phase8-table.json) for every rotation. All secondary intervals are pointwise and exploratory.

| Player | First-place share | Selector minus player (points) |
|---|---:|---:|
| Adaptive Ensemble | 27.96% | -1.49 [-5.92, +2.95] |
| Opponent-Adaptive | 27.38% | -0.91 [-4.99, +3.16] |
| Move Selector | 26.47% | — |
| League Hybrid Mathematical/DQN | 18.19% | +8.27 [+4.50, +12.04] |

## What the selector learned

The experts disagreed on 90,859 of 452,371 observed decisions (20.1%) in 8,192 separate data-generation games. The original move matched a proposal 84,221 times. In every such case the replay reproduced the original hand score. The split by game yielded 68,281 training examples, 11,183 for validation and 11,395 held out. Validation chose `mlp-2`. The selector used the hybrid’s proposal in 43.1% of held-out disagreements.

| Decision | Disagreements | Hybrid chosen |
|---|---:|---:|
| Trump | 45 | 60.0% |
| Bid | 2,027 | 39.2% |
| Play | 9,323 | 43.8% |

The trump sample is small because the observed player must be the dealer, a Wizard must turn up and the experts must disagree. These rates describe which move the model picked. They do not measure accuracy.

### One-decision forecasts on the held-out matches

Values below are scaled forecast units per disagreement. Positive values favor the selector. The 95% intervals keep all decisions from a match together. They cannot be converted directly to win percentages.

| Alternative | Selector minus alternative |
|---|---:|
| Opponent-Adaptive | +0.245 [-0.038, +0.527] |
| Adaptive Ensemble | +0.191 [-0.085, +0.468] |
| League Hybrid Mathematical/DQN | +0.663 [+0.287, +1.040] |
| Ensemble bids, hybrid plays | +0.438 [+0.118, +0.759] |
| Hybrid bids, ensemble plays | +0.416 [+0.116, +0.716] |

The label estimates how changing one decision affects first-place credit after finishing the hand with fixed continuation policies. A sequence of selector decisions can lead to different positions, and its simulated opponents can behave differently in the tournament. Only the full games above measure actual first-place share.

[Training details and reproduction](../training/SELECTOR.md) · [Validation and holdout results](phase8-training.json) · [Frozen model](../research/weights/selector.json)
