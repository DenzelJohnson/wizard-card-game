# Phase 8 · Move Selector

[Evaluation protocol](../reports/phase8-protocol.md) · [Tournament results](../reports/phase8.md) · [Training data summary](../reports/phase8-training.json)

## Decision and target

The Phase 7 player chooses a strategy from the public score sheet once per hand. The Phase 8 player asks Adaptive Ensemble and League Hybrid Mathematical/DQN for a legal move at every decision. Each gets the same view and initial search seed with a 64-sample setting. Their search algorithms can consume different amounts of randomness. Evaluating both takes more work than running either alone. Forced moves and agreements bypass the learned decision.

On a disagreement, the selector sees 97 numbers from [selectorInput.ts](../research/selectorInput.ts).

- Three indicate trump, bid or play.
- The shared [policy encoder](../src/ai/engine/features.ts) supplies 48 state features and 16 per proposed action.
- Nine compare both proposals using League DQN, PPO and League PPO preferences.
- Five summarize the three [opponent ratings](OPPONENT.md) and their range. Ratings are recomputed from completed score sheets in seat order.

The [offline generator](selector-data.mjs) rotates the observed seat. Its base policy is sampled from League DQN, PPO and League PPO. The remaining seats alternate by match group between neural opponents, the intermediate/advanced/statistical pool and a mixture. The statistical player uses 16 samples. The observation never contains an opponent's private cards, the stock or anyone else's unrevealed bid.

After the proposals are fixed, [hand replay](hand-replay.mjs) privately copies the actual holdings and finishes the hand once per proposed move. Both branches continue with the original policies. Separate keyed streams for the deal, opponent selection, expert search and subsequent decisions prevent the two branches from shifting one another's random draws. When a proposed move equals the original action the generator checks its final hand points against the original game.

The target is the difference between hybrid and ensemble [changes in estimated first-place credit](MATCH-WIN.md), scaled by the existing round-specific factor and divided by 40. On the last hand the calculation uses exact split credit. The selector chooses the hybrid for positive predictions and the ensemble otherwise. These forecasts are in scaled units. Their magnitude cannot be read as a probability of winning a match.

[Training](selector.py) partitions by whole match in ID order. It normalizes each input on the first 6,144 matches with a minimum standard deviation of 0.1 and clips to ±5. Candidates are ridge regression with penalty 256 and a 97 → 32 → 16 → 1 tanh network averaged over training seeds 21, 37 and 52 at epochs 2, 5 and 10. AdamW uses batches of 512 and a 0.002 learning rate. The highest mean realized forecast over 1,024 validation matches selects the checkpoint. Another 1,024 matches measure the selected model once. The training report clusters offline uncertainty by match. Its parity examples check the exported TypeScript predictor against Python for each phase.

These examples describe situations visited by the base policies. A stronger player's own choices may lead to different hands and the forecast only looks ahead to the end of the current hand. The separate full-match test uses actual tournament results. The two fixed splits give one expert all trump and bidding decisions and the other all card plays.

## Reproduce the model

Use Node 24 and Python 3.12 from the repository root. Install the dependencies in [requirements.txt](requirements.txt) into a virtual environment. Use a fresh run directory and retain each worker's log alongside the binary. The loader checks the completion record against the binary header and row count. Generated rows stay under the ignored `runs` directory. File hashes are recorded in the manifest.

```sh
out=runs/selector-reproduction
mkdir -p "$out"
for start in 9100000 9102048 9104096 9106144; do
  node --experimental-strip-types training/selector-data.mjs \
    "$out/$start.bin" "$start" 2048 64 > "$out/$start.log"
done
VECLIB_MAXIMUM_THREADS=1 .venv/bin/python training/selector.py \
  "$out" "$out/selector.json" "$out/fit.json"
.venv/bin/python -m unittest training.test_selector
```

The four workers are independent and can run concurrently. Each binary starts with one JSON header line, followed by native float32 rows containing the match ID, Phase 7 expert flag, ensemble points and forecast, hybrid points and forecast, then 97 inputs. Each manifest covers 2,048 games. Floating-point rounding may vary with the local libraries.

## Reproduce the evaluation

The tournament uses the [committed model](../research/weights/selector.json) via the [research adapter](../research/policy.mjs). No training dependencies are required for the tournament. A fixed alias keeps random streams and seating aligned for replacements. The direct field puts each candidate at the same table as the hybrid. A separate exploratory table uses 210 new deals and all four players. It does not affect the decision rule.

```sh
out=runs/selector-evaluation
mkdir -p "$out"
cp reports/phase8-training.json "$out/"
python3.12 -m wizard_ai.challenge league-hybrid-dqn ensemble opponent-adaptive \
  ensemble-bid hybrid-bid move-selector --stage decisions --blocks 105 \
  --workers 3 --out "$out/phase8"
python3.12 -m wizard_ai.phase8_table --workers 3 --out "$out/phase8-table.json"
python3.12 -m wizard_ai.phase8_report --root "$out" > "$out/phase8.md"
diff -u reports/phase8.md "$out/phase8.md"
```

To audit the archived reports directly, run `python3.12 -m wizard_ai.phase8_report`. The script checks the frozen weight hash, game counts, seeds and paired statistics, then recomputes four-way credit from the scores at each rotation.
