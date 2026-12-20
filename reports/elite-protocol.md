# Wizard research protocol

## What counts as stronger

The deployed incumbent is `league-hybrid-dqn`, the prior fixed-panel winner. Keep that reference for every comparison. Four seats play the full 7 → 1 → 7 match. Each match contributes one unit of first-place credit, divided equally among tied winners. Scores and exact bids are diagnostics. A seat sees its own cards and public actions only. Deal and policy randomness use independent streams. The Python engine validates every tournament replay.

The opening [season](elite-season.json) takes the first eight entries by win share from the archived [matched panel](league-hybrids-panel.json). Each of 210 deals gets two disjoint four-seat groups, each rotated four times. All 70 lineups occur six times. This means 840 games per player and 360 shared games per pair. The pair score counts refer to shared games only. The pair credit gap compares both players on all 210 deals. Each interval is a pointwise normal approximation using the variation between independent deal seeds, keeping all rotations together. Screening many candidates will yield some lucky results.

## Replacement and direct tests

For each seed in each field use four seat rotations and an invariant challenger alias to preserve the deck, seating and random streams when substituting a model.

- Fixed uses the historical Python intermediate, advanced and statistical players.
- Elite cycles through all 35 trios from the other seven elite models.
- Mixed rotates a basic or Classic Medium player, a middle-tier opponent and one elite rival.
- Direct seats the challenger and incumbent together with rotating pairs of the other seven. Compare first-place credit in the same games. Also count score leads, ties and losses.

The first three fields compare the challenger with a separate incumbent run on exactly the same deals. When retesting an existing elite player, its rival copy is allowed to stay in the rotation. Direct field results have no one-size-fits-all 25% threshold. The two other seats affect both contenders.

## Decision rules

Screen each challenger on 35 seeds per field. These are development measurements. Fixed seeds intentionally overlap the prior panel. The other fields start at 4400000, 4500000 and 4600000. Keep both poor and strong results. For 4.5 extend an algorithm beyond 1M only if its mean of the elite and direct credit gaps rises at both 500k and 1M and is positive at 1M. Avoid chasing a single noisy checkpoint.

Select one research finalist by the mean of the elite and direct gaps, using mixed gap as a tie breaker. Use fresh confirmation seeds starting at 4700000, 4800000, 4900000 and 4950000, 210 seeds per field. Require positive lower limits of the paired 95% intervals in both elite and direct play, plus no drop larger than three percentage points in either fixed or mixed share. Do not tune on confirmation deals or replace the website player automatically. Results establish performance against these opponents only.

## Reproduction

Use Node 24 and Python 3.12 from the repository root. Specify a fresh output location. The generated reports include seed credit series and the 95% intervals. Worker count only changes the schedule. The training guides and selected model names are documented alongside their results.

```sh
python3.12 -m wizard_ai.elite --blocks 210 --workers 3 --out runs/season.json
python3.12 -m wizard_ai.challenge league-hybrid-dqn win-dqn win-ppo --out runs/screen --workers 3
python3.12 -m wizard_ai.challenge league-hybrid-dqn FINALIST --stage confirm --blocks 210 --out runs/confirm --workers 3
```
