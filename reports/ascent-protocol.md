# Project Cell follow-up

Meruem remains the winner of [the original experiment](cell-1.md) and the
live player. Starting with candidate 2, freeze and evaluate one policy at
a time. Stop immediately once a **single** frozen policy earns **60% in
Gauntlet** and **35% in Champions** on its full fresh schedule. These
require 50,688 and 37,632 units of split first-place credit respectively.
Record every attempt, regardless of outcome. Do not replace the live model.

The [original protocol](cell-protocol.md) applies to everything except those
thresholds and the starting candidate number. That includes the 7,040 and
8,960 games per attempt, all four seats on each deal, identical opponents
and intensity balance, independent decision randomness, fresh deal blocks,
no out-of-game opponent information, and no rerolls. Each decision uses
only the player's hand and facts visible at that point of this match.
No opponent-specific playbooks, competition labels, Doctor Strange II,
or information from other matches are allowed. Development and integration
checks use separate seeds.

Every run includes a rules audit. Compare all scores on 40 predetermined
four-game blocks per candidate with an independent Python match engine.
Recount from archived scores using the exact integer thresholds. Confidence
intervals use four-game blocks, with no adjustment for sequential selection.
A qualifying observation does not guarantee that either true share exceeds
its threshold or predict performance against humans.
