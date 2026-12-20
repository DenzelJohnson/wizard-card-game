# Phase 5 · Wizard Transformer

The [standalone Transformer](../research/transformer.ts) learned from 3,072
matches played by League Hybrid Mathematical/DQN. The model scores legal choices
in one pass for each trump decision, bid or play. A second output estimates the
acting seat's eventual share of first place, with tied winners splitting the credit.

## Following the teacher

On 256 fresh teacher games, we compared 50,973 voluntary decisions. Each percentage
is the fraction of times a policy would have chosen the teacher's move. All three
policies saw exactly the same states. The teacher made every actual move in the
replays, so these figures measure imitation. Match win rates require separate games.

| Phase | Choices | Advanced | League DQN | Transformer |
| --- | ---: | ---: | ---: | ---: |
| Trump | 216 | 72.22% | 100.00% | 91.20% |
| Bid | 13,312 | 81.62% | 84.64% | 89.36% |
| Play | 37,445 | 54.91% | 75.99% | 77.59% |

The teacher used League DQN directly for trump and guided its search with League DQN
for most bids and plays. Search used a base budget of 24 samples. The validation
games followed the 7 → 1 → 7 schedule, with the same teacher in all four seats.

## Predicting first-place credit

On all 69,848 validation decisions, including forced plays, the Transformer's
mean squared error was **0.12860**. Always predicting 25% gave 0.18264.
The [scoreboard forecast](../research/matchWin.ts) using completed rounds and
current scores gave 0.13182. The Transformer's error minus the
scoreboard error was -0.00322, with an approximate 95% interval of
[-0.00438, -0.00206]. The interval uses paired differences and groups every
decision from the same match together when estimating the standard error.

| Forecast range | Decisions | Mean forecast | Actual credit |
| --- | ---: | ---: | ---: |
| 0–20% | 35,590 | 7.14% | 7.91% |
| 20–40% | 20,925 | 28.22% | 29.36% |
| 40–60% | 7,183 | 48.70% | 49.21% |
| 60–80% | 2,917 | 68.67% | 70.07% |
| 80–100% | 3,233 | 90.76% | 90.55% |

The model slightly underestimated first-place credit in the four lowest bins.
These forecasts describe the acting seat's position before choosing an action,
with the teacher in every seat. Different opponents may change their accuracy.

## Sensitivity to public history

The [input encoder](../research/transformer-input.ts) gives each private card and
each public trick a separate token. Trick slots preserve card order and the
leader's relative seat. Trick age distinguishes earlier from later tricks.
The model also reads visible aggregate features shared with earlier networks.

Masking completed-trick tokens in the final PyTorch model left play agreement
virtually unchanged, moving it from 77.58% to 77.59%. First-place prediction
error rose slightly from 0.12860 to 0.12888. This check retains the aggregate
features and current table and uses the same weights for both runs. The deployed
evaluation above uses FP32 inputs while the training diagnostics round inputs
to FP16 for storage.

## Evidence and reproduction

- [Training procedure](../training/TRANSFORMER.md) and [configuration](transformer-config.json)
  cover 838,261 training views, 611,465 voluntary moves and 12,801 learned parameters.
- [Epoch metrics](transformer-training.jsonl) include the initialization and
  [final checkpoint](../research/weights/transformer.json) at epoch eight.
  [Exported-policy validation](transformer-validation.json) records the checkpoint
  and validation log digests.
- [TypeScript tests](../tests/transformer.test.ts) check legal actions, hidden
  information and ordering. [PyTorch parity](../training/test_transformer.py)
  checks four complete games and perturbs labels and padding to check isolation.
