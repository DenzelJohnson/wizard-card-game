# Training the PPO player

[PPO results](../reports/phase-3.md) · [DQN training](DQN.md) · [Browser actor](../src/ai/engine/ppo.ts) · [Simulator checks](../tests/test_selfplay.py)

The browser and evaluation suite use the released JSON weights directly. Only
training needs PyTorch and NumPy. The commands below run from the repository root
with Python 3.12 and Node 24. Use a new output directory for each training run.

## Reproduce the training run

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r training/requirements.txt
.venv/bin/python training/train.py --out runs/ppo --seed 730001 --updates 1400
python3.12 -m training.validate runs/ppo --out runs/ppo/validation.json
```

For a short check, use `--updates 100` and pass `--steps 0 100` to validation.
The learning rate and reward schedule depend on the total update count, so a short
run trains differently. The trainer writes its configuration, progress, a JSON
actor at step zero and every 100 updates, the final actor, and a local PyTorch
checkpoint containing the critics, optimizers and random states. Progress records
show cumulative update, game and decision counts and average scores and exact bid
rates since the previous record. Hardware and floating-point differences can change
the learned weights. Validation measures exported actors without changing the game.

## Match and model

The [worker](rollout.mjs) deals all 13 hands for each match, using the same
hand schedule, card encoding, legality, trick resolution and scoring as Hard mode.
The Python simulator independently replays 16 complete worker deals in the tests.
The policy sees a private hand, visible upcard, trump, relative seat positions,
the trick, publicly played cards, revealed bids, trick counts, round and score gap.
The worker samples each secret bid before publishing any bids. Duplicate specials
share one action. Forced moves require no policy sample.

Each phase has an actor for trump, bidding or play. All seats share those actors.
A candidate receives 48 context features and 16 action features, one 32-unit ReLU
layer and a scalar logit. Only legal actions enter the distribution. The feature
encoder includes facts such as suit counts, visible higher cards and whether a
play would currently be winning. No strategy labels or mathematical bot scores
are inputs. The browser takes the highest legal logit deterministically, using
6,336 trained parameters in total.

## Optimization

Each update uses 64 fresh matches across two workers. Workers use separate
random streams for dealing and sampling the actor's moves. Each sampled action
records its log probability. Before updating, PyTorch checks those values against
the TypeScript forward pass. For an action in hand h the training target is

```text
w = 0.35 × min(1, 2 × update / 1400)
target = (1 − w) × hand_points[h] / 30 + w × 2 × (first_place_credit − 0.25)
```

A two-way tie gives each winner 0.5 credit. A 64-unit critic for each phase
estimates the target from context. The trainer subtracts that estimate, normalizes
advantages within phase and uses three epochs of clipped PPO with minibatches of
1,024. The probability ratio is clipped to [0.8, 1.2] in the surrogate objective.
The optimizer is Adam with learning rate decaying from 0.004 to 0.0006. The entropy
coefficient decays from 0.018 to 0.003. Gradients are clipped to norm 0.5.

## Evaluate PPO in the tournaments

These commands evaluate the actor checked into the repository. The current panel includes DQN. The default direct tournament preserves the four original PPO lineups. To benchmark a new
checkpoint, copy its JSON to `src/ai/engine/ppo-actor.json` in a separate checkout
and run the same commands there. Validation uses seeds 710000–710039.

```sh
mkdir -p runs
python3.12 -m unittest discover
python3.12 -m wizard_ai.panel --seed 430000 --blocks 200 --workers 4 --out runs/ppo-panel.json
python3.12 -m wizard_ai.phase3 --seed 530000 --blocks 100 --workers 2 --out runs/ppo-direct.json
npm ci
npm run check
npx playwright install chromium
npm run test:e2e -- --grep 'released PPO'
```

The reference panel uses the three original Python opponents. Direct tables use
the TypeScript Hard policies. Every tournament game is replayed by the Python
verifier. Each evaluation seed is rotated through all four seats. The released
weights have SHA-256 digest `9bfc66964ffd94f979ebb01575335c6c7ace195742b250ffeea8a901dce5a3f4`.
