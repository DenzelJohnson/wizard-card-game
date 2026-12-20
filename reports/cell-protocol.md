# Project Cell · Qualification test

The first single frozen policy to reach **50% Gauntlet** and **26% Champions**
in the same evaluation completes the project. No subsequent candidate is
built once one qualifies. Record each attempt, including failures. Each
attempt uses the following complete schedule exactly once. Replaying an
infrastructure failure uses the original seeds.

## Starting fresh

Cell receives the acting player's hand, public game state and an independent
decision stream. Each seat starts unknown. No model IDs, league flags, opponent
libraries, cross-match memory, private bids or deal seeds are available to the
decision policy. Within a game it may adapt to the hands played so far.
Nothing carries over between rotations. Doctor Strange II is excluded.

## Schedule

Use the same field definitions as [Phase 17](phase17-protocol.md) with
40 complete cycles. In each four-game block the lineup rotates across
the same deals through all seats. Each match is a complete 7 → 1 → 7 game.
The [scheduler](../wizard_ai/cell.py) uses disjoint seed ranges for each
candidate. These begin at 38,000,000 for candidate 1 and advance by 100,000
for each subsequent attempt. Seats are shuffled before rotation.

* **Champions** includes all 56 triples from the eight Phase 16 Champions
  finalists. The challenger plays 8,960 games.
* **Gauntlet** includes all eleven styles at 55% and 100% intensity, a
  different style at 80% and either League PPO or League DQN. Every ordered
  pair of styles appears equally often at each intensity with each neural
  player. The challenger plays 7,040 games.

Every match awards 12 units of first-place credit split evenly among the
top scorers. Use the full integer totals to test both thresholds. No rounding,
best subset, rerolling or pooling of different players. Report approximate
95% intervals across independent four-game blocks. These describe sampling
uncertainty for each attempt. The thresholds apply to observed shares. With
repeated attempts, selection can favor a lucky result. A pass alone cannot
establish a guaranteed long-run win rate or performance against people.
