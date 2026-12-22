# Katakuri challenge

The goal for one frozen policy is **70% Gauntlet and 38% Champions**
in the same trial. Use every game in each field. A game awards 12 units of
credit split evenly among the players tied for first. Compare integer totals
against the targets before rounding. Keep every completed attempt, and stop
at the first success. Only the challenger’s results count toward the targets.

| Field | Games per policy | Credit needed | Games against Katakuri |
|---|---:|---:|---:|
| Gauntlet | 10,560 | 88,704 of 126,720 | 1,760 |
| Champions | 12,320 | 56,180 of 147,840 | 3,080 |

The [schedule](../wizard_ai/paired.py) retains the [previous field](summit-protocol.md)
and adds Katakuri at full strength. Each Gauntlet half covers all 110 ordered
pairs of distinct styles, two primary intensities (55% or 100%), a secondary
at 80% and six possible third opponents (League PPO, League DQN, Meruem,
Komugi, Isagi, Katakuri). Each Champions half covers all 220 triples from
the eight Phase 16 finalists and those four promoted players seven times.
All players rotate through all four seats for each deal block.

Freeze the challenger on GitHub before the run ID selects lineups and deals.
Use separate streams for deal seeds, seat order and decision randomness.
Play a matched control with only the challenger replaced by Katakuri, giving
45,760 matches overall. A control against Katakuri uses two independent
copies. Compare paired first-place shares and mean scores by deal block.
Separately compare the two players in the actual games where they meet.
Use approximate 95% intervals for the mean of four-rotation blocks,
without adjustment for multiple comparisons.

Every match uses 13 hands from seven cards down to one and back, secret
bids and split wins. A player sees only its hand and that match’s public
record. It receives no opponent identities, league flags, deal randomness,
hidden cards, secret bids or earlier matches. Practice and scored games are
separate. Audit every game, independently replay one paired block per
field per shard in Python (320 matches), and archive every score for recount.
Results do not change the Hard roster or advice.
