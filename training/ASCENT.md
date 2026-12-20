# Project Cell follow-up

[Qualification protocol](../reports/ascent-protocol.md) · [Original Meruem](CELL.md)

## Komugi · Candidate 2

The [rollout engine](../research/ascent/engine.cpp) uses a new small network
to predict its own later plays. It learns from 6,144 fresh games with a
rotating Meruem seat using 24 samples, self-play PPO bids and trumps,
and noisy PPO opponents. Each label precedes exploration. The first
4,608 games are training data. The last shard is divided by decision count
into validation and held-out examples, so one game can straddle the
validation and held-out boundary. [Training results](../reports/ascent-training.json)
measure imitation of those labels and have no role in qualification.

At each decision a fresh profile for each seat is fitted to completed public
hands. The profiles estimate bid deviations and the likelihood of neural,
aggressive, frugal or high-card play. No stored player identities or prior
match estimates are used. The public record omits former upcards, so the
predictor uses a neutral special placeholder for them, retaining the actual
trump. Current cards are drawn without replacement and constrained by
known voids. In play, sampled holdings are weighted by agreement with
observed bids and plays. The three seats cannot share a physical card.
Secret opponents' bids are generated before comparing our bids.

Both bidding and card play compare all legal actions on the same possible
deals. At the default budget of 64 this gives 384 bid simulations and
256 play simulations per action, doubled in the last hand. A bounded
rejection loop allows a smaller sample on constrained positions and falls
back to the network if none is possible. Single-card bids use the uniform
exact calculator. Trump selection uses the original PPO. The match utility
estimates remaining competition from scores and past misses, and uses split
first-place credit in the final hand with a small score-margin tiebreaker.

## Isagi · Candidate 3

The third candidate keeps the same predictor and changes the search. It
maintains a joint distribution over possible hands and six general playing
styles. A card observed midway through the hand can change both beliefs.
The model allows mistakes and estimates how often each opponent varies their
play. A new estimate of future scoring combines previous contract misses,
unusual bids and unexpected plays, all from the current match.

When the upcard is a Wizard and there are at least two cards in hand, the
dealer compares the best estimated bid for each of the four legal suits
on matched simulations. It gives a small preference to the PPO trump.
The default budget increases to 576 deals per bid and 448 per play,
doubled in the final hand. The one-card hand is unchanged.

## Reproduction

Use the frozen commit of the desired trial for its exact build script and
C++ source. [Candidate 2 source](https://github.com/DenzelJohnson/wizard-card-game/blob/775efe1cd197e237c5b78637895800ef94ea9564/research/ascent/engine.cpp)
builds `engine.wasm`. Candidate 3 builds `engine-3.wasm`. The current
adapter selects each original frozen binary by version. Substitute the
chosen candidate number for 2 in the trial commands below.

Use Node 24.24.0 x64 and Python 3.12 for tournament replays. Pretrained
weights and the WebAssembly build are checked in. To regenerate training
inputs in a fresh directory with PyTorch and NumPy installed, run

```sh
mkdir -p runs/ascent
for i in 0 1 2 3; do
  node --experimental-strip-types training/ascent-data.mjs "runs/ascent/$i" "$((41000000+i*1536))" &
done
wait
python -m training.ascent runs/ascent
sh research/ascent/build.sh
```

To recreate the full trial, run the following with an unused output directory.
The checked-in weights are authoritative for replay.

```sh
for k in {0..19}; do
  python3.12 -m wizard_ai.cell --candidate 2 --shard "$k" --root runs/reproduce-2
done
python3.12 -m wizard_ai.cell_report 2 --pack runs/reproduce-2 --replay
```

### Independent checks

Run `sh research/ascent/probe.sh` with uv available to compare the
accelerated simulator with the TypeScript rules and original PPO logits
over 50 games. The test checks every legal action list, leader, led suit,
winning card, trick count and void mask. It allows 0.001 absolute error
in the logits because the simulator uses 32-bit arithmetic.
`node --experimental-strip-types research/ascent/check.mjs` checks that
hidden metadata, unrevealed bids and other games cannot change a decision.

[Trial records](../reports/ascent-runs.json) pin the frozen commits, GitHub
runs and hashes. The [result tests](../tests/test_ascent.py) independently
recount tie shares from every archived score, check field balance and deal
separation, and compare the archived independent replays against the
predetermined sample. Pass `--replay` to the report command to regenerate
the sample with Python instead of relying on archived replays.
