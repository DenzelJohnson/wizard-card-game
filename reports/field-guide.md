# What worked in Wizard AI phases 4.0–6.0

**The adaptive ensemble was stronger at elite tables. Keep League Hybrid Mathematical/DQN as the released all-purpose reference.** Across 23,100 verified evaluation games we found a substantial gain against strong opponents and a measurable weakness against the fixed benchmark trio.

## Independent test of the finalist

The [selection rule](elite-protocol.md) picked one finalist from the development tests. We then evaluated it on fresh deals. Each row covers 210 independent deals, each rotated through four seats. Direct play put both contenders at the same table. The other rows compare the two players separately with identical opponents on the same deals.

| Opponents | Adaptive ensemble | Released reference | Advantage in percentage points | Paired 95% interval |
| --- | ---: | ---: | ---: | ---: |
| Direct, both at the table | 32.58% | 23.75% | +8.83 | +4.57 to +13.09 |
| Elite trios | 34.72% | 27.24% | +7.48 | +4.06 to +10.90 |
| Mixed | 44.15% | 42.62% | +1.53 | −1.80 to +4.86 |
| Fixed benchmark trio | 53.20% | 60.58% | −7.37 | −10.83 to −3.91 |

The table shows first-place credit, with ties split equally. Gaps use unrounded shares. In 840 direct games, the ensemble scored more points than the reference 444 times, drew 28 and scored fewer points 368 times.

The ensemble cleared both strong-opponent criteria. Its fixed-field decline exceeded the three-point limit specified before confirmation. The comparison against mixed players is inconclusive. The release keeps the same menus, help model and saved-game identities. The ensemble is available for research as `ensemble` in the [tournament adapter](../research/policy.mjs).

## Why the opponent field matters

The original fixed-panel champion was League Hybrid Mathematical/DQN. It stayed in every experiment as the reference. In the opening [Elite League](elite-season.json), standalone League DQN led with 32.42% of first-place credit and standalone PPO finished at 31.71%. The deployed reference had 26.41%. League DQN's advantage over the reference was 6.01 percentage points across 210 deal sequences, with a pointwise 95% interval of +1.80 to +10.23 points. They shared a table in 360 games. League DQN scored higher in 197, lower in 152 and tied in 11.

In the development tests, Purely Mathematical earned 58.21% against the fixed players and 14.29% against elite trios. The Transformer earned 56.19% and 32.14% respectively. That reversal is a reason to keep separate rankings for distinct fields. It does not identify a universally strongest strategy.

## What the experiments taught us

**4.1 · Match-win search.** Both networks were held fixed while changing the hand objective. The DQN version gained 5.4 points against fixed opponents and lost 7.1 points in direct play. Both intervals include zero. Retraining the PPO guide for 8,192 matches then lifted its direct credit by 5.6 points compared with the frozen match-win PPO. That interval also includes zero. See the [search controls](../training/MATCH-WIN.md).

**4.2 and 4.3 · Opponent inference.** On held-out opponent types, learned per-card log loss improved from 0.59868 to 0.57655. Calibration error rose slightly. With the guide unchanged, belief weighting lifted mixed-field first-place credit by 3.5 points for DQN and 6.8 for PPO. The corresponding direct changes were −0.7 and −1.9 points. The [prediction results](belief.md) are stronger evidence for inferring where cards are than for winning more games.

**4.4 · Adaptive ensemble.** A learned vote combines League DQN, PPO, League PPO and search guided by the belief model. On 15,428 held-out disagreements the estimated value of a single decision was close to that of a fixed blend. In full development games the ensemble earned 38.93% against the incumbent's 20.00% at the same tables. This was a selection result. See the [vote and training labels](ensemble.md).

**4.5 · Scaling.** PPO and DQN each trained for one million additional full matches with a final first-place reward, totaling 99,644,517 voluntary learner decisions. DQN’s average elite and direct gap was −3.66, −3.04 and −9.02 points at 250k, 500k and 1M respectively. PPO’s was +3.10, −2.50 and −2.08. Neither qualified for the extension to five million. The [training statistics](scale-training.json) include exploration, earlier policies and a separate mix of opponents. They should not be used to rank the final hybrids.

**5.0 · Transformer.** The attention model imitated the search teacher on 89.36% of bids and 77.59% of voluntary card plays. Hiding completed-trick tokens barely changed imitation accuracy. Its same-table first-place share was 29.17% versus the incumbent's 21.67%, with a gap interval spanning zero. See the [teacher replay evaluation](transformer.md).

**6.0 · Search and self-play.** Generation 3 reached 36.31% of first-place credit in direct games, up from 34.64% for the initial search. The estimated improvement was 1.7 points with a 95% interval of −8.8 to +12.2. Three updates improved visit prediction, but the match results leave the benefit of learning uncertain. See [training and search details](../training/ZERO.md).

The [complete tournament](elite-results.md) includes the training-scale comparison, controlled changes, intervals, exact checkpoint IDs and individual reports. All comparisons measure first-place credit in four-player 7 → 1 → 7 games. No human games were used.
