# Phase 17 · Kakashi and Kakashi II

## Models and training

Both models let Hiruzen choose trump. For a bid or card they take Hiruzen’s
proposal and the proposal of Darwin (Kakashi) or Darwin II (Kakashi II).
They keep agreements. At disagreements a separate learned selector for each
pair chooses between those two legal moves. It sees the current player's hand,
public game state, neural preferences for the two options and ratings based
on earlier public bids and trick counts. Other players' current bids are hidden
until play. The first selector reuses Darwin's internal ensemble recommendation,
which is identical to Hiruzen for bidding and card play.

Generate 4,096 training and evaluation matches starting at seed 34,000,000.
Rotate the observed seat and sample neural and scripted players. In training
only, replay the rest of a hand after each proposal, using identical hidden
hands and controlled policy randomness. Verify that replaying the actual
action reproduces the seat's points. The target is the difference in estimated
match-winning credit after the hand, scaled as in the original Darwin training.
The other players' hidden cards only determine replay outcomes. A replay
with these continuation policies approximates how a full model would perform.

Use the first 3,072 matches to fit each selector, 512 to choose among ridge
regression and three neural ensemble checkpoints, and 512 to measure the
chosen selectors. All decisions from the same match remain together.
Freeze the parent policies, selector weights and schedules before testing.

## Independent full games

The [schedule](../wizard_ai/phase17.py) uses 16 shards with disjoint seeds
starting at 35,000,000. Rotate each lineup through four seats on the same
13 hands. Use Phase 16 search budgets, including 64 samples for the new
models. Each game runs the Phase 16 legality and scoring audit. Record
first-place credit split equally on ties, then total score and ID to break
exact ties. The Phase 16 standings and qualification rules remain historical.

| Matched field | Opponents | Games per contender | Total games |
|---|---|---:|---:|
| Mixed | All 60 existing models, shuffled into triples twice per shard | 2,560 | 12,800 |
| Champions | All 56 triples of the previous eight finalists per shard | 3,584 | 17,920 |
| Gauntlet | Each of 11 styles at 55% and 100%, another style and a league neural player | 2,816 | 14,080 |

On these three panels, replace the same seat with each of Kakashi, Kakashi II,
Hiruzen, Darwin and Darwin II. Use identical decks, seats and search streams.
If a parent is also a rival, a separate independent instance fills the rival seat.
Rank only the five tested contenders. Give each field equal weight in the overall
comparison. Keep every four-rotation deal set together for paired intervals.
The five primary comparisons are the two new players against each other and
each against its two parents. Use 95% simultaneous intervals across these five
overall gaps. Field-specific intervals are descriptive.

| Shared tables | Games |
|---|---:|
| Both challengers with each of the 60 previous models paired with another model | 1,920 |
| Both challengers with Hiruzen and Darwin | 960 |
| Both challengers with Hiruzen and Darwin II | 960 |

These separate direct games measure first-place share and which challenger
outscored the other. They do not affect the matched standings or training.
The total evaluation is **48,640** games. The smaller sample can detect large
changes more readily than small ones. Do not use these standings to replace
the much larger Phase 16 league results.
