# Phase 7 · Opponent-Adaptive

This player makes one strategic choice per hand. It starts with Adaptive Ensemble. Beginning with the second hand, a learned classifier estimates how closely each of the other three seats resembles the stronger training group. At a mean estimate of 0.5 or above it uses Adaptive Ensemble. Below that threshold it uses League Hybrid Mathematical/DQN. This rule was fixed before match evaluation. Each selected player controls trump choice, secret bidding and card play for that hand.

## Information available

[The browser](../src/ai/modelAction.ts) and [simulator](../wizard_ai/phase25.py) both supply chronological arrays of completed bids and trick counts in seat order. The classifier reads only the three opponents' finished results. No active bid, opponent holding, stock, shuffle state, player name or model identity is a feature. The underlying strategies get the same private view as before. The browser derives results from the existing score sheet, so an old save needs no migration and a new match starts with no memory.

[Profile features](../src/ai/engine/profile.ts) count hands, exact contracts, overtricks, large errors, zero bids, bid size relative to an equal split, bids for at least half the tricks, exact zeros, exact bids of two or more, exact long hands, failed zero bids and shortfalls on large bids. Dividing each sum by the square root of observed hands scales evidence with exposure. [The selector](../src/ai/engine/adaptive.ts) applies the same regularized logistic regression to every seat. Its estimate identifies similarity to a training group. It cannot measure a person's skill reliably from one short match.

## Training and validation

Each training deal rotates the observing seat and the number of opponents drawn from the stronger group. That count ranges from zero through three. The baseline group includes Intermediate, Advanced, Statistical, Basic and Statistical with four samples. The stronger group includes four neural policies and two hybrids. The observer plays League DQN or League Hybrid DQN. The [data generator](opponent-data.mjs) labels each opponent offline after simulating the complete game. The [fit](opponent.py) uses every prefix of one through twelve completed hands. All prefixes of a match belong to one split.

The [training report](../reports/phase7-training.json) contains the exact groups, seeds and results by prefix length. There are 4,096 training matches, 512 fresh games from the same groups and 256 games with unseen opponent policies. On the latter group, the predictions have worse log loss than always guessing 50%. Generalizing to unfamiliar styles remains a limitation. The 12 observations of a given opponent are correlated within each match.

## Reproduce

Use Node 24, Python 3.12 and [the training dependencies](requirements.txt). Run from the repository root with new output paths.

```sh
mkdir -p runs/phase7-repro
node --experimental-strip-types training/opponent-data.mjs runs/phase7-repro/8100000.json 8100000 2048 train
node --experimental-strip-types training/opponent-data.mjs runs/phase7-repro/8102048.json 8102048 2048 train
node --experimental-strip-types training/opponent-data.mjs runs/phase7-repro/8200000.json 8200000 512 validation
node --experimental-strip-types training/opponent-data.mjs runs/phase7-repro/8300000.json 8300000 256 unseen
.venv/bin/python training/opponent.py runs/phase7-repro runs/phase7-repro/weights.json runs/phase7-repro/training.json
```

The published model reads [opponent-weights.json](../src/ai/engine/opponent-weights.json). Floating-point differences may affect the final digits of a fresh fit. These commands use the committed weights to reproduce all evaluation games.

```sh
python3.12 -m wizard_ai.panel --seed 430000 --blocks 200 --workers 4 --out runs/phase7-repro/phase7-panel.json
python3.12 -m wizard_ai.phase7 --cycles 20 --workers 3 --out runs/phase7-repro/phase7-direct.json
python3.12 -m wizard_ai.challenge league-hybrid-dqn ensemble opponent-adaptive --stage adaptive --blocks 105 --workers 3 --out runs/phase7-repro/phase7
```

Rebuild the [published tables](../reports/phase7.md) using `python3.12 -m wizard_ai.phase7_report`. Add `--root runs/phase7-repro` to point it at new results. For the 40-opponent experiment each cycle randomizes the roster and places rivals at offsets 0, 1 and 7 into a table with the adaptive player. Twenty full cycles give every rival exactly 60 different deal seeds and all four seat rotations per seed. The script recomputes the direct results from the per-seat scores before rendering them.

The separate three-policy comparison uses new deals in each field. The Python benchmark trio, elite trios and mixed groups are the same for each candidate. In the direct field, the two challengers play separately with the released League Hybrid DQN and two other elite players. That field measures how each does against the same opposition. Their direct meetings with each other are included in the full-roster experiment.
