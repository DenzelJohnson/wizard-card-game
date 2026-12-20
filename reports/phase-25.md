# Phase 2.5 · Mathematical opponents

**Both mathematical players beat the original simulation benchmark.** Against the same
three opponents, Purely Mathematical earned 55.52% of first-place credit and Monte Carlo
earned 54.94%. The original Statistical player earned 33.04%. That puts tree search
**22.48 percentage points ahead of Statistical** with an approximate 95% interval of
18.55 to 26.41 points. Its advantage over Monte Carlo was only 0.58 points with an
interval of −3.23 to +4.40. The data leave the order of the top two open.

[Play Hard mode](https://denzeljohnson.github.io/wizard-card-game/) ·
[Progress and setup](../RESEARCH.md) · [Phase 2](phase-2.md)

## Hard mode rankings

Each model played **800 matches** against the same three Phase 2 opponents
(Intermediate, Advanced and Statistical with 16 samples). Each of 200 independent
deals was played in all four seats. Across the 12 choices that makes 9,600 games.
The game uses this [standings file](phase-25-panel.json) for the picker.

| Model | Win share | Approx. 95% interval | Mean score | Exact bids |
| --- | ---: | ---: | ---: | ---: |
| Purely Mathematical (tree search) | 55.52% | 52.23%–58.82% | 224.30 | 73.71% |
| Mathematical · Monte Carlo | 54.94% | 51.74%–58.14% | 224.72 | 73.80% |
| Simulates Possible Outcomes · 256 | 39.19% | 36.48%–41.90% | 190.19 | 68.94% |
| Simulates Possible Outcomes · 64 | 37.27% | 34.51%–40.03% | 186.35 | 68.13% |
| Simulates Possible Outcomes · 16 | 33.04% | 30.57%–35.51% | 178.40 | 66.44% |
| Simulates Possible Outcomes · 4 | 24.67% | 21.98%–27.36% | 161.78 | 63.44% |
| Tracks played cards, opponent bids, and missing suits | 21.42% | 19.11%–23.73% | 147.76 | 60.39% |
| Bidding, trump and trick management | 15.06% | 13.02%–17.10% | 130.96 | 56.83% |
| Classic Medium | 14.75% | 12.52%–16.98% | 125.96 | 57.82% |
| Card-strength Calculations | 3.67% | 2.43%–4.90% | 54.41 | 45.99% |
| Random | 0.00% | — | -135.28 | 22.32% |
| Classic Easy | 0.00% | — | -136.55 | 22.12% |

A tie for first splits the credit equally. These percentages come from separate sets
of games, so they do not sum to 100%. A zero means no firsts were observed in this
sample. Each result describes play against the fixed bots. In a solo Hard match,
the three opponents all use your selection and play against you.

The biggest gains came on longer hands. On seven-card deals, Purely Mathematical
hit its bid **70.88%** of the time and Statistical hit **58.88%**. On one-card deals
they hit 85.38% and 84.62%. Bid accuracy measures both the bid and how successfully
the player followed through.

## Mixed tables

We played every four-player combination of the five original Python opponents and the
two mathematical browser players. Each of 100 deal seeds covered 35 lineups and four
seat rotations, giving **14,000 verified games** and 8,000 appearances per player.
[All lineups and paired results](phase-25.json)

| Model | Win share | Approx. 95% interval | Mean score | Exact bids |
| --- | ---: | ---: | ---: | ---: |
| Mathematical · Monte Carlo | 52.12% | 50.92%–53.31% | 217.03 | 72.12% |
| Purely Mathematical (tree search) | 51.30% | 49.97%–52.63% | 215.07 | 71.82% |
| Simulates Possible Outcomes · 16 | 28.64% | 27.66%–29.62% | 171.44 | 65.06% |
| Tracks played cards, opponent bids, and missing suits | 21.42% | 20.12%–22.73% | 153.92 | 61.25% |
| Bidding, trump and trick management | 18.14% | 16.89%–19.38% | 146.24 | 59.40% |
| Card-strength Calculations | 3.35% | 2.83%–3.88% | 66.38 | 47.72% |
| Random | 0.03% | 0.00%–0.07% | -131.65 | 22.53% |

Monte Carlo led by 0.82 points here (95% interval −0.45 to +2.09). In their
4,000 games together, Monte Carlo finished ahead of tree search 1,938 times,
tied it 164 times and finished behind 1,898 times. Each new player exceeded
Statistical by over 22 percentage points. Phase 2 used a weaker field, so its
51.13% for Statistical belongs to that earlier comparison.

## Does a larger sample help?

The four simulation budgets also played one another on 200 separate seeds with
four rotations, for **800 games**. [Budget comparison](phase-25-sweep.json)

| Model | Win share | Approx. 95% interval | Mean score | Exact bids |
| --- | ---: | ---: | ---: | ---: |
| Simulates Possible Outcomes · 256 | 29.40% | 26.71%–32.08% | 178.79 | 66.87% |
| Simulates Possible Outcomes · 16 | 27.29% | 24.64%–29.94% | 169.44 | 64.99% |
| Simulates Possible Outcomes · 64 | 26.96% | 24.28%–29.63% | 176.88 | 66.46% |
| Simulates Possible Outcomes · 4 | 16.35% | 14.08%–18.63% | 150.99 | 61.79% |

The 256-sample model beat the four-sample model by 13.04 points (95% interval
9.26 to 16.82). Its lead over 16 samples was less certain in this particular test.
In the fixed-opponent comparison even 256 samples trailed Purely Mathematical
by 16.33 points (12.53 to 20.14). The engines also differ in their search space,
opponent models and work per decision. This comparison measures playing strength
at the shipped settings, without equalizing compute time.

## What the two mathematical players do

- **Trump.** Both prefer long suits with high cards. A Wizard flip always requires
  a suit. A Jester flip leaves the hand without trump.
- **One-card bids.** Group equivalent cards, preserve physical multiplicity and
  count possible outcomes for all three opponents without replacement. The uniform
  case has 58 × 57 × 56 = 185,136 assignments. If another dealer calls trump on a
  Wizard, assume they choose their held suit, or clubs with a special. Under the
  scoring rule, bidding one beats zero when the chance of taking the trick exceeds
  3/7. Exactness depends on the stated model of the dealer.
- **Last to act with two cards.** Enumerate the forced final trick after each
  legal choice. Weight unseen holdings uniformly subject to visible cards and
  suits opponents have proved they lack. Earlier two-card positions still use
  simulation because the other players have choices.
- **Other bids and plays.** Evaluate every legal option. Sample hands from unseen
  cards, leaving the unused stock out of play and respecting known missing suits.
  During bidding, predict opponents' bids independently. After the reveal, give
  more weight to holdings that fit their bids and the dealer's trump call. Model a
  mix of opponents who spend or conserve high cards. Score each simulated hand.
- **Monte Carlo** compares actions on up to 64 common deals. **Purely Mathematical**
  uses the same method for bids and short hands. With four or more cards left to
  play it uses single-observer information-set Monte Carlo tree search. It allocates
  up to 64 trajectories per legal action in total, spending more of the budget on
  promising branches. The tree groups future decisions by public play sequence.
  Opponents follow the sampled strategies. Unseen hands stay out of tree keys.
- **Limits.** Both bound sampling attempts and give the Advanced choice a small
  preference to reduce noise. They estimate expected points this hand. They do
  not yet account for overall standings when choosing how much risk to take.
  These are fixed strategies. Human strength and optimal play remain untested.

[Engine code](../src/ai/engine/) · [Exact enumeration checks](../src/ai/engine/engine.test.ts)
· [Two-card strategy example](../analysis/verify_bid_boundary.py)

## Reproduction

Use Python 3.12.10 and Node 24.1.0 from the repository root. Each output path must be new.

```sh
npm ci
npm run check
python3.12 -m unittest discover
mkdir -p runs
python3.12 -m wizard_ai.phase25 --seed 410000 --blocks 100 --workers 4 --out runs/mixed.json
python3.12 -m wizard_ai.phase25 --seed 420000 --blocks 200 --workers 4 --sweep --out runs/budgets.json
python3.12 -m wizard_ai.panel --seed 430000 --blocks 200 --workers 4 --out runs/fixed.json
```

Together these are **24,400 games** on 500 distinct deal seeds. Each seed fixes a
complete 13-hand match. All rotations and lineups within a seed share its deals.
The Python verifier independently replays every game. The panel passes only
the acting seat's private observation to the same TypeScript policies used in
the browser. The three fixed opponents use the original Python implementations.

Intervals use the mean ± 1.96 standard errors across independent seeds. For gaps,
subtract each pair's results within a seed first. These approximate intervals are
unadjusted for multiple comparisons and are unreliable for rare wins. Reported
rankings describe this experiment and can change on fresh seeds or new opponents.
