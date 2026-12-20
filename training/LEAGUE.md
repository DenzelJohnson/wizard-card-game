# Training PPO and DQN against search opponents

[Results and rankings](../reports/league.md) · [Original PPO](README.md) · [Original DQN](DQN.md)

Each run starts from the published self-play weights. The learner plays one
seat in 8,192 additional four-player matches. The other three seats draw from
Purely Mathematical, Mathematical Monte Carlo, Hybrid Mathematical/PPO and
Hybrid Mathematical/DQN. All four opponents keep their original weights,
policies and full Hard mode search budgets. Each one appears in 6,144 matches
per learner. Each learner sits in each seat 2,048 times.

The [worker](rollout.mjs) covers every combination of learner seat and omitted
opponent once per 16 games, then shuffles the opponents within their three
seats. Separate random streams control dealing, seating, learner exploration
and each opponent's search. Each decision uses the player's own hand and public
facts. Only the learner's voluntary choices enter the training batch. A
[replay test](../tests/test_selfplay.py) checks actions, rewards, seat rotation
and three-step links independently against the Python simulator.

## Updates

Both runs use 256 batches of 32 full matches. We fixed the release checkpoint
at update 256 before evaluating either challenger. The reward keeps the final
self-play mix throughout fine-tuning. A terminal return is
`0.65 × hand points / 30 + 0.35 × 2 × (first-place credit − 0.25)`.
Players tied for first share that credit equally.

- **PPO** loads each published actor, initializes a new critic and uses a fresh
  optimizer. A training temperature of 2 allows exploration even for the
  previously confident policy. The worker and the optimizer use the same
  temperature to compute probabilities. We use three epochs per update and
  minibatches of 256. The starting learning rate is 0.0008.
- **Double DQN** initializes the online and target networks from the released
  Q-values. Fresh replay buffers hold only this learner's decisions against
  the new opponents. Exploration decreases from about 8% to 1%. Replay starts
  for each phase once it has a full minibatch. Each update allows one batch
  of 128 for trump, two of 512 for bids and four of 512 for play. The starting
  learning rate is 0.00045. The target network synchronizes every ten updates.

Evaluation and the browser select the best legal move deterministically with
the new network. Search occurs in the opponents during training. The players
do not call search at play time. The optional solo hint uses the original
Hybrid Mathematical/DQN separately.

## Reproduce

Run from the repository root with Node 24 and Python 3.12. Choose unused paths.
Training logs show cumulative matches and learner decisions. Points, exact bid
rate and win share describe only the learner over the latest logging interval.
Exploration affects these numbers. Use the held-out tests for comparisons.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r training/requirements.txt
.venv/bin/python -m training.train --league --out runs/league-ppo --seed 940001 --updates 256 --games 32 --workers 4 --threads 1 --lr 0.0008 --minibatch 256 --save-every 64
.venv/bin/python -m training.dqn --league --out runs/league-dqn --seed 950001 --updates 256 --games 32 --workers 4 --threads 1 --lr 0.00045 --save-every 64
```

The exported files are `runs/league-ppo/actor-256.json` and
`runs/league-dqn/dqn-256.json`. They correspond to
[league-ppo.json](../src/ai/engine/league-ppo.json) and
[league-dqn.json](../src/ai/engine/league-dqn.json). The browser and all three
tournaments import those checked-in files. Hardware and floating-point behavior
can affect retraining. To evaluate a fresh run, substitute its exports at those
two paths in a separate checkout before running the following commands.

```sh
mkdir -p runs
python3.12 -m wizard_ai.panel --seed 430000 --blocks 200 --workers 3 --out runs/league-panel.json
python3.12 -m wizard_ai.phase3 --league --seed 670000 --blocks 200 --workers 2 --out runs/league-direct.json
python3.12 -m wizard_ai.panel --league --seed 680000 --blocks 200 --workers 3 --out runs/league-transfer.json
```
