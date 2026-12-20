# Training the Wizard Transformer

The [TypeScript evaluator](../research/transformer.ts) runs a compact policy
and first-place predictor from [one checkpoint](../research/weights/transformer.json).
It uses the same [input encoder](../research/transformer-input.ts) as training.
The decision study and its limits are in the [Phase 5 report](../reports/transformer.md).

## Reproduction

Use Node 24 and Python 3.12 with the packages in
[requirements.txt](requirements.txt). Run from the repository root with a
fresh output directory. The complete run uses one CPU training thread.

```sh
.venv/bin/python -m pip install -r training/requirements.txt
mkdir -p runs/transformer
node training/transformer-games.mjs runs/transformer/train.jsonl 5310000 3072 24
node training/transformer-games.mjs runs/transformer/valid.jsonl 5420000 256 24
VECLIB_MAXIMUM_THREADS=1 .venv/bin/python -m training.transformer \
  --train runs/transformer/train.jsonl --valid runs/transformer/valid.jsonl \
  --out runs/transformer/model --epochs 8 --threads 1
```

The final export is `runs/transformer/model/transformer-8.json`. The trainer
also records the configuration, log digests, every checkpoint and validation
metrics starting from the random initialization. Different hardware and
numerical libraries can change the trained weights. The following checks use
the checked-in checkpoint. To test a fresh export, substitute it at
`research/weights/transformer.json` in a separate checkout.

```sh
node training/transformer-eval.mjs runs/transformer/valid.jsonl
.venv/bin/python -m unittest training.test_transformer
npx vitest run tests/transformer.test.ts
npx tsc -p research/tsconfig.json
```

## Teacher and data

[Generate](transformer-games.mjs) one compact action log per match using
the existing `league-hybrid-dqn` in all four seats. Its search budget is 24
samples, with the existing per-action multiplier for tree search. It keeps
its exact endgame and standalone trump choices. A deterministic integer mix
of each game ID initializes separate RNG streams for the deal and each
seat's search. The [shared match runner](match.mjs) plays the full 13-hand
schedule. It publishes bids simultaneously. The log stores the ID, actions
and final scores.

[Replay](transformer-encode.mjs) verifies each action is legal and that
the final scores agree. During replay, each seat's input is computed before
the logged action. Labels are the teacher's action index and the acting
seat's final first-place credit, with ties split equally. Neither the final
scores nor the game ID enters the model. Forced moves contribute only to the
outcome loss. Adjacent rows may come from different seats and no model
state carries across decisions. Training and validation are separated by
whole matches. The loader rejects duplicate or overlapping IDs.

## Architecture and optimization

- The **state token** combines the deployed 48 context features, phase,
  relative score gaps at two scales, revealed bids and the upcard.
- Each **legal option token** adds an embedding of its 16 action features
  and suit to the state representation. The engine collapses duplicate
  specials. Training groups batches by legal count and slices off unused
  options before attention. Evaluation calls the engine's legal list directly.
- **Event tokens** represent private cards individually, completed public
  tricks in sequence and the current partial trick. Each trick keeps four
  card slots in play order, the relative leader and how many tricks ago it
  occurred. Card slots preserve rank, suit and special type. The attention
  mask excludes padded events. There are at most eight events and eight
  choices per decision in the training schedule.
- One width-32 Transformer block applies two 16-channel scaled dot-product
  attention heads. Every token supplies keys and values. Only the state and
  action queries require outputs. Attention and a 64-unit ReLU feed-forward
  layer each use a residual connection and layer normalization. A shared
  linear projection gives one logit per legal choice. A separate sigmoid
  readout of the state token estimates the observer's expected first-place
  credit **before** choosing a move.
- [PyTorch](transformer.py) starts from random weights and minimizes
  teacher-action cross-entropy plus 0.5 times binary cross-entropy against
  fractional first-place credit. Input rows are stored as FP16 and cast to
  FP32 for the model. AdamW uses 512-row minibatches, a cosine learning-rate
  schedule starting at 0.003, gradient norm clipping at 1 and seed 5310.
  The release uses the eighth and final epoch.

The deployed TypeScript path needs no Python runtime, teacher or search.
`transformerEvaluation(view)` returns both `logits` in legal-list order and
`value` in [0, 1]. `transformerLogits(view)` returns only the logits.
`transformer(view)` selects the first maximum and bypasses inference on a
forced play. These methods expect a pending decision with a nonempty hand.
