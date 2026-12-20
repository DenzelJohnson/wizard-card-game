# Project Cell · Expanded opposition

[Trial design](../reports/summit-protocol.md) · [Schedule and reporting](../wizard_ai/summit.py)

## Candidate 4

[Lookahead source](../research/summit/lookahead.cpp) · [Browser and tournament observation format](../research/ascent/runtime.ts)

This policy reuses Isagi's simulator, bidding and play networks, and general
style estimates. The weights remain frozen. The new learning happens inside
a single decision. Every comparison uses hypothetical hands drawn from the
unseen deck and constrained by public play. All actions start from the same
set of hypothetical deals. Every seat begins each game with the same priors.

At the next decision, the policy compares its usual card with the runner-up
from the network. It does this when three or fewer cards remain, the two
predictions are close, or the match is on its final hand. It groups similar
public situations by card pair, position, target, bid balance, led suit and
current winner. It uses one half of the simulations to decide whether to
switch cards in a group and the other half to estimate the return from
switching. Then it exchanges the halves. Small groups fall back to the
original policy. This guards against picking the best reply separately
for each simulated hidden deal. The groups are discarded at the next call.

The planner also varies estimated future score uncertainty with the number
of cards in the remaining hands. The default budget is 768 sampled deals
per bid and 640 per play, doubled in the final hand. Like Isagi, it can
fall back when no compatible sample is found. It chooses trump by comparing
the best bid for each suit. On the one-card hand it retains the uniform
exact bid and PPO trump choice.

## Verification and reproduction

Use the commit for the selected trial with Python 3.12 and Node 24.24.0
x64. The WebAssembly binary is checked in. To rebuild it with the pinned
compiler, use `sh research/summit/build.sh`. The policy runs with only
two mathematical imports, exp and tanh. The runner passes a separate
decision seed. The model interface has no access to decks, seats' hidden
cards, identities, the league, the trial number or previous matches.

To verify an archive from the repo root, use its candidate and GitHub
run number. For example, candidate 4 uses

```sh
node --experimental-strip-types research/ascent/check.mjs cell-4
python3.12 -m wizard_ai.summit 4 50650347592
python3.12 -m wizard_ai.summit 4 50650347592 --replay
```

The first command checks legal actions, isolation from hidden metadata
and a clean start after unrelated games. The second recounts raw scores
and compares archived Python replays. The third reruns the sample. To
regenerate all games into an empty directory with the same trial seed,
use

```sh
for k in {0..19}; do
  python3.12 -m wizard_ai.summit 4 50650347592 --shard "$k" --root runs/reproduction/4
done
python3.12 -m wizard_ai.summit 4 50650347592 --root runs/reproduction/4 --pack --replay
```

## Candidate 5

[Counterfactual planner and bid estimates](../research/summit/contract.h) ·
[Data generator](summit-data.mjs) · [Training code](summit.py) ·
[Training measurements](../reports/summit-training.json)

The second challenger keeps the two-step search and adds a 32-unit
network with two outputs for each possible bid. One estimates the probability
of matching it exactly and the other estimates the resulting points. The
model was trained on observed outcomes from 32,768 self-play matches,
split by match into 24,576 training, 4,096 validation and 4,096 held-out
games. All seats used general self-play policies with randomized bidding
and play. The production opponents and competition schedules were excluded.
The labels come from realized hands. They estimate tendencies under the
training policies and are not exact counterfactual values.

For each unknown seat the planner starts with the same mixture of four
preferences for points, exactness, higher bids and lower bids. It updates
these likelihoods from completed hands in this match alone. They inform
simulations of secret bids, the relative probability of unseen hands after
the reveal and the expected future scores of each rival. The learned
preference for our own bid fades as the match ends. Final-round utility
keeps the same split-win objective.

To regenerate the training data in a fresh directory and fit the network
with NumPy and PyTorch installed, run

```sh
mkdir -p runs/summit/train
for k in 0 1 2 3; do
  node --experimental-strip-types training/summit-data.mjs runs/summit/train "$k" &
done
wait
python -m training.summit runs/summit/train
sh research/summit/build.sh
```

Use the checked-in `contract.wasm` and `research/weights/summit.json`
for an exact replay. Use the candidate number and trial ID listed in the
[trial record](../reports/summit-runs.json) in place of the example above.

## Candidate 6

