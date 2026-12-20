# Phase 6.0 — policy and value search under hidden information

This is an AlphaZero-inspired experiment adapted to a four-seat game with secret bids, an undealt stock and shared first place. It starts with the League DQN scores and the fitted continuation model. A small network learns corrections to both from self-play. Each player gets a new tree at each real decision. No tree, sampled holding or future observation is reused by another seat.

## Search

The [search](../research/zero.ts) builds a pool of possible remaining hands consistent with the observer's known cards, each seat's capacity, public plays and void suits. It resamples that pool using the learned [hidden-card likelihood](../reports/belief.md). Rejection is bounded. In the rare event that no samples survive, it uses the legal policy prior and logs the event during data collection.

The search uses prior-weighted exploration (PUCT) at the acting player's decision nodes. For an edge with mean value Q, prior P and n visits from a parent with N visits, select the largest `Q + 0.58 P sqrt(1+N)/(1+n)`. An unvisited edge starts with the node's win estimate. Tree keys contain only the trump selection, publicly revealed bid vector and sequence of card plays after the root. Within a single tree the root view and the player's own earlier choices determine everything else. Opponents bid from their own simulated hands and respond with the existing tactical player. Secret bids become public only after everyone bids. The sampled opponent cards never enter the observer network.

Each trajectory expands at most one future decision. A new leaf contributes 40% neural value and 60% simulated end-of-hand match credit. A completed branch uses the end-of-hand estimate alone. At the last hand that estimate uses actual shared first-place credit. Earlier estimates use the round-specific score scales trained by [continuation.mjs](continuation.mjs). The same reward backs up to all visited observer edges. In a four-player game an opponent's loss does not imply our win.

## Self-play and checks

- Generation zero starts with clipped League DQN action gaps divided by 0.10 and a score-based win forecast. The network learns a shared state representation plus separate action and value outputs. All generations use the same frozen hidden-card estimator.
- In each generation the prior generation plays every seat for 1,536 training and 128 separate validation matches at 12 trajectories per voluntary decision. Root exploration mixes in 12% symmetric Dirichlet noise with concentration 1 per move. Actual training actions sample squared visit frequencies. The training target uses the original visit distribution. Evaluation chooses the most visited legal action, without noise, using 64 trajectories.
- The loss sums visit cross-entropy and binary cross-entropy on final split first-place credit. Each generation initializes from its predecessor and runs five epochs of AdamW. Training validation uses disjoint games and parity checks compare PyTorch and TypeScript before training and after each export. No holding or bid labels are passed to either network.
- The search simulates through one hand and uses an approximate opponent. This is an empirical strategy test. Good prediction of self-play visits is insufficient evidence of beating the deployed model.

## Reproduce

Use Node 24, Python 3.12 and [training dependencies](requirements.txt). Supply empty destinations. The training program removes its own temporary binary examples once verified. Each export is resumable at a generation boundary with `--start`. The challenge command reads the committed checkpoints under `research/weights`.

```sh
.venv/bin/python training/zero.py --work runs/zero --weights runs/zero/weights --reports runs/zero/reports
npx vitest run research/zero.test.ts
python3.12 -m wizard_ai.challenge league-hybrid-dqn zero-0 zero-1 zero-2 zero-3 --out runs/search-screen --workers 2
```

## Observed training results

The three runs produced 914,450 voluntary actions, 10,969,188 training trajectories and 7,381,323 expanded nodes. On 351 decisions (0.038%) no legal world passed rejection within the draw budget. The network still supplied a distribution over legal actions. All three saved checkpoints passed the Python to TypeScript parity check.

Each row compares the parent with the fitted checkpoint on the same 128 fresh validation games for that generation. Validation deals and the policies generating them differ between rows. Lower is better in both columns.

| Generation | Visit cross-entropy before → after | Match-credit MSE before → after |
| --- | ---: | ---: |
| [1](../reports/zero-1.json) | 0.77070 → 0.76525 | 0.12876 → 0.12688 |
| [2](../reports/zero-2.json) | 0.76889 → 0.76563 | 0.13498 → 0.13442 |
| [3](../reports/zero-3.json) | 0.76994 → 0.76829 | 0.12643 → 0.12645 |

The policy targets became slightly easier to predict after each update. Value error rose slightly on the third update. The tournament uses every generation, including the untrained residual baseline.
