# Training the DQN player

[Results](../reports/dqn.md) · [Trainer](dqn.py) · [Browser Q-values](../src/ai/engine/dqn.ts)

DQN learns from scratch. All four seats play the same developing model. PPO and DQN
use the same [visible features](../src/ai/engine/features.ts), game rules, 89,600-match
budget and reward schedule. Training never reads PPO weights, benchmark actions or
human records. Each seat sees its own hand and public information. Opponents' bids
remain hidden until all four bids have been made.

## Reproduction

Run these commands from a repository checkout with Python 3.12 and Node 24.
Training uses a CPU. Choose fresh output paths. No training dependencies are
needed to play the game or evaluate the released weights.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r training/requirements.txt
.venv/bin/python -m unittest training.test_dqn
.venv/bin/python -m training.dqn --seed 830001 --updates 1400 --out runs/dqn
python3.12 -m training.validate runs/dqn --model dqn --out runs/dqn/validation.json
```

The trainer saves settings, a progress log and inference weights at initialization,
every 100 updates and at the final update. Match and decision counts are cumulative.
Mean scores and exact bid rates are computed over the most recent reporting window.
For a quick test use `--updates 100` and pass `--steps 0 100` to validation. Changing
the update count changes the learning schedule. Small numerical differences across
machines can also affect training.

## Action values

There are three networks for trump, bidding and play. Each takes 48 state features
and 16 candidate features, then applies two ReLU layers of 48 and 24 units and one
linear output. The output estimates reward on the training scale. It is neither a
probability nor a raw score. The browser evaluates only legal actions, choosing the
highest value with stable tie breaking. Each training batch checks sampled values
against PyTorch, and the browser tests check all legal moves in reference positions.

The [worker](rollout.mjs) links each choice to the same seat's third subsequent
non-forced choice within that hand. All such future choices are card plays. Links
never cross hands or players. Forced plays still affect trick winners and scores.

- For a nonterminal link, the current play network chooses the best legal next
  action. A frozen copy estimates that action's value. This three-step Double DQN
  target uses discount 1 and no intermediate reward.
- If the hand ends within the three choices, use its realized reward. As in PPO,
  the target includes hand points and a bonus for finishing first in the match.
  Win credit divides equally among tied winners. The fraction w grows linearly
  from zero to 0.35 over the first 700 updates and stays there.

```text
reward = (1 − w) × hand points / 30 + w × 2 × (win credit − 0.25)
```

Each update adds 64 complete matches. The probability of choosing a uniformly
random legal action is max(0.03, 0.55 − 0.65 × training progress). Tournaments
and Hard mode disable exploration. Experience replay samples uniformly with
replacement within phase. The frozen network refreshes every ten updates.

| Phase | Replay capacity | Minibatches per update | Batch size |
| --- | ---: | ---: | ---: |
| Trump | 8,192 | 1 | 256 |
| Bid | 65,536 | 5 | 1,024 |
| Play | 196,608 | 12 | 1,024 |

The optimizer uses Adam, a learning rate decaying from 0.003 to 0.0003,
Huber loss with delta 1.5 and a maximum gradient norm of 1.

## Evaluating the released model

The [Hard engine](../src/ai/engine/index.ts) loads the shipped
[network](../src/ai/engine/dqn-network.json). The following commands evaluate that
same network. To evaluate a different checkpoint in both tournaments, replace
the network JSON in a separate checkout before running the commands.

```sh
mkdir -p runs
python3.12 -m unittest discover
python3.12 -m wizard_ai.panel --seed 430000 --blocks 200 --workers 4 --out runs/dqn-panel.json
python3.12 -m wizard_ai.phase3 --dqn --seed 630000 --blocks 200 --workers 3 --out runs/dqn-direct.json
npm ci
npm run check
npx playwright install chromium
npm run test:e2e -- --grep 'released (PPO|DQN)'
```

The panel rotates each candidate against the original Python references. The
direct tournament uses the browser policies in every seat. Validation uses
seeds 710000–710039, separate from both tournament schedules. The published
DQN weights have SHA-256 digest `8054a08df6f874bbe48073a5ba53bb043de4583ae05a8f71980384d03973a9d5`.
