# Phase 9 · Elite and Champions evaluation plan

Use the [original 52-model Open standings](phase9-ranking.json) at `a32a3ec` for both
invitations. Freeze the policies, sample budgets, match rules and ordering before scoring.
The Champions roster is the Open top eight regardless of the Elite results.

| League | Open places | Distinct four-player lineups | Fresh deals per lineup | Inclusive seed range | Games per player | Games per pair |
|---|---|---:|---:|---|---:|---:|
| Elite | 1–16 | 1,820 | 1 | 13,000,000–13,001,819 | 1,820 | 364 |
| Champions | 1–8 | 70 | 13 | 14,000,000–14,000,909 | 1,820 | 780 |

Run all four-player combinations in Open rank order within each pass. Each seed
generates a full 13-hand match on the 7 → 1 → 7 schedule. Randomize seating and
rotate the four players through the same four hands at every deal. Verify all
four games before saving the scores. Every model plays 455 independent sets of
deals per league. The leagues have disjoint seeds and use no training updates.

Rank by first-place credit, split equally on ties. Break exact ties by total
points and then model ID. Report mean score, first-place share and approximate
95% intervals. For the new leagues, treat the four rotations as a single
observation. Retain the original Open intervals over 16 cycles. Compare rankings
within each field and show all 16 qualifiers. A missing entry means the player
did not enter. No combined score or change to the game's menu is planned.
