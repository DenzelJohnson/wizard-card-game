# Candidate 9 · Learning from alternative moves

[Protocol](../reports/paired-protocol.md) · [Training measurements](../reports/paired-training.json) · [Frozen weights](../research/weights/paired.json) · [Research player](../research/challenge/index.mjs)

Katakuri learned to predict other players’ bids. The new player keeps
that network and trains two separate networks for its **own** decisions.
They learn from changes in the outcome when the player takes a different
action on the same deal. The research tournament uses the unchanged
Katakuri binary for both the controls and the opponent seats.

## What the practice simulator measures

For each of 32,768 fresh matches one seat is the learner. The other seats
are a mixture of generic neural and simple card policies. Their tendency
to deviate from a policy and their bid bias vary by match. No tournament
lineups, opponents’ names or scored games are used for training.

The [practice simulator](paired.cpp) forks each multi-card bid and each
play with at least two distinct choices. Each branch uses the same deck,
other bids and random draws, replacing only the action under evaluation.
Subsequent plays respond to the new position. The continuation follows
a fixed policy with a separate view for each player. The practice players
ignore the scoreboard and previous hands, so future hands on the same
deals have identical outcomes. Replacing just the current hand’s score in
the final totals therefore gives a paired comparison. Actual tournament
players can and do respond to score changes.

[Feature generation](paired.mjs) reconstructs each position with just
the learner’s hand, current scores and public history up to that choice.
It masks every bid when bidding. Each option has two training labels,
the player’s share of first place at the end of the simulated match and
its hand score less the mean of the other three hand scores. The labels
are unavailable at decision time. All candidate actions have to agree
with the legal options from the separate TypeScript rules.

## Training

[PyTorch training](paired.py) starts from the original PPO bid network and
the earlier card network. Both use the 64-feature, 32-hidden-unit format.
The objective weights final split-win credit by 0.6 and the hand margin
divided by 160 by 0.4. The latter gives a signal even when the winner
doesn’t change. It subtracts the expected value of the original policy on
the same options and regularizes the updated distributions toward that
policy. Full matches are split into 24,576 training, 4,096 validation and
4,096 held-out matches. The validation set chooses the epoch separately
for each network, allowing the unchanged model to win.

| Decision | Practice positions | Options evaluated | Epoch | Changed choices on held-out positions | Change in final share per decision, 95% interval |
|---|---:|---:|---:|---:|---:|
| Bid | 393,216 | 2,162,688 | 1 | 2,062 of 49,152 | +0.027 pp (−0.032 to +0.087) |
| Card | 1,205,418 | 3,755,624 | 15 | 17,973 of 150,927 | +0.012 pp (−0.037 to +0.061) |

The intervals group observations from the same game. Both include zero.
These measurements describe changing a single decision on a practice
trajectory. Only the full paired tournament evaluates the complete player.

## Tournament search

The [planner](../research/summit/lookahead.cpp) uses the two updated
networks for its initial preferences and the new card network for its
own simulated continuations. Opponent models keep their original priors.
The player still compares trump choices through the best available bid
in each suit, keeps the exact one-card bid rule and searches up to three
additional decisions. It starts with no information about its rivals.
Only public decisions from this match update its estimates.

For five or more remaining cards or rounds 11–13, Candidate 9 increases
its search budget by 50%. At the standard setting this means up to 768
sampled deals for each bid search or 672 for play, doubled on the last
hand. The budget for other positions and the frozen opponents stays the
same. The tournament tests the combination of learning and extra search.
It cannot separate their individual effects.

## Reproduction

Use Node 24 with type stripping, Python 3.12 with NumPy and PyTorch, and
uv for the pinned Zig compiler. Use a new practice directory. The
generator writes about 1.2 GiB. Training writes its results there so
rerunning it leaves the archived checkpoints intact.

```sh
sh training/build-paired.sh
mkdir -p runs/challenge/fresh
for part in 0 1 2 3; do
  node --experimental-strip-types training/paired.mjs runs/challenge/fresh "$part" &
done
wait
python3.12 -m training.paired runs/challenge/fresh
```

The frozen trial uses the committed weights and WebAssembly binary.
To rebuild the research player and test all three phases, run

```sh
sh research/challenge/build.sh
node --experimental-strip-types research/challenge/check.mjs
python3.12 -m unittest tests.test_paired
```

Recount the existing score archive with the recorded trial ID. Independent
replays use Node 24.24.0 x64 on PATH to match the competition runtime.

```sh
python3.12 -m wizard_ai.paired_report 9 51169660055
python3.12 -m wizard_ai.paired_report 9 51169660055 --replay runs/challenge/recheck.json
cmp runs/challenge/recheck.json reports/paired-9-replay.json
```

To regenerate the complete tournament, create an empty output directory
and run all 20 shards. Packing verifies the independent sample for both
sides before writing the score archive and reports.

```sh
mkdir -p runs/reproduction/scores
for k in {0..19}; do
  python3.12 -m wizard_ai.paired 9 51169660055 --shard "$k" --root runs/reproduction/scores
done
python3.12 -m wizard_ai.paired_report 9 51169660055 --replay runs/reproduction/replay.json
python3.12 -m wizard_ai.paired_report 9 51169660055 --pack runs/reproduction/scores
```
