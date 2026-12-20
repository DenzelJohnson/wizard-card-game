# Training Kakashi and Kakashi II

[Results](../reports/phase17.md) · [Frozen protocol](../reports/phase17-protocol.md) · [Training measurements](../reports/phase17-training.json)

Hiruzen chooses trump in both models. For bids and card play each hybrid asks Hiruzen
and its Darwin parent for a move. If they disagree, a learned function predicts the
value of switching from Hiruzen’s move to the other proposal. A positive prediction
selects the Darwin proposal. The public history and the acting player's own hand
are the only game information available to the selectors.

| Research ID | Parents | Fitted selector | Fit / validation / held-out disagreements | Held-out decisions by parent |
|---|---|---|---:|---|
| `kakashi` | Hiruzen and Darwin | Ridge regression | 14,689 / 2,453 / 2,554 | 1,049 Hiruzen and 1,505 Darwin |
| `kakashi-2` | Hiruzen and Darwin II | Three neural networks, two epochs each | 20,413 / 3,448 / 3,473 | 1,136 Hiruzen and 2,337 Darwin II |

Among the 432 disputed bids in the held-out set, Kakashi chose Darwin’s bid
321 times (74%). It chose Darwin’s play in 1,184 of 2,122 disagreements (56%).
Kakashi II chose Darwin II in 481 of 720 disputed bids (67%) and 1,856 of 2,753
disputed plays (67%). These percentages exclude agreements and forced moves.

The [proposal code](../research/kakashiInput.ts) reuses Darwin's ensemble proposal for
Kakashi. For Kakashi II, Darwin II scores its own larger set of candidates before the
selector compares its recommendation with Hiruzen's. Neither model can invent a third
move. [The final decision](../research/kakashi.ts) uses the [frozen weights](../research/weights/kakashi.json).

## Simulating disagreements

The [collector](kakashi-data.mjs) sampled 204,134 decisions in 4,096 games. For each
disagreement it played both actions on the actual hidden deal and simulated the rest
of that hand with the original lineup. It checked 34,264 replayed decisions against
the points scored by the acting seat. The other hands are used only during simulation.
These examples use the continuation policies of the sampled players, so the labels
are estimates of a move's effect. Evaluation uses the hybrids for the entire match.

[Training](kakashi.py) uses Darwin's existing [97 inputs](../research/selectorInput.ts)
and [fitting procedure](selector.py). It chooses between ridge regression and neural
ensembles trained for 2, 5 or 10 epochs using validation games. Training and validation
measurements use scaled changes in estimated match credit. Only the separate tournament
measures actual first-place share.

## Reproduce from the repository root

The reference training run used Node 24.1.0 on macOS arm64 and Python 3.12.10
with [these packages](requirements.txt). Use an empty data directory. Fitting
overwrites the exported weights and training measurements. Floating-point
differences across machines can affect the fitted models.

```sh
mkdir -p runs/kakashi
for seed in 34000000 34001024 34002048 34003072; do
  node --experimental-strip-types training/kakashi-data.mjs "runs/kakashi/$seed" "$seed" 1024
done
python -m training.kakashi runs/kakashi
```

To recount the published games with Python alone, run the following command.

```sh
python -m wizard_ai.phase17_report
```

To regenerate the tournament with the published weights, use Node 24.24.0 x64,
Python 3.12 and a clean score directory. The [parallel run](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50640967393)
used 16 workers with four processes per worker. The commands below run the
same 16 parts in sequence. The final step also checks one randomly selected
four-game block per field per part through the separate Python simulator,
which calls the same decision policies.

```sh
for shard in $(seq 0 15); do
  python -m wizard_ai.phase17 --root runs/kakashi-scores --shard "$shard"
done
python -m wizard_ai.phase17_report --pack runs/kakashi-scores --replay
```
