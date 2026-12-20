# Training Amazo

[Evaluation plan](../reports/amazo-protocol.md) · [Results](../reports/amazo.md) · [Human trial](../reports/human-evaluation.md)

The [runner](../wizard_ai/gauntlet.py) maps the nine player nicknames to the
existing policies. They are frozen. All new models are available through the
[research adapter](../research/gauntletPolicy.mjs). The public Hard menu and
the help adviser retain their previous models.

## Phases 10 and 11

See the [Gauntlet](GAUNTLET.md) for the 11 styles and [Scout](SCOUT.md) for
the validation of the 32 public features per rival. The simulator supplies
only the acting hand and public facts. All historical tricks, bids, trump and
scores come from completed hands. The live score, played cards and exposed
voids remain visible when the past-hand records are removed.

## Phase 12 · Two different selectors

The [candidate generator](../research/candidates.ts) asks Council of Wells,
League Hybrid DQN, Darwin, the relevant Phase 9 specialist, League DQN, Naruto
and League PPO for a legal recommendation. The same move can receive several
votes. Unanimous or forced moves need no learned selection. The prior advisers
are frozen and the player cannot choose an action outside the proposals.

* Darwin II scores each candidate using 82 features. They include the phase,
  observable situation, action, neural support, specialist valuation and votes.
  The original Darwin vote can itself depend on earlier score sheets.
* Doomsday II scores each candidate using 106 features. It sees the phase,
  expert votes and the 96 features describing the three rivals individually.
  It can change advisers on each move. The original Doomsday chooses a single
  policy for a whole hand.

A rotating observer plays one of three neural policies on 6,144 simulated
matches. Rivals mix those policies and the scripted Gauntlet at varying
intensities. The [data collector](amazo-data.mjs) replays each distinct proposal
from the same hand with identical hidden cards, only after the proposals are
fixed. Each subsequent player sees its own legal observation. This is a
one-decision comparison with fixed follow-up policies. The original move
reproduced the observed hand score on every one of 123,278 disagreements.
The model never sees hidden holdings, random seeds or rival IDs as features.

The target is the [continuation forecast](../research/matchWin.ts) relative
to the other candidates at that decision, divided by 40. The last hand uses
actual split first-place credit. Earlier forecasts depend on the scoreboard
model and can be inaccurate. The [training record](../reports/phase13-training.json)
includes the split, shard hashes, validation scores and 10,383 held-out
decisions. Forecast changes there are in the forecast's scaled units.

## Phase 13 · Amazo

[Amazo](../research/amazo.ts) combines both advisers' predicted move values
with the 82 action features and 96 rival features. Each of the three networks
has hidden layers of 48 and 16 tanh units and outputs one value per proposal.
The policies play the highest-valued legal proposal.

All alternatives from one match stay in the same split. In order, 3,584
matches train the advisers, 512 choose adviser checkpoints, 1,280 train
Amazo, 256 choose its checkpoint and 512 evaluate all three offline. The
advisers do not train on the matches used to fit Amazo. AdamW runs for ten
epochs. Checkpoint selection at epochs 2, 5 and 10 maximizes mean validation
forecast on the chosen moves.

## Phase 14 · Two generations of competitive self-play

For [S1](../reports/phase14-1.json) and [S2](../reports/phase14-2.json), a
learner explores against its frozen parent and opponents from the earlier
pool. Each generation collects 1,024 new games before updating. Half the
games contain an opponent sampled from the parent's three weakest styles
by development first-place share. The rest add Darwin II in S1 or the
original Amazo in S2. The third opponent rotates among six fixed choices.
Only the learner's moves produce training rows. Self-play uses 16 samples
for search to keep collection affordable. Tournament evaluation uses 64.

[Collection](amazo-play.mjs) samples from the parent's value softmax at
temperature 0.12. [Training](amazo_learn.py) changes only the fusion network.
The advantage combines the actual terminal credit minus the estimated
starting chance (45%) and the change in estimated chance during the hand
(55%). The 13th hand uses exact terminal credit. This shaping is an engineering
choice. It does not directly reward outscoring the target.
Two epochs of PPO use a ratio clip of 0.15 and a KL penalty of 0.15. The
learner checks its parent logits against Node before each update. Keep all
three versions, even when a generation loses ground.

## Phase 15 · Separate challenge

[Four reserved policies](UNSEEN.md) only enter the final evaluation. The
controls, seeds, uncertainties and comparison fields are in the
[evaluation plan](../reports/amazo-protocol.md). All games use simultaneous
bidding and the four-seat, 13-hand variant. The Python simulator verifies
every tournament game from its seed. The training environment separately
audits continuation scores. A simulated result cannot establish human strength.

## Reproduction

Use Python 3.12, the [pinned training packages](requirements.txt), Node 24
and the existing project dependencies. This first check uses the committed
score sheets and needs no model fitting.

```sh
python3.12 -m wizard_ai.amazo_report
python3.12 -m unittest tests.test_amazo tests.test_human_eval
npm run check
```

For a full retraining run, use a clean, separate checkout with an empty
`runs/amazo` directory. The commands below replace research weights and
training statistics in that checkout. Keep the published score sheets for
comparison. Floating-point details can vary with hardware and library builds.
The Python commands below assume the training environment is active.

```sh
set -e
mkdir -p runs/amazo
for i in 0 1 2 3 4 5 6 7; do
  seed=$((18000000 + 768 * i))
  node --experimental-strip-types training/amazo-data.mjs "runs/amazo/$seed.bin" "$seed" 768 >"runs/amazo/$seed.log"
done
python -m training.amazo runs/amazo
for panel in phase10 phase13 phase14a phase14b phase15 memory; do
  case "$panel" in
    phase14a) python -m training.amazo_learn 1 ;;
    phase14b) python -m training.amazo_learn 2 ;;
  esac
  python -m wizard_ai.amazo_league "$panel" --workers 4 --out "runs/amazo/$panel.jsonl"
  cmp "runs/amazo/$panel.jsonl" "reports/$panel-games.jsonl"
done
```

The comparison stops if a replay differs. For a separate experiment, supply
its own development scores under the corresponding report filenames before
running each self-play stage. The curriculum reads the previous panel.
