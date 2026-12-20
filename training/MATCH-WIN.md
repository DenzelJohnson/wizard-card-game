# Phase 4.1 and 4.3 — optimizing first place

[Evaluator](../research/matchWin.ts) · [Calibration results](../research/weights/continuation.json) · [Fine-tuning](SCALE.md) · [Belief model](../reports/belief.md)

## Objective and controls

The reference player is the shipped League Hybrid Mathematical/DQN. It has two exact small-hand shortcuts for optimizing hand points. This experiment runs a common search on those positions to account for every seat's score and the remaining schedule. Trump selection still takes the highest neural score. Bidding compares all legal bids on the same sampled deals. Card selection uses the same tactical rollouts, with information-set tree search for four or more remaining cards. For long hands the trajectory count is the sample budget times the legal move count. Legal one-choice actions bypass search.

Each comparison uses the same initial deals and seat rotations. Replace `K` by `dqn` or `ppo`.

| Player ID | What changes |
| --- | --- |
| `hand-K` | Freeze the league network and use own hand points in the common search. This controls for removing the shipped small-hand shortcuts. |
| `win-K` | Keep the same weights, budget and search. Score simulated outcomes by estimated final first-place credit. In the last round choose by estimated actual credit without adding the fallback bonus or policy prior to the final ranking. Priors still guide exploration. |
| `win-K-N` | Keep match-win search and use the learned checkpoint after N additional games with final first-place reward. The checkpoint also drives trump choice. |
| `belief-K` | Keep the original frozen match-win guide and replace the heuristic hidden-card weighting with the trained likelihood. This isolates the effect of the learned sampler weighting. |

The neural guide supplies a bounded prior in approximate hand points. The search scales the change in predicted match credit by 16/3 times the current fitted score scale. Near an even scoreboard, gaining one point relative to three equal rivals therefore has local slope one. The last round uses actual fractional winner credit. Earlier rounds use a softmax of all four projected scores after applying the normal exact-bid bonus and penalties. This handles threats to the lead and score ties. It approximates the rest of the match using only the scoreboard and round, so its errors may depend on the opposing players.

## Calibration and evaluation

The [fit](continuation.mjs) uses 20,000 training and 4,000 validation matches of mixed neural policies on a separate deal stream. For each of the first twelve rounds, fit one positive scale to minimize log loss on the eventual shared winner distribution. The game rules and final-round score function are unchanged.

```sh
node --experimental-strip-types training/continuation.mjs runs/continuation.json
python3.12 -m wizard_ai.challenge league-hybrid-dqn hand-dqn hand-ppo win-dqn win-ppo win-dqn-8192 win-ppo-8192 belief-dqn belief-ppo --workers 2 --out runs/match-win
```

The research evaluator imports the committed calibration and checkpoints under `research/weights`. The commands above write a separate copy for comparison. See the [protocol](../reports/elite-protocol.md) for details of the independent validation.
