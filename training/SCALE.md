# Fine-tuning for first place

[Trainer](scale.py) · [Training records](../reports/scale-training.json) · [Original league](LEAGUE.md)

Each learner starts from the matching `league-*.json` export. We count only
new, complete four-player matches on the 13-hand schedule. The 8,192,
250,000, 500,000 and 1,000,000 checkpoints form a single trajectory per
algorithm. Each count includes the previous checkpoints.

The learner receives **2 × (first-place credit − 0.25)**. A sole winner
gets credit 1. A player tied for first with two others gets 1/3. Everyone
else gets 0. The same credit labels the learner's voluntary decisions in
all 13 hands. Hand points are recorded for diagnostics and have zero reward
weight. Tests change every hand payoff and verify identical learned weights.

The opponents are the frozen league PPO and DQN, Advanced and Intermediate.
Every block of 16 matches covers all four learner seats crossed with all four
omitted rivals. The other three seats are shuffled each match. At one million
matches each rival has played 750,000 and the learner has occupied each seat
250,000 times. The rivals stay fixed throughout training. The search players
are evaluated separately.

## Training details

Three Node workers run the same game rules, observations and legal move
scorers as the original league worker. A single PyTorch thread optimizes after
each 384-match batch. Shorter batches land exactly on each checkpoint.
The release weights contain only the actor or online Q network. Opponents
cannot see hidden hands or the learner's exploration stream.

- **Double DQN** uses a fresh uniform replay buffer for each phase. A
  three-decision link stays inside the hand and the learner's seat. When
  three further voluntary decisions remain, the online network chooses a
  legal action and the target network values it. Otherwise the target is the
  sampled final match reward, including all later hands. The loss is mean
  squared error. Target weights refresh after ten updates. Exploration
  decreases linearly from 6% to 1% over the first million matches. The
  learning rate starts at 0.00009.
- **PPO** starts with a new critic. The actor samples at temperature 1.5
  and reuses that temperature when checking rollout likelihoods. Two
  epochs use minibatches of 2,048, a 0.2 clipping range and the original
  PPO value and entropy losses. Its learning rate starts at 0.00019.
- Both learning rates reach 15% of their initial value at one million
  matches. Schedules remain fixed thereafter if a run is extended.
- Seeds 4500301 and 4500302 drive DQN and PPO. A match consumes one
  dealer draw plus 13 × 59 shuffle draws. Two different worker seeds can
  therefore start overlapping sequences of deals. The trainer reserves
  equal-length blocks of match starts for both algorithms in a deterministic
  order and rejects overlapping blocks. This applies within these two
  training runs.

The training records give cumulative points per match, exact bids per hand
and fractional wins per match during exploration. They include the evolving
policies and different deals. Use the held-out tournaments to compare players.

## Reproduce and resume

Use Node 24 and Python 3.12 from the repository root. Provide fresh output
directories. A run can go straight to one million or pause at any listed
milestone.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r training/requirements.txt
.venv/bin/python -m unittest training.test_scale training.test_dqn
.venv/bin/python -m training.scale dqn --out runs/scale-dqn --until 8192
.venv/bin/python -m training.scale dqn --out runs/scale-dqn --resume --until 1000000
.venv/bin/python -m training.scale ppo --out runs/scale-ppo --until 1000000
.venv/bin/python -m training.scale_report runs/scale-dqn runs/scale-ppo > runs/scale-training.json
```

Each directory contains the frozen-input hashes in `config.json`, running
statistics in `progress.jsonl`, and exports named `dqn-<matches>.json` or
`ppo-<matches>.json`. The trainer atomically replaces `latest.pt` every 100
updates and at each milestone. Resume restores the networks, optimizer,
random streams and, for DQN, the target network and replay buffers. Logs after
the last saved update are discarded before resuming. The test suite compares
uninterrupted and resumed exports byte for byte on a small run. Hardware and
software changes can affect full-run numerical reproducibility.
