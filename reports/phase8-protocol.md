# Phase 8 · Choosing an expert at each decision

The previous player picked one strategy at the start of a hand. The new question is whether the best strategy for a bid is also the best strategy for playing that hand.

## Training

Use the frozen Adaptive Ensemble and League Hybrid Mathematical/DQN as experts. Give both the same view, 64-sample budget and search seed. If the proposals match, play that move. Otherwise, predict the impact of choosing the hybrid's proposal over the ensemble's.

Generate 8,192 four-player matches on IDs 9100000 through 9108191. The first 6,144 are for training, the next 1,024 for choosing a predictor and the last 1,024 for one offline test. Separate matches before splitting individual decisions. The 20-game engineering pilot is excluded. A counterfactual replay changes one action only, then follows the original policies through the hand. Decisions use a player's own cards and public state. Only the offline label generator receives the actual holdings. Its output is the difference in [estimated first-place value](../training/MATCH-WIN.md) between the two branches. This proxy is fallible, especially if the continuation policy differs from the eventual player.

Fit a regularized linear predictor and small neural regressors. Choose the predictor by mean realized replay value on the development slice. Freeze it before tournament evaluation. Phase 7 and both experts are comparison policies. Also test the two simple combinations that let one expert bid and choose trump, then let the other play the cards. These controls measure whether a hand-written split could deliver the same benefit.

## Independent full matches

Evaluate each player over 105 fresh deals per field with four rotating seats, using starts 9400000, 9500000, 9600000 and 9700000. These use the [existing field definitions](elite-protocol.md) with fresh deals for all four groups, including the fixed opponents. The incumbent does not play a direct challenge against itself. All match replays are checked by the independent simulator verifier.

The primary comparison is the selector minus Phase 7 in first-place credit, weighted equally across fixed, elite and mixed fields. Pair the same seat rotations and opponents, cluster rotations by deal and combine the three independent field variances. Separately report same-table credit versus the incumbent, the two original expert scores and both simple controls. Secondary intervals are pointwise.

To warrant confirmation as an all-purpose upgrade, require a positive lower 95% bound on the primary comparison and in direct play against the incumbent. Also require no more than a three-point estimated drop on the fixed field against the incumbent or on the elite field against the ensemble. Keep research separate from the game until independently confirmed. Do not use this evaluation to retune the selector.
