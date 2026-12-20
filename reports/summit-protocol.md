# Project Cell · 70% Gauntlet and 40% Champions

For every new Project Cell trial beginning with candidate 4, keep the original
opponents and include **Meruem, Komugi and Isagi** at their full frozen settings.
This changes both fields, so earlier numbers are historical context. No direct
comparison of percentages across the two formats can isolate an improvement.

* Gauntlet uses two distinct scripted styles plus one of League PPO, League
  DQN, Meruem, Komugi or Isagi. Each of the 110 ordered pairs plays at both
  primary intensities (55% and 100%), with the second at 80%. Every combination
  with every third opponent appears twice, for **8,800 games**. Each third
  opponent appears in 1,760 games.
* Champions includes all 165 triples from the eight original Phase 16
  finalists and the three additions. Each plays 14 four-seat rotations, for
  **9,240 games**. Every rival appears in 2,520 games, including 56 matches
  where the candidate faces all three additions together.

Freeze each candidate before GitHub assigns a run ID. The
[scheduler](../wizard_ai/summit.py) uses the ID to select fresh, disjoint
deals from a separate range per candidate. Independent streams produce
lineups, chair order, deal seeds and decision randomness. The run ID and deal
seeds are available only to the harness. Each four-game block rotates all
players on the same decks. A match has the full 7 → 1 → 7 schedule, secret
simultaneous bids and split ties.

Players see only their own cards and the current game's public record.
No opponent IDs, previous matches, named opponent strategies, tournament
flags, hidden bids, undealt cards, other hands or deck randomness may inform
the challenger. No Doctor Strange II. Sampling hypothetical cards is allowed.
The simulator audits all deals and a second Python engine independently
replays one randomly selected table per field per batch, 160 games total.

Earn **73,920 of 105,600** Gauntlet credit units and **44,352 of
110,880** Champions credit units or more in one trial. Each match splits
12 units equally among first-place players. Use exact totals, never a
subset, reroll or combination of policies. Publish all trials, stop at the
first qualifying policy and leave the Hard menu and hints unchanged by
research results. Confidence intervals group all four rotations of the
same deal. They describe uncertainty for an individual attempt, without an
adjustment for selecting the first success. Results concern these simulations
and cannot establish human performance.