[Card-choice learning and match outcome search](../research/summit/defense.cpp)

Candidate 6 builds on the original frozen simulator. It uses online
multinomial logistic regression with four contexts, distinguishing leads
from responses and whether the player still needs tricks. It updates the
coefficients using each rival's **completed hands in this match**. At that
point every dealt card has been played publicly. The learner starts from
a neutral set of coefficients at each decision and reconstructs the
evidence. It cannot read a hidden hand or remember another game.

The fitted card probabilities change both the distribution over possible
remaining hands and the actions in simulated future tricks. The model
also estimates the remaining score spread from future hand sizes and
weights each opponent's chances of overtaking it. Five-point Gaussian
quadrature approximates a common future score for the acting player and
the probability of beating all three opponents. This is a heuristic model
of future rounds. The last hand uses actual split-win credit with a small
margin term to break equal estimates. This version uses neither the
candidate 5 bid network nor the candidate 4 second-decision estimator.

## Candidate 7

[Information-set search](../research/summit/tree.h)

This trial tests a different continuation policy starting from Isagi's
priors. It plans up to three additional non-forced decisions. It groups
situations using the actor's remaining cards, legal choices, which can beat
the current top card, position and tricks needed. A finer grouping also
uses the led suit, current winner, special cards and rivals' public bids
and trick counts. Both levels of the tree are rebuilt for each decision.

In each sampled world the policy chooses its next card using only the
public situation, the hand it holds and results of earlier simulations.
It records the return from that choice. Only afterward does it simulate
the alternatives on that same hypothetical deal and update estimates for
future visits. It never credits itself with whichever alternative happened
to work best after seeing an outcome. The uncertainty penalty and initial
network preference reduce sensitivity to lucky small samples. Each first
move receives a separate tree and the same possible deals as its rivals.

There are at most 512 samples for bids and 448 for plays, doubled in the
last hand, with extra simulations inside each sample. The tree uses a
fixed-size table with space for the maximum number of visits. It receives
no experience from previous real matches. The limited depth prevents
an exact solution to the game.

## Candidate 8

[Training games](summit-decisions.mjs) · [Fitting](summit_distill.py) ·
[Accuracy](../reports/summit-distill.json) · [Bidding model](../research/summit/inference.h)

Candidate 8 combines the search from candidate 7 with a learned estimate
of how likely each bid would be under a possible hand. A rotating seat
in 4,096 new practice games used the candidate 4 planner at reduced cost
(8 base samples). The remaining seats used general rollout policies with
randomized mistakes. Neither the test lineups nor any of the evaluation
score sheets were training data. Each training example uses only the
player's own observation and their decision.

Two small networks learned to imitate that planner. They started from
the existing bidding and rollout weights. We used 3,072 games for training,
512 for validation and 512 to check prediction accuracy. Validation loss
selected the epoch. Only the bid network is used in the challenger.

| Prediction on the last 512 games | Original | After fitting | Change, 95% interval |
|---|---:|---:|---:|
| Bids | 5,799 / 6,656 | 5,865 / 6,656 | +0.35 to +1.64 percentage points |
| Card choices with multiple options | 13,801 / 18,791 | 13,802 / 18,791 | −0.44 to +0.43 percentage points |

The intervals resample the same complete games for both predictors.
The new card network got one additional choice right overall. Both
sets of fitted weights are preserved. These numbers measure imitation
and cannot establish a change in tournament performance.

Each opponent starts with the same mixture over six tendencies including
conservative, aggressive and erratic bidding. Completed public hands from
this game update the mixture. When considering a secret bid, the planner
draws simulated rival bids from those distributions and the original
estimate. After the reveal, it reweights possible hands using the actual
bid exactly once. The original estimate retains 22% weight. Observed cards,
void suits and trump choice still constrain the sample. No opponent
identity or data from earlier matches is available at decision time.

To reproduce the practice data and diagnostic from the repo root, use
a fresh directory and the Node and Python environments described above.

```sh
mkdir -p runs/summit/decisions
for k in 0 1 2 3; do
  node --experimental-strip-types training/summit-decisions.mjs runs/summit/decisions "$k" &
done
wait
python -m training.summit_distill runs/summit/decisions
```

The script writes both networks to `runs/summit/decisions/forecast.json`.
The frozen trial loads the bid weights from
[the archived networks](../research/weights/summit-forecast.json).
