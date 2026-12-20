# Champions League rerun with the Elite top eight

Freeze the [Elite results](phase9-leagues.md#elite-league) at `c47a02e`. In
finishing order the entrants are Move Selector, Adaptive Ensemble, Trump + Bid
Specialists, Bid + Play Specialists, Bid Specialist · Ensemble Play, Trump
Specialist · Ensemble Play, Purely Self Trained · PPO and Policy & Value
Search · Generation 0.

Use the original Champions format, models and search budgets. Play all 70 groups
of four in Elite rank order for 13 passes on independent seeds 15,000,000 through
15,000,909. Each seed generates a full 7 → 1 → 7 match. Rotate all four seats
on the same deals, independently verify each game and keep the rotations together
when estimating uncertainty. That gives 3,640 games, 1,820 per entrant and 780
shared by each pair.

Split first-place credit equally among tied winners. Order by total credit,
then points, then model ID. Compare Bid + Play Specialists with each rival
in their shared four-player games, reporting first-place credit and how often
each scored more than the other. These seven subsets overlap. Keep this run
separate from the [Open-qualified Champions standings](phase9-leagues.md#champions-league).
