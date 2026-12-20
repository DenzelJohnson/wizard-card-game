# Phase 9 · Three specialized models

[Protocol](../reports/phase9-protocol.md) · [Final standings](../reports/phase9.md) · [Training record](../reports/phase9-training.json)

## Design

Each specialist learns to score all legal options in its own phase. This includes moves outside the advisers’ proposals. The trump model compares four suits when a Wizard turns up. The bidding model compares zero through the hand size before anyone’s bid is visible. The play model compares every distinct legal card. Forced plays need no inference.

For each move, [roleInput.ts](../research/roleInput.ts) supplies the same 48 state and 16 action features used for earlier neural players. Three frozen advisers supply one preference strength and a top-choice indicator each. These are League DQN, self-play PPO and League PPO. One last indicator identifies the move recommended by the Phase 8 reference, which uses League Hybrid DQN for trump and bids and Adaptive Ensemble for play. Only the observer’s cards and public information enter the model.

The [generator](role-data.mjs) simulates 8,192 matches. A rotating observer contributes bids and card choices. All seats contribute natural trump choices. To address the rarity of a Wizard upcard the generator adds four independent single hands per match, reserving one Wizard as the upcard and shuffling the other 59 cards. This gives 32,768 additional trump decisions. Their scores and dealer positions come from the start of the corresponding round in the same match. The league uses only normal random deals.

[Hand replay](hand-replay.mjs) branches once per legal move with the true hidden cards available only to the simulator. From there each player sees its own observation and continues with a fixed policy. The observer uses League DQN, League PPO or PPO. The other seats can also use the advanced and intermediate players. All 415,898 original decisions reproduced the acting player’s hand score. In total the training pipeline evaluated 1,659,706 legal actions. No Phase 9 tournament deals enter training.

The target is the action’s [continuation forecast](MATCH-WIN.md) minus the mean forecast for the options at that decision, divided by 40. Final-hand forecasts use exact split first-place credit. Each phase has its own standardization, parameters and checkpoint selection. [Training](roles.py) averages two 71 → 32 → 16 → 1 tanh networks initialized with seeds 91 and 92. AdamW uses batches of 1,024 actions, learning rate 0.002 and weight decay 0.01. The highest average validation forecast among epochs 2, 5 and 9 chooses each model. The split keeps original matches, extra hands and alternatives together. There are 6,144 training matches, 1,024 validation matches and 1,024 for the final offline test.

These one-decision labels depend on the continuation policies and the score forecast. The 52-player tournament evaluates actual wins when specialists make sequences of decisions. A small rank difference can reflect the draw. The held-out estimates and the full-match first-place percentages answer different questions.

## Reproduction

Use Node 24, Python 3.12 and the dependencies from [requirements.txt](requirements.txt). Use fresh output paths. The log footer of each generator records its row and verification counts. The binary contains float32 rows with match ID, decision number, phase, action, points, forecast and 71 features. The four shards can be generated in parallel.

```sh
out=runs/roles-reproduction
mkdir -p "$out"
for start in 10100000 10102048 10104096 10106144; do
  node --experimental-strip-types training/role-data.mjs "$out/$start.bin" "$start" 2048 > "$out/$start.log"
done
VECLIB_MAXIMUM_THREADS=1 .venv/bin/python -m training.roles "$out" "$out/roles.json" "$out/training.json"
.venv/bin/python -m unittest training.test_roles
```

The following commands use the [committed predictors](../research/weights/roles.json). The two simulation jobs cover complementary tables of the same schedule. Each line records the seed, player identifiers and scores of the four seat rotations in that identifier order. Worker count does not change the deal schedule. Rankings use exact twelfths of a first-place credit. The published matrix uses the same units. For example, divide an entry by 12 and by 64 to get that player’s share in matches with the column opponent.

```sh
out=runs/roles-league
mkdir -p "$out"
cp reports/phase9-training.json "$out/"
python3.12 -m wizard_ai.phase9 old --workers 4 --out "$out/phase9-old.jsonl"
python3.12 -m wizard_ai.phase9 new --workers 4 --out "$out/phase9-new.jsonl"
python3.12 -m wizard_ai.phase9_report --root "$out" --write
diff -u reports/phase9.md "$out/phase9.md"
```

To verify the published results from their per-game scores run `python3.12 -m wizard_ai.phase9_report`. The [league tests](../tests/test_phase9.py) also compare the shipped policies with the research adapter on full matches and verify the all-pairs schedule.
