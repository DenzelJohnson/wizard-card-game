# Project Cell

[Qualification protocol](../reports/cell-protocol.md) · [Training measurements](../reports/cell-training.json)

## Candidate 1

[Policy](../research/cell.ts) · [Predictor inputs](../research/cellFeatures.ts) · [Frozen trees](../research/weights/cell.json) · [Evaluation run](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50643659705)

### What the model knows

Every player starts unknown, even between rotations of the same deal. Cell
receives its own cards, the face-up card, public actions, scores and a random
stream for sampling. Its decision function has no mutable state across calls.
It reconstructs each opponent's tendency to overbid or underbid and their
typical error from completed hands in the current match. The estimates start
equal and change gradually as more hands finish. The policy has no access to
opponent identities, competition names, previous matches or private bids.

### How it plays

The original self-trained PPO supplies a trump choice and an initial preference
over legal bids and cards. A one-card round uses exact trick probabilities for
a uniformly random hidden deal. At other decisions Cell compares the legal
options by playing out the remainder of the hand, including the effect on
other players' scores.

1. Sample possible holdings from the unseen cards, leaving the unused cards
   in the stock and respecting suits known to be missing.
2. Before bids are revealed, predict each opponent's bid independently of
   Cell's proposal. During play, give a possible deal more weight if the
   public bids and cards played would have made sense given those holdings.
   Allow for mistakes and for the uncertainty observed in this match.
3. Use the same sampled deals for every action. With a base budget of 64,
   simulate 192 continuations per bid or final-round card and 128 per other
   card. For card play, draw up to three times as many feasible deals before
   resampling in proportion to the evidence.
4. Estimate the chance of finishing first from the resulting scores and
   rounds left. The PPO preference has a small influence early on. In the
   last hand use the actual first-place credit with ties split equally.
   A tied estimate favors the PPO choice.

The simulations approximate how any player might respond with the cards they
could hold. The same rules apply against every lineup.

### Training the internal predictors

[Collect](cell-data.mjs) 8,192 full matches of the original PPO playing
itself. The actors explore a random legal move on 10% of decisions with
multiple options. The targets are PPO's preferred moves before that exploration.
The players used in the evaluation and the Gauntlet scripts are absent from
this data collection.

[Fit](cell.py) two decision trees on the first 6,144 matches. One imitates
bids and the other compares pairs of legal cards for fast simulations. On the
remaining 2,048 matches the bid predictor matched 96.38% of PPO bids and the
card predictor matched 91.50% of pairwise preferences. These are imitation
measurements. The qualification games measure the full policy's performance.

### Reproduction

Use the repository root, a clean data directory, Node 24.1.0 on macOS arm64
and Python 3.12 for the reference training run. Fitting writes the trees and
training measurements. The tournament uses the checked-in weights.

```sh
mkdir -p runs/cell
for k in 0 1 2 3; do
  node --experimental-strip-types training/cell-data.mjs "runs/cell/$k" "$((36000000+k*2048))"
done
uv run --no-project --python 3.12 --with scikit-learn==1.7.2 --with numpy==2.3.5 python -m training.cell runs/cell
```

To recount candidate 1 from the archive, run the command below with Python.
Adding `--replay` checks 160 selected games in the separate Python simulator,
using the same policy code with Node 24.24.0 x64 on the path.

```sh
python3 -m wizard_ai.cell_report 1
```

To rerun the entire evaluation on Node 24.24.0 x64 and Python 3.12, use
an empty score directory. All decisions go through the same public-view
policy adapters. The audit checks the rules and scoring after every game.

```sh
for shard in $(seq 0 19); do
  python3 -m wizard_ai.cell --candidate 1 --shard "$shard" --root runs/cell/scores
done
python3 -m wizard_ai.cell_report 1 --pack runs/cell/scores --replay
```
