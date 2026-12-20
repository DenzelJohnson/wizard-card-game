# Amazo · Training and evaluation plan

The primary Phase 15 question is how often each model wins at a table with
two unfamiliar strategies and one strong neural player. A separate comparison
asks how often it finishes ahead of the targeted opponent, with equal scores
reported separately. The earlier Champions and Open tables remain historical.
There is no automatic change to the live Hard menu or hints.

## Development

* [Phase 10](../training/GAUNTLET.md) uses the nine named models and two new
  combinations. Trump + Council and Bid + Council replace only the corresponding
  decision in Council of Wells with a Phase 9 specialist. Seeds 16,000,000 through
  16,000,109 test 11 target styles, each at full and 55% intensity with a different
  accompanying style at 80% and one League PPO or DQN player. The next 22 seeds
  use League PPO, League DQN and League Hybrid DQN together. Each player faces
  440 style games and 88 reference games. Later versions repeat this panel.
* [Phase 11](../training/SCOUT.md) checks the profiles against scripted behavior
  on a separate series starting at 17,000,000.
* Phases 12–13 train Darwin II, Doomsday II and Amazo on disjoint match splits
  from 18,000,000 through 18,006,143. The network combining the two advisers
  sees their predictions on matches neither adviser trained on. The control
  removes prior-hand results from Amazo, retaining current scores and live play.
* Phase 14 uses two generations of 1,024 competitive training games starting
  at 19,000,000 and 20,000,000. Half include one of the parent's three lowest
  first-place shares on the 11 development styles, determined before each
  generation. A low share can reflect the other two seats or sampling noise.

## Phase 15 · Frozen panels

Run all 11 original entries, Darwin II, Doomsday II, Amazo, its history control,
and both self-play generations. Keep all versions regardless of earlier standings.

| Field | Independent deal sets | Games per entrant | Seeds |
|---|---:|---:|---|
| Unseen strategies | 96 | 384 | 23,000,000–23,000,095 |
| Familiar styles on new deals | 66 | 264 | 23,001,000–23,001,065 |
| Champions | 32 | 128 | 23,002,000–23,002,031 |

Each [unseen strategy](../training/UNSEEN.md) is the target on 24 deal sets
alongside another held-out strategy and League PPO or League DQN. Only the
decision rules are new. Some of the underlying networks have appeared before.
The style field uses 70% and 90% intensity alongside a 45% style. The Champions
opponents are Blackbeard, Darwin and Council of Wells. An entrant can face
another independent instance of itself. No opponent identities enter the views.

The four rotations of each 13-hand deal set stay together. Candidates replace
one another at the same tables. The simulator verifies every replay. Report
first-place credit split equally on ties, mean scores and paired differences
versus Darwin. Approximate 95% intervals use variation across independent
deal sets, including all four rotations within each. These are pointwise
descriptive comparisons without correction for multiple testing. Rank each
field separately by credit, breaking exact ties by total points then identifier.
The [human protocol](human-evaluation.md) is for later trials.
