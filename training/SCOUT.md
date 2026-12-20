# Phase 11 · Per-seat opponent profiles

[Scout](../research/scout.ts) returns 96 numbers in three blocks of 32.
`+1` is the next seat clockwise from the observer, `+2` is opposite and
`+3` is the previous seat. `SCOUT_NAMES` lists the fields in the same
order as `scout(view)`. `SCOUT_WIDTH` is the full vector length. Every
feature is in [−1, 1] on a legal game view.

## What a seat can see

The profile is rebuilt at each decision. A new match starts with equal
priors for all three rivals. No player identity, model label, seed, stock,
other hand or private bid enters the profile.

* Only results before the current round count. Without a round number,
  Scout ignores the score sheet. Each completed hand supplies public bids
  and tricks won. Their trick total gives the hand size.
* Optional `scores` on a completed result are the scores **before** that
  hand. When absent, Scout reconstructs them from earlier results. A
  complete `plays` array and `trump` enable the historical card features.
  The [training simulator](match.mjs) supplies these when its fifth
  argument is an empty results array. Bare score sheets still work.
* Only during play does Scout read the revealed bids, completed tricks
  and current table. It uses the count of cards left at the observer’s
  turn to locate the current trick within the hand. It never inspects the
  cards in the observer’s hand. Known voids reset at every deal.

## Reading a block

Rates use `(sum + weight × prior) / (observations + weight)`. Most have
four prior observations. A single exact bid moves the initial 50% estimate
to 60%. The uncertainty features give the remaining prior weight fraction.
They measure exposure, without estimating a probability of being right.

| Fields | Interpretation |
| --- | --- |
| `uncertainty`, `exact`, `overbid`, `underbid`, `missShare` | Prior weight, frequency of hitting the bid, bidding more than won, bidding less than won, and mean absolute error divided by hand size. |
| `zeroBid`, `bidShare`, `bidHalf`, `zeroExact`, `largeExact` | Zero bids, mean fraction of available tricks bid, bids for at least half, success conditional on bidding zero or at least two. |
| `bidAhead`, `bidBehind`, `scoreMargin` | Bid share conditional on starting as sole leader or behind the leader. Ties at the top count toward neither. Current margin is the seat’s score minus its best rival’s score, scaled by `tanh(margin / 80)`. |
| `exactChange`, `bidChange` | Recent mean minus earlier mean, multiplied by `k / (k + 3)`. The recent window covers the last `k = min(3, floor(hands / 2))` hands. The change is zero until two hands finish. |
| `timingUncertainty`, early and late Wizard, Jester and trump rates | Count cards in the first and last halves. Omit the middle trick of odd hands. The forced last card still records what was saved. Rates use 12 prior cards at deck frequencies. No-trump hands contribute no trump observations. |
| `overtakeChasing`, `overtakeMet` | How often a follower overtakes a numbered card while still needing tricks or after reaching the bid. Later cards may beat this play. |
| `cut`, `powerLead` | Among ordinary off-suit replies to a non-trump lead while a numbered card is winning, how often the reply is trump. Among opening leads, how often the card is trump or a Wizard. |
| `voidTrump`, `voidLed`, `void0` through `void3` | Current public evidence of missing the trump suit, the led suit, or a particular suit. A special alone never proves a void. |

Tactical rates exclude the final forced play. They describe observed
choices, including cases where following suit left no alternative.

## Checks on fresh deals

The [benchmark](scout-check.mjs) ran 9,216 matches. Each comparison used
1,536 new deals, evenly covering all four observer positions and all six
ordered pairs of rival positions. The observer and the remaining seat
played Advanced. Only the observer’s bidding view at the start of the
next hand was scored. Style labels were used to assign seats and evaluate
the profiles. No classifier was fitted.

**Individual classification** uses a single rival’s profile. A bid share
above one quarter predicts Gambler, as does a positive overbid rate minus
underbid rate in a separate test. Values below each threshold predict
Coward. The diluted version activates the style independently on half of
decisions on average. All ties receive half credit.

| Signal and style intensity | 0 hands | 1 | 3 | 6 | 9 | 12 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Bid share, full | 50.0% | 83.8% | 96.3% | 100% | 100% | 100% |
| Bid direction, full | 50.0% | 68.5% | 85.1% | 96.5% | 99.4% | 99.8% |
| Bid share, half | 50.0% | 73.5% | 81.5% | 88.6% | 92.9% | 95.4% |
| Bid direction, half | 50.0% | 62.1% | 69.9% | 79.8% | 86.8% | 88.8% |

**Paired comparisons** measure how often the first seat’s signal exceeded
the second seat’s in the same match, again with half credit for ties.
The combined timing signal adds early Wizard and trump rates and
subtracts both late rates.

| First seat vs second seat and signal | 0 hands | 1 | 3 | 6 | 9 | 12 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Bully vs Advanced, overtake after reaching bid | 50.0% | 55.2% | 62.1% | 68.2% | 69.6% | 74.5% |
| Sprinter vs Hoarder, combined timing | 50.0% | 82.3% | 94.0% | 95.4% | 95.2% | 98.7% |
| Advanced vs Advanced, overtake after reaching bid | 50.0% | 50.4% | 50.7% | 50.7% | 51.3% | 50.9% |
| Advanced vs Advanced, combined timing | 50.0% | 49.6% | 50.8% | 49.9% | 49.7% | 50.6% |

Chameleon illustrates a limitation of averaging a whole match. After
its switch to Coward in hands 7–9, its average `bidChange` was −0.143
against +0.010 for Advanced. Its overall `bidShare` was already close
to Advanced at 0.220 against 0.231. By hand 12 the average change had
returned to +0.005. Short windows can be noisy, and a shift in hand
length also changes the bids available.

The results describe [scripted opponents](GAUNTLET.md) in the 7→1→7
format. The six observations per match are correlated. Strong separation
of extreme scripts does not establish human behavior, individual skill
or a gain in match wins. The [full results](../reports/phase11.json)
include seed ranges, means, ties and both comparison methods.

## Reproduce

Run from the repository root with Node 24 and the project dependencies.

```sh
npm run test -- research/scout.test.ts
node --experimental-strip-types training/scout-check.mjs | cmp - reports/phase11.json
```

Omit the pipe to print the report or pass an unused output path after
`training/scout-check.mjs` to save a copy.
