# Wizard AI · Progress and evaluation

[Play Hard mode](https://denzeljohnson.github.io/wizard-card-game/) · [Research tournament](reports/elite-results.md) · [League rankings](reports/phase16.md) · [Kakashi comparisons](reports/phase17.md) · [Meruem](reports/cell-1.md) · [60% and 35% follow-up](reports/ascent.md) · [Expanded competition](reports/summit.md) · [Katakuri challenge](reports/paired-9.md)

| Stage | Status | Evidence |
| --- | --- | --- |
| 1 · Simulator | Complete | [Rules](#rules-implemented), [replay verifier](wizard_ai/validation.py) and [tests](tests/) |
| 2 · Benchmarks | Complete | Five opponents in a [20,000-game tournament](reports/phase-2.md) |
| 2.5 · Mathematical engine | Complete | [24,400 verified games](reports/phase-25.md), the original Hard choices and [browser tests](e2e/wizard.spec.ts) |
| 3 · Self-play PPO | Complete | [89,600 training matches and 12,000 tournament games](reports/phase-3.md) |
| Self-play DQN | Complete | [89,600 training matches, 11,200 benchmark games and 4,800 direct games](reports/dqn.md) |
| Mathematical/PPO and Mathematical/DQN | Complete | [12,800 benchmark games and 5,600 direct games](reports/hybrids.md) |
| League training | Complete | [16,384 training matches and 24,000 verified evaluation games](reports/league.md) |
| League hybrids | Complete | [16,000 benchmark games and 7,200 direct games](reports/league-hybrids.md) |
| Solo Hard advice | Complete | [Hints](src/ai/hard.ts) and [move analysis](src/ai/moveAnalysis.ts) follow the [Hard leader](src/ai/catalog.ts) |
| 4.0 · Elite League | Complete | [1,680 verified games among the eight leaders](reports/elite-season.json) and [paired evaluation protocol](reports/elite-protocol.md) |
| 4.1 · Match-win hybrids | Complete | [Frozen search controls and retraining](training/MATCH-WIN.md) |
| 4.2 · Hidden cards | Complete | [Seat and stock predictions on held-out players](reports/belief.md) |
| 4.3 · Belief-guided search | Complete | [DQN](reports/screen/belief-dqn.json) and [PPO](reports/screen/belief-ppo.json) results |
| 4.4 · Adaptive ensemble | Complete | [Learning to combine legal moves](reports/ensemble.md) |
| 4.5 · Training scale | Complete | [One million additional matches per algorithm](reports/scale-training.json) and [training commands](training/SCALE.md) |
| 5.0 · Transformer | Complete | [Imitation and first-place predictions](reports/transformer.md) and [tournament](reports/screen/transformer.json) |
| 6.0 · Policy, value and belief search | Complete | [4,608 self-play matches across three generations](training/ZERO.md) and [controlled comparisons](reports/elite-results.md#controlled-changes) |
| 7.0 · Opponent-Adaptive | Complete | [Public score sheet model](training/OPPONENT.md), [40 opponents](reports/phase7.md) and two new Hard choices |
| 8.0 · Move Selector | Complete | [8,192 simulated matches](training/SELECTOR.md) and [10,500 verified evaluation games](reports/phase8.md) |
| 9.0 · Specialized players | Complete | [8 lineups, 52 players and 14,144 verified games](reports/phase9.md) |
| Phase 9 · Elite and Champions | Complete | [10,920 new games and a comparison with the Open standings](reports/phase9-leagues.md) |
| Phase 9 · Champions with Elite qualifiers | Complete | [3,640 games and all seven Bid + Play matchups](reports/phase9-elite-champions.md) |
| 10 · Gauntlet | Complete | [11 scripted personalities](training/GAUNTLET.md), nine named players and two new combinations in [5,808 games](reports/phase10-games.jsonl) |
| 11 · Individual profiles | Complete | [96 public features and 9,216 validation matches](training/SCOUT.md) |
| 12 · Darwin II and Doomsday II | Complete | [Candidate scoring and strategy selection](training/AMAZO.md#phase-12--two-different-selectors) |
| 13 · Amazo | Complete | [6,144 matches split between training and evaluation](reports/phase13-training.json), [development games](reports/phase13-games.jsonl) |
| 14 · Competitive self-play | Complete | [S1](reports/phase14-1.json) and [S2](reports/phase14-2.json), each trained for 1,024 additional games |
| 15 · Unseen opponents | Complete | [13,192 held-out games with 17 entries](reports/amazo.md) |
| 16 · Ranking stability | Complete | [3.4 million games across four competitions](reports/phase16.md) and [interactive standings](reports/phase16.html) |
| 17 · Kakashi and Kakashi II | Complete | [48,640 games with all 60 prior models and 11 scripted styles](reports/phase17.md), [training](training/KAKASHI.md) and [frozen protocol](reports/phase17-protocol.md) |
| Project Cell | Complete | [Both targets met on the first attempt](reports/cell-1.md) in 16,000 games, [training details](training/CELL.md) and [test plan](reports/cell-protocol.md) |
| Project Cell follow-up | Complete | [Candidate 3 cleared 60% Gauntlet and 35% Champions](reports/ascent.md) after two 16,000-game trials |
| Project Cell · Expanded competition | Targets unmet | [Five trials and 90,200 games](reports/summit.md) including Meruem, Komugi and Isagi in both fields |
| Project Cell · Katakuri challenge | Targets unmet | [Candidate 9 and matched Katakuri controls](reports/paired-9.md) in 45,760 matches |
| Expert evaluation | Prepared for later | [Private trial runner and aggregate analysis](reports/human-evaluation.md) |

The non-learning policies set a target for training. Preserve the seeds and results of
each comparison in this repository. Evaluate future contenders on fresh deals as well
as the fixed reference schedule. Keep training data separate from evaluation deals.
We have not evaluated against human opponents yet.

## How the advisor follows the Hard ranking

Keep `hardProfiles` in rank order in [the catalog](src/ai/catalog.ts).
Its first entry drives the hint, Move Suggestor, Move Analyzer, Round Review
and Live AI Assistant. The selected opponents and flame counts do not affect
the advisor. Replays use only the information available at decision time.

Katakuri and Isagi report every legal move’s score. Rebuild their analysis
modules with `sh research/summit/build.sh --analysis` and
`sh research/ascent/build.sh --analysis`, respectively. The tests compare
their choices with the frozen opponents. A new leader that only returns a
move still supplies its own recommendation. Other moves are labeled
**Alternative** until that model reports scores for them.

## Project Cell · Katakuri challenge

[Results](reports/paired-9.md) · [Training](training/PAIRED.md) · [Competition rules](reports/paired-protocol.md) · [Frozen trial](reports/paired-runs.json)

Use the [paired schedule](wizard_ai/paired.py) going forward. The current
targets are **70% Gauntlet and 38% Champions** for the same model. Include
Katakuri alongside Meruem, Komugi, Isagi and every original opponent.
The only information about a rival available during play comes from the
current match.

Candidate 9 trained on 5,918,312 legal alternatives across 32,768 practice
games. It also searched more possible deals on larger hands and in the
last three rounds. To measure the combined effect we replaced it with
Katakuri on the same deals, in the same seats, against the same opponents.

| Field | Games per model | Candidate 9 | Katakuri | Change, 95% interval |
|---|---:|---:|---:|---:|
| Gauntlet | 10,560 | 55.21% | 54.80% | +0.41 pp (−0.42 to +1.25) |
| Champions | 12,320 | 34.18% | 34.85% | −0.67 pp (−1.49 to +0.16) |

Both first-place differences are compatible with zero. Katakuri remains
the top Hard model and advisor. The direct games also split directions.
When both played at the same table, Candidate 9 took 47.59% of first-place
credit against Katakuri’s 46.85% in Gauntlet, and 30.18% against 31.02%
in Champions. All 320 independent replay matches reproduced all four scores.

The biggest remaining gap is Gauntlet. Even with League PPO or League DQN
as the third rival, Candidate 9 earned about 63–64% of first-place credit.
With Katakuri as the third rival it earned under 48%. For the next experiment,
isolate the learned bidding policy, card policy and extra search one at a
time using identical deals. A stronger test of the learning method would
also let rivals react to score changes in later rounds of practice.

## Project Cell · Expanded competition

[All contenders](reports/summit.md) · [Lineup comparisons](reports/summit-comparison.md) · [Protocol](reports/summit-protocol.md) · [Methods](training/SUMMIT.md)

Candidates 4–8 used the [earlier expanded schedule](wizard_ai/summit.py).
Keep it for reproducing those historical results. Meruem, Komugi and Isagi join
the original opponents in both fields. Each challenger faces each of the
three additions in 1,760 Gauntlet games and 2,520 Champions games. Champions
includes 56 games against all three together. Each trial uses 18,040 games.
To qualify, a single model must reach 70% and 40% respectively in a single
trial. Split ties equally. Each player starts a game with no prior history
of its opponents and with no access to hidden information.

### Results for candidates 4–8

No contender reached either target. Candidate 4 recorded the highest Gauntlet
share at 56.43%. Candidate 7 recorded the highest Champions share at 35.43%.
[Katakuri (candidate 8)](reports/summit-8.md) finished within half a percentage
point of each of those results, with 56.39% in Gauntlet and 35.02% in Champions.
Katakuri is the default Hard opponent. The browser loads the same
[search engine](research/summit/inference.wasm) and
[bid weights](research/weights/summit-forecast.json) used in that trial.
The intervals overlap and each challenger played different deals. We cannot
reliably rank these three based on the small differences in their totals.

The biggest obstacle was winning consistently in mixed Gauntlet games.
Candidate 4 earned 63.57% of first-place credit with League PPO or League DQN
in the third rival seat and 51.67% with Meruem, Komugi or Isagi in that seat.
Even the earlier lineups fell short of 70%. In Champions, candidate 7 reached
39.18% at tables with only the original finalists and 33.50% at tables that
included one or more additions. These groups are drawn from the same new
experiment. Earlier seasons used different opponents and different deals.

The [predictor test](reports/summit-distill.json) explains why the last
challenger uses the new bid network and retains the existing card network.
Better bid prediction alone did not produce a clear tournament lead.
[Candidate 9](reports/paired-9.md) followed up by training on differences
in final outcomes between legal actions in the same situation, using
practice games separate from tournament deals.

Regenerate the series overview and lineup comparisons after verifying
the archived scores with the [individual trial commands](training/SUMMIT.md).

```sh
python3.12 -m wizard_ai.summit_series
python3.12 -m wizard_ai.summit_comparison
python3.12 -m unittest tests.test_summit tests.test_summit_results
```

## Project Cell · Higher targets

[Trial comparison](reports/ascent.md) · [Model details](training/ASCENT.md) · [Protocol](reports/ascent-protocol.md)

The first challenger, [Komugi (candidate 2)](reports/ascent-2.md), reached 59.754% in
Gauntlet and 35.675% in Champions. It missed the Gauntlet target.
[Isagi (candidate 3)](reports/ascent-3.md) updated its estimates of each opponent's
behavior during the hand, compared trump suits by their best bids and
simulated more possible deals. It reached **61.915% Gauntlet** and
**36.678% Champions** in a single fresh test. Both halves of that test also
exceeded both targets. Development stopped there.

All 320 sampled games across those trials matched independent Python
replays. Both challengers start each match with unfamiliar opponents.
Both are playable in Hard mode alongside Katakuri.

## Project Cell · Both targets met

[Full results](reports/cell-1.md) · [Frozen test plan](reports/cell-protocol.md) ·
[Model](research/cell.ts) · [Training](training/CELL.md) ·
[Score archive](reports/cell-1-scores.zip)

The first candidate, **Meruem** (`cell-1`), qualified in both competitions in
[one run](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50643659705).
Development stopped at that candidate. Each match starts with all opponents
unknown. Cell uses general predictions learned from PPO self-play, then updates
its estimates from public bids, tricks and scores in that match. Each move is
evaluated on the same simulated deals as its alternatives.

| Competition | Full games | Target | First-place share | Approximate 95% interval |
|---|---:|---:|---:|---:|
| Gauntlet | 7,040 | 50% | **52.91%** | 51.88%–53.94% |
| Champions | 8,960 | 26% | **30.04%** | 29.23%–30.86% |

Each half also exceeded both targets. The qualification test used all eleven
scripted styles and all 56 triples from the Phase 16 Champions field. Tied
winners split first-place credit. The Python simulator reproduced all 160
sampled games. These are simulated results against the specified pools.
Meruem keeps its original research ID, `cell-1`.

## Phase 17 · Kakashi and Kakashi II

[Matched comparison and individual rivals](reports/phase17.md) ·
[Training](training/KAKASHI.md) · [Protocol](reports/phase17-protocol.md) ·
[Score archive](reports/phase17-scores.zip)

Kakashi pairs Hiruzen with Darwin. Kakashi II pairs Hiruzen with Darwin II.
Both keep Hiruzen’s trump choice. Each learned when to switch between its
parents’ proposed bids and plays from a separate set of 4,096 simulated matches.

The [tournament](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50640967393)
completed 48,640 fresh games. All 384 sampled games matched the separate Python
simulator. Each of the five contenders faced the same deals and seat rotations
in three fields. The two challengers also played 3,840 games together.

Kakashi led in the mixed (32.23%) and Champions (25.03%) fields. Darwin II led
the Gauntlet (48.59%). Weighting the three fields equally put Kakashi II first
at 35.03%, 0.11 percentage points above Darwin II. Kakashi finished third at
34.71%, 0.10 points above Darwin. All five planned comparisons had simultaneous
95% intervals spanning zero. This leaves the improvement over either parent
uncertain. Both models remain available for research. The Hard lineup is unchanged.

## Phase 16 · Ranking stability

[All standings](reports/phase16.md) · [Interactive comparison](reports/phase16.html) ·
[Protocol](reports/phase16-protocol.md) · [Score archive](reports/phase16-scores.zip)

Download the standalone HTML file and open it in a browser to compare any
two entrants, inspect rankings over time and review individual matchups.
All four competitions used the 7 → 1 → 7 format. The
[competition run](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50609034413)
completed all 3,400,000 games. All 880 sampled games matched separate replays
using the original Python simulator and Node 24.24.0 x64.

Darwin won Open (32.46%). The two 50,000-game halves agreed on 15 of the
16 Elite qualifiers. Both halves of Elite sent the same eight players to
Champions. Council of Wells won Elite by six first-place credits over Hiruzen.
Hiruzen won Champions with 25.79% and led every cumulative checkpoint.
Council of Wells finished second with 25.58% and led the second half.
The gap is too small to resolve at 95% confidence. In the Gauntlet,
Doctor Strange led by first-place share (48.27%) and Darwin finished ahead
of the designated opponent most often (84,657 of 100,000 games).

The Hard menu and hints are unchanged. Older results below retain their
original qualification and selection rules.

## Phases 10–15 · Amazo

[Amazo](training/AMAZO.md) combines Darwin II’s move values and Doomsday II’s
estimates of which adviser to trust given the other three players. The
[comparison](reports/amazo.md) covers all three checkpoints, both component
models and a control with prior hands removed. The existing Hard menu,
saved games, online rooms and hints are unchanged.

Naruto led against the four unfamiliar policies (30.38%). Amazo S2 placed
fourth (29.21%), ahead of the original Amazo (26.48%). The paired gap
was +2.73 percentage points with a 95% interval from −0.84 to +6.31.
The original Amazo won the familiar-style field (49.05%). Doomsday II
outscored the target most often in that field (233 of 264) but had the
lowest first-place share against the three Champions opponents (16.02%).

The base no-history control led against the Champions opponents (28.91%).
In [1,552 additional games](reports/memory-games.jsonl) we also removed prior
hands from S1 and S2. All three versions earned more first-place credit with
history on familiar styles and less on the other two panels. Each difference
was compatible with zero. The extra games are exploratory and excluded from
the primary rankings. An open question is when to rely on a short history.

| Name | Research ID | Approach |
|---|---|---|
| Council of Wells | `ensemble` | Adaptive Ensemble |
| Shikamaru | `roles-bp` | Bid and card-play specialists |
| Doctor Strange | `zero-2` | Policy and value search, generation 2 |
| Trafalgar Law | `roles-t` | Trump specialist with ensemble card play |
| Doomsday | `opponent-adaptive` | Opponent-adaptive strategy selection |
| Darwin | `move-selector` | Move selector |
| The Penguin | `roles-b` | Bid specialist with ensemble card play |
| Blackbeard | `roles-tb` | Trump and bid specialists with ensemble card play |
| Naruto | `ppo` | Self-play PPO |
| Hiruzen | `council-t` | Trump specialist with Council bidding and card play |
| Kabuto | `council-b` | Bid specialist with Council trump choice and card play |

Hiruzen (formerly Trump + Council) and Kabuto (formerly Bid + Council)
use the same [specialist selections](research/roles.ts) in league and
Gauntlet games. Each entered Phase 16 once with its original ID. The
17-player Phase 15 rematch command remains separate from Phase 16.

## Phase 9 · Specialized players

The [league](reports/phase9.md) puts every model at the same table as every other
model 64 times. Policy & Value Search · Generation 2 placed first (33.76%).
Three of the eight new combinations reached Hard mode. They placed second,
third and fifth, all with Adaptive Ensemble playing the cards. The best lineup
that used the new card-play specialist was ninth. Only 0.21 percentage points
separated eighth and ninth before rounding. Results describe these opponents
and can change on new deals.

See [training and reproduction](training/ROLES.md) for the three networks and
[the evaluation protocol](reports/phase9-protocol.md) for tie handling. Run
`python3.12 -m wizard_ai.phase9_report` to check the published results.

### Elite and Champions leagues

The [comparison](reports/phase9-leagues.md) uses the Open top 16 for Elite
and the Open top eight for Champions. Every possible group of four plays on
fresh deals. Each entrant gets 1,820 games per league. The Open standings
still determine the Hard menu. See the [schedule](reports/phase9-leagues-protocol.md)
and run `python3.12 -m wizard_ai.phase9_league_report` to verify all three standings.

Move Selector won Elite and took second in Champions. Adaptive Ensemble finished
second and first, respectively. Each winning margin was under one percentage
point. The Open winner, Generation 2, placed tenth and seventh. Bid + Play
Specialists rose from ninth in Open to fourth in Elite and missed Champions
because qualification was fixed before the Elite games.

### Champions with the Elite top eight

In the [rerun](reports/phase9-elite-champions.md), Bid + Play Specialists
finished third with 25.75% of first-place credit. It won 439 games outright
and came last outright 572 times in 1,820 games. Its mean score of 187.46 was
the lowest in the field. At shared tables it earned more first-place credit
than five of its seven rivals. Trump + Bid Specialists led Move Selector by
just one third of a win after splitting ties. These are close tournament
results on fresh deals. Run `python3.12 -m wizard_ai.phase9_champions` to check
the standings and matchup tables against the scores.

## Phase 8 · Move Selector

The [selector](research/selector.ts) chooses between Adaptive Ensemble and League
Hybrid Mathematical/DQN whenever they propose different moves. It earned 31.55%
of first-place credit to the hybrid’s 23.57% at the same table. Across fixed,
elite and mixed opponents, the selector averaged 46.18% versus Phase 7’s 44.71%.
The 95% interval for that difference ran from −1.00 to +3.94 percentage points.
Against the fixed trio it trailed the hybrid by 3.13 points. Both results missed
the [requirements for confirmation](reports/phase8-protocol.md).

The simpler combination of hybrid trump and bidding with ensemble card play
averaged 46.51%. The estimated 0.33-point lead over the selector remains uncertain.
The [results](reports/phase8.md) preserve both fixed combinations and the learned
player as research policies at the end of Phase 8. The selector qualified for Hard in Phase 9.

## Phase 7 · Opponent-Adaptive

Both new players are available under **Hard → Opponent model**. On the fixed
browser schedule, Opponent-Adaptive placed fifth and Adaptive Ensemble placed
eighth. Against fresh elite trios, Opponent-Adaptive beat League Hybrid DQN by
5.71 percentage points but trailed Adaptive Ensemble by 3.25 points. Its advantage
over Adaptive Ensemble in the fresh fixed field was uncertain. The [comparison
table](reports/phase7.md#fresh-comparisons) gives the intervals for each field.
The existing default opponent and hint provider are unchanged.

The [head-to-head tournament](reports/phase7.md#direct-games-against-the-full-roster)
gave each of the 40 prior models 240 games at the same table as Opponent-Adaptive.
The new player earned 33.82% of first-place credit over all 3,200 games. It had
higher credit than 32 rivals in the games they shared. Only 21 comparisons
had a positive lower bound in the individual 95% intervals. No human players were
tested. The [training guide](training/OPPONENT.md) includes reproducible commands
for all three experiments and the classifier’s limitations.

## Phases 4–6 · Research results and reproduction

The adaptive ensemble gained 8.83 percentage points of first-place credit in direct
play and 7.48 against elite opponents on fresh deals. It lost 7.37 points against
the fixed benchmark trio. The [promotion rule](reports/elite-protocol.md) keeps the
released hint provider unchanged. See the [complete standings](reports/elite-results.md).
The selection protocol was committed before the confirmation test.
The website ranks policies on a separate fixed field. The shared browser engine
now includes both Adaptive Ensemble and Opponent-Adaptive. The remaining
experimental checkpoints use the [research adapter](research/policy.mjs).
The [overview of the experiments](reports/field-guide.md) explains what changed
and why the results differ between fields.

To audit the checked-in standings, run `python3.12 -m wizard_ai.research`.
To regenerate the tournament from the committed policies use Node 24 and Python 3.12
in a fresh checkout. These commands write a new copy under `runs`. The script
selects the finalist from the regenerated development results. Each tournament
process verifies every replay. The scripts refuse to overwrite previous runs.

```sh
mkdir -p runs/reproduction
python3.12 -m wizard_ai.elite --workers 3 --out runs/reproduction/elite-season.json
players=$(python3.12 -c 'from wizard_ai.research import REQUIRED, CHAMPION; print(" ".join([CHAMPION, *sorted(REQUIRED - {CHAMPION})]))')
printf '%s\n' "$players" | xargs python3.12 -m wizard_ai.challenge --workers 3 --out runs/reproduction/screen
finalist=$(python3.12 -c 'from wizard_ai.research import load, rank, Path; print(rank(load(Path("runs/reproduction/screen")))[0])')
python3.12 -m wizard_ai.challenge league-hybrid-dqn "$finalist" --stage confirm --blocks 210 --workers 3 --out runs/reproduction/confirm
python3.12 -m wizard_ai.research --root runs/reproduction
```

Rebuilding the learned policies also requires [PyTorch and NumPy](training/requirements.txt).
Follow the individual training guides linked in the table. Floating-point differences
between machines may change learned exports and decisions in close positions.

## Learned players in Hard mode

The [DQN trainer](training/dqn.py) and [PPO trainer](training/train.py) start from
independent weights. Each learns by playing all four seats. They share a
[private observation encoder](src/ai/engine/features.ts) and a reward schedule.
The browser and the tournament use the same [DQN network](src/ai/engine/dqn-network.json)
and [PPO actor](src/ai/engine/ppo-actor.json). Training dependencies are optional.
See the [DQN instructions](training/DQN.md) and [PPO instructions](training/README.md).

The [original hybrids](reports/hybrids.md) use the self-play networks to guide
[mathematical search](src/ai/engine/search.ts). The [league runs](training/LEAGUE.md)
fine-tuned the networks against four search players. The [league report](reports/league.md)
compares those standalone players with their self-play predecessors, including
a [separate test against the training opponents](reports/league-transfer.json).

The [league hybrids](reports/league-hybrids.md) use the same search settings
with the two league networks. The [22-model benchmark](reports/phase7-panel.json)
reproduces the [previous 20 results](reports/league-hybrids-panel.json) and supplied the Phase 7 menu rankings. Both new hybrids played at every table in the
[direct games](reports/league-hybrids-direct.json), facing all 18 earlier models.
See also the [DQN](reports/dqn.md), [PPO](reports/phase-3.md) and
[mathematical](reports/phase-25.md) reports.

## Model catalog and solo menus

The [rankings](reports/phase9.md#all-models) determine the eight Hard choices,
their order and flame counts for solo play and friend rooms. Random remains
in the tournament. Easy always uses Classic Easy. Medium has eight choices
in their original order and supports both schedules. The browser retains all
previously released IDs for existing saves.

[Browser decisions](src/ai/engine/index.ts) and the [research adapter](research/policy.mjs)
use the same implementations. The [catalog](src/ai/catalog.ts) describes each
playable policy. The [league](wizard_ai/phase9.py) preserves the former benchmarks
and adds the research and specialist policies. New players need a fresh balanced
schedule and an updated friend-room model list before release.

The full test suite checks that every registered model is in the comparison,
finishes the 13-round schedule and survives save and resume. It also tests
[all eight Medium choices](src/ai/mediumModels.test.ts) through the 15-card final hand. The repository
workflow runs these checks before building and deploying to GitHub Pages.

The Python simulator and original benchmarks use only the standard library on
Python 3.8 or newer. Phase 2.5 uses Node 24 from a repository checkout.
Use Python 3.12 and Node 24 for the [recorded experiments](reports/phase-25.md#reproduction).

## Run it

From the project directory, run the tests and simulate a batch with random legal decisions.

```sh
npm ci
npm run check
python3 -m unittest discover -v
python3 -m wizard_ai --games 1000 --seed 0 --verify
```

For a small set of complete public game histories, write one JSON object per game.
The file must be new. Omit `--history` for large runs to keep memory and disk use bounded.

```sh
mkdir -p runs
python3 -m wizard_ai --games 3 --seed 42 --verify --history runs/example.jsonl
```

A batch starting at seed 42 uses seeds 42, 43, 44 and so on. To reproduce one
match, use its seed with `--games 1` on the same Python version and code revision.
The batch runner samples uniformly from distinct legal actions. Its random
choices use a separate generator from the shuffles. These samples exercise the
rules and carry no claim of playing strength.

## Rules implemented

- Four players, 13 hands of **7, 6, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6, 7** cards each.
  One complete game has 55 tricks, 220 card plays and 52 bids.
- The simulator picks the first dealer uniformly unless specified. The dealer
  rotates clockwise after each hand. Shuffle all 60 cards each hand and deal
  one at a time clockwise from the dealer's left. The one-card hand is private
  like every other hand.
- Flip the next card on every hand, including the final seven-card hand. A
  suited card sets trump. A Jester means no trump. A Wizard requires the
  dealer to choose one of the four suits after seeing their cards, before bidding.
- All four players secretly bid between zero and the hand size. Reveal all
  four together before the first lead. Any bid total is legal.
- The player left of the dealer leads. Play proceeds clockwise. Leading
  Jesters defer the lead suit. A Wizard before any suited card allows any
  play. Once a suit is established, players must follow if able, even after
  a later Wizard. Wizards and Jesters are always legal. A player void in
  the led suit may discard any card.
- First Wizard wins, otherwise highest trump, otherwise highest of the
  led suit. The first of four Jesters wins. The winner leads next.
- An exact bid earns 20 plus 10 per trick won. A miss loses 10 per trick
  above or below the bid. All seats tied for the highest total share first.
  The engine returns scores and winners without assigning a training reward.

## Policy interface

```python
from wizard_ai import Simulation

def choose(view):
    return view.legal_actions[0]  # Minimal deterministic test policy.

match = Simulation(seed=42)
result = match.run([choose] * 4)
print(result.scores, result.winners)
```

For a training loop, supply one action per pending seat. Each call advances
one trump decision, one simultaneous bid round or one card play.

```python
match = Simulation(seed=42, first_dealer=0)
while match.observations:
    match.step({v.seat: choose(v) for v in match.observations})
assert len(match.result.hands) == 13
```

| Phase | Who acts | Action |
| --- | --- | --- |
| `Phase.TRUMP` | Dealer only on a Wizard flip | A `Suit` member |
| `Phase.BID` | All four seats together | An integer from zero through the hand size |
| `Phase.PLAY` | Next player | A card ID from `legal_actions` |

The controller holds the simulation and routes each immutable `Observation`
only to its own policy. Keep policy memory separate by seat. A player sees
its sorted hand, legal choices, dealer, upcard, trump, scores, trick counts,
current table and public history. Bids remain `None` through the bid decision.
The simulator rejects invalid actions before changing state. After the last
play, `observations` is empty and `result` contains all completed hands.

Seats 0–3 run clockwise. Bids, points, tricks won and scores use seat order.
Trick cards use play order, starting with the recorded leader. Suited cards
use ID `13 * suit.value + rank - 2`. Clubs, diamonds, hearts and spades have
values 0, 1, 2 and 3. Ranks run from 2 through ace (14). The four Jesters
share ID 52 and the four Wizards share ID 53. Duplicate specials remain in
the hand but generate a single legal action per kind. Playing one removes
one copy.

## Verification

`--verify` independently re-deals each seeded game, checks possession and
following suit, resolves each trick, and recalculates scores and winners.
The first mismatch reports its seed and hand number. This verifier assumes
the default seeded dealer and shuffle. For scripted tests, pass
`Simulation(first_dealer=0, decks=...)` with 13 complete, ordered 60-card decks.

The fast tests exercise the full progression, special cards, ties, hidden
information, rejection of invalid actions and deterministic replay. For an
exhaustive check of trick winners against a separate calculation, run

```sh
WIZARD_ALL_RANKS=1 python3 -m unittest tests.test_rules
```

This enumerates 7,623,528 possible ordered four-card sequences across four
trump suits and no trump, for 38,117,640 winner comparisons. It treats copies
of the same special as interchangeable.

## Phase 2 tournaments

Run all five opponents or supply four names to test a particular table.

```sh
python3 -m wizard_ai.tournament --blocks 10
python3 -m wizard_ai.tournament --players basic intermediate advanced statistical --blocks 10
```

The runner replays and verifies every game. One block uses one seed for the
dealer and the 13 shuffles. It plays all four-player combinations, rotating
each lineup through all four seats. The initial circular order varies by seed.
With five opponents, a block has 20 games. Each player appears in 16 and sits
in each seat four times. All policies start fresh for each match.

### Opponents

| Policy | Decisions |
| --- | --- |
| Random | Samples uniformly among distinct legal actions, including trump and bid decisions. |
| Basic | Counts Wizards, aces and high trumps. Plays high until the bid is met, then low. |
| Intermediate | Weights each card and the opening lead. Takes a trick as cheaply as possible when acting last and sheds risky cards when safe. |
| Advanced | Adjusts for trump length and one-card odds. Tracks unseen higher cards, suits opponents have shown they lack and opponents still trying to win tricks. |
| Statistical | Simulates possible hidden hands to compare bids and late plays by expected hand points. Uses Advanced for early play, one-card bids and trump. |

All four nonrandom policies favor a long, high suit when choosing trump.
The Statistical player tests the Advanced bid and adjacent legal bids. With
two or three cards left, it compares every legal play. Each candidate faces
the same sampled hands and a continuation using Intermediate tactics. Hidden
hands exclude visible cards and respect known voids. Opponent bids during
secret bidding are estimates. After the reveal, simulations use actual bids.

The default target is 16 accepted samples per decision. A cap of 12 attempts
per target sample bounds the cost of rare void patterns. A 20-point bonus
to the Advanced choice across the whole sample reduces noise and gives a
fallback if no draw is accepted. The player does not fit an opponent model
or plan across hands. These choices apply only to the benchmark.

### Reading the results

- **Win share** divides first-place credit equally among tied winners.
  The report also gives outright and shared first counts. Average finish
  uses the midpoint of tied positions. All scores cover complete games.
- **Bid accuracy** is the exact-bid fraction. The seven entries in
  `accuracy_by_size` run from one to seven cards, combining both directions.
- **Pairs** count how often A finishes ahead of, tied with or behind B in
  games where both sit at the table. The separate `gap` measures A's overall
  win share minus B's across the full balanced schedule.
- **Intervals** use the mean plus or minus 1.96 standard errors across
  independent deal seeds, pairing by seed for gaps. They are approximate,
  clipped to the possible range and omitted for a single seed. Small samples
  and rare wins need particular caution.
- **Tables** break out the standings for each four-player combination.

### Plugging in another policy

Use a distinct name and a factory that takes a private random generator
and returns a policy for one seat. The runner only passes a single seat's
observation to each policy. Keep any learned memory local to that instance.

```python
from wizard_ai.opponents import benchmarks
from wizard_ai.tournament import play_block, summarize

roster = benchmarks(samples=16)
roster["example"] = lambda rng: lambda view: view.legal_actions[0]
report = summarize(play_block(seed, roster) for seed in range(2))
print(report["standings"][0])
```

The command-line runner supports the five built-ins. Use `--workers` for
parallel blocks, `--samples` to vary the Statistical player's budget and
`--out` to save a new JSON file. Keep the code, Python version, seed range,
roster and sample budget fixed for exact comparisons.
