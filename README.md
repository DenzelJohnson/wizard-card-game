# Wizard Card Game

Play solo against three computer opponents or open a private room for up to four people.
Every mode starts with the same **7 → 1 → 7** schedule used in our AI tournaments.
Under **Play vs AI**, **Easy & Medium rounds** lets you switch those two solo modes
to **1 → 15**. The browser remembers your preference for new matches. Resuming
or restarting a match keeps that match’s original schedule. Hard and online
rooms always use 7 → 1 → 7 for new games.

[Play Wizard](https://denzeljohnson.github.io/wizard-card-game/) ·
[View the public repository](https://github.com/DenzelJohnson/wizard-card-game)

## Live AI Assistant

On a phone or iPad, open **Menu → Live AI Assistant** to follow a physical
four-player game. Enter your name first, then the other players clockwise,
and choose the first dealer. The assistant uses the top-ranked Hard model and the 7 → 1 → 7 schedule.

1. Scan your whole hand, then the face-up card. Fan the cards or lay them flat
   in good light. Show at least one clear corner of each card with the rank
   and suit, blue W or joined JE. Fill the frame to keep small symbols legible.
   Tap each correct suggestion marked **?**, including Wizards and Jesters.
   Add missed cards manually before confirming.
2. With a Wizard up, record the dealer’s trump choice. The assistant recommends
   a suit if you deal and suggests a bid once trump is known. Record actual bids.
3. Scan the table during each trick. Tap only new cards in play order, then
   confirm. Confirm plays before your turn to get advice. Tap your actual card
   in your hand or include it in the next table scan. Undo incorrect plays.
4. Use **Give it your best shot** to estimate a decision with missing information.
   Guesses never enter the match record. Fill in missing bids to score the round.
   **Edit round & scores** lets you correct totals or start another round.
   Changing rounds clears the current deal and removes history from the target
   round onward.

Camera access requires HTTPS or localhost. Capture stops the camera. Frames
are processed in memory on the device. The browser saves one live match
locally, separately from solo saves. **New live game** clears that record.

### On-device card recognition

The first scan downloads the [StackyKit v13](https://github.com/tdemers218/StackyKit/releases/tag/model-v13)
detector, corner check and reader (about 6 MB together), plus ONNX Runtime Web.
All are served from this site. A worker runs inference locally on each capture,
then discards duplicate readings of the same suited card. The models cover
standard red and black cards. A separate local shape matcher reads blue W and
joined JE marks at either end of the card. It pairs opposite corners by their
orientation and spacing so several copies can appear in one hand. Plain W
and unsuited J marks use a font-based fallback. Motion blur, glare and unusual decks may lead
to misses or errors. If the reader is unavailable you can still enter cards manually.

The browser implementation adapts [StackyKit’s Android pipeline](https://github.com/tdemers218/StackyKit/blob/7cb923d6bcf694316fa062012646e3fd945bad66/android/core/src/main/kotlin/com/stacky/Engine.kt).
It uses a 576 px detector, full-resolution source crops and 8-bit weights.
To reproduce the model files, download the v13 ONNX zip from the release
and run `uv run --no-project --with onnx python tools/pack-card-models.py path/to/stacky-v13-onnx.zip`.
Model and runtime notices are in [public/cards-v13](public/cards-v13).

## Play against a model

| Solo mode | Opponents | Default |
| --- | --- | --- |
| **Easy** | Start immediately with the original Easy opponents. | Classic Easy |
| **Medium** | Choose from eight models, from Classic Medium through Simulates Possible Outcomes · 256 samples. | Classic Medium |
| **Hard** | Choose from twelve named opponents. | Katakuri |

Choose **Play vs AI** to continue a saved game or choose a difficulty.
In Medium and Hard, choose **Same model** to face three copies of one opponent,
or **Pick individually** to choose a model for Ember, Rowan and Mira separately.
You can repeat a model or choose three different ones. Use the info button next
to a seat to see its model profile. The score sheet shows your selections,
and continuing or restarting a match keeps them.

Solo and friend rooms share the same twelve Hard choices. Select a name to see how
that opponent plays, along with strengths and league finishes where available.
Existing saves keep their original opponents.

| Hard opponent | Rating |
| --- | --- |
| [Katakuri](reports/summit-8.md) | 🔥🔥🔥🔥🔥 |
| Isagi | 🔥🔥🔥🔥🔥 |
| Komugi | 🔥🔥🔥🔥🔥 |
| Meruem | 🔥🔥🔥🔥🔥 |
| Darwin II | 🔥🔥🔥🔥 |
| Hiruzen | 🔥🔥🔥🔥 |
| Amazo S2 | 🔥🔥🔥🔥 |
| Doctor Strange | 🔥🔥🔥 |
| Blackbeard | 🔥🔥🔥 |
| The Penguin | 🔥🔥 |
| Kabuto | 🔥🔥 |
| Council of Wells | 🔥 |

On your turn in solo Hard mode, tap the **?** in the bottom-right corner to
highlight a suggested trump suit, bid or card. Tap again to hide it. You
choose the move. Hints, Move Suggestor, Move Analyzer and Round Review all
use the first model in the [ranked Hard menu](src/ai/catalog.ts), regardless
of your opponents. Promoting a model to first place updates every tool and
the Live AI Assistant together. Only your hand and information public at the
time of the decision are available to the advisor.
Hints are unavailable in Easy, Medium and online rooms.

The models run in the browser without an account or training setup.
Medium selections show their benchmark rank and first-place share on the 7 → 1 → 7 schedule.

The [research tournament](reports/elite-results.md) compares 28 players across
four fields, including a Transformer, an adaptive ensemble and three generations
of self-play search. Research checkpoints are available in the repository.
The [Phase 7 evaluation](reports/phase7.md) compares Opponent-Adaptive with all 40 prior browser and research players.

[Candidate 9 vs Katakuri](reports/paired-9.md) · [Expanded Gauntlet and Champions](reports/summit.md) · [Meruem results](reports/cell-1.md) · [Higher-target trials](reports/ascent.md) · [Phase 16 rankings](reports/phase16.md) · [Amazo and the Gauntlet](reports/amazo.md) · [Open League](reports/phase9.md) · [AI progress and setup](RESEARCH.md) ·
[Original benchmark results](reports/phase-2.md)

## Requirements

- [Node.js 24](https://nodejs.org/) and npm
- A current desktop or mobile browser
- Chromium installed through Playwright to run the end-to-end tests
- Python 3.12 for the research checks and tournament reproduction

## Install and run locally

Install the locked dependency tree:

```sh
npm ci
```

For ordinary local development, choose a free loopback port and start Vite with strict port
binding. For example:

```sh
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open the exact URL Vite reports. If port `5173` is already occupied, select another free port;
do not stop or reuse an unrelated listener.

When Codex starts, restarts, serves, or previews this project, it must invoke `$run-local-host`
first. That workflow inspects the repository instructions, verifies a free loopback port, launches
Vite on that exact port with strict binding, and confirms that the launched process owns the
listener. Codex must not launch the server directly.

## Checks and builds

```sh
# Check the simulator, Python benchmarks and TypeScript policy bridge
python3 -m unittest discover

# Unit and component tests
npm test

# Watch unit and component tests
npm run test:watch

# Type-check and create the production build in dist/
npm run build

# Run unit/component tests, then the production build
npm run check

# Install Chromium once, then run desktop and mobile browser tests
npx playwright install chromium
npm run test:e2e
```

Playwright starts its own strict loopback Vite server when `PLAYWRIGHT_BASE_URL` is unset. To test
an already-running local server instead, provide its exact URL:

```sh
PLAYWRIGHT_BASE_URL=http://127.0.0.1:5173 npm run test:e2e
```

The production build uses `/wizard-card-game/` as its asset base so it works at the GitHub Pages
project URL. Development builds use `/`.

## How to play

### Match and trump

- The game always has four seats. Solo mode uses you, Ember, Rowan, and Mira; online rooms assign
  the same four table positions to the people who join and use computers for the remaining seats.
- The initial dealer is chosen by the seeded game randomizer. The dealer moves one seat clockwise
  after every round.
- The default 13 rounds deal **7, 6, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6, 7** cards per player.
  Every round has an upcard, including the last. The one-card round is private.
- The optional 15-round schedule starts at one card per player and adds one each round.
- A suited face-up card sets its suit as trump. A face-up Jester creates a no-trump round. When a
  Wizard is face-up, the dealer chooses one of the four suits.
- In the optional schedule, round 15 deals all 60 cards, so it has no face-up card and no trump.

### Bidding

- Hard and online bids stay secret until all four are committed. In Hard, each computer
  sees only its own hand and public information. All four bids appear together.
- In Easy and Medium, bidding begins left of the dealer and proceeds clockwise.
- Each player may bid any whole number from zero through the number of cards in that round.
- The optional rule that prevents the dealer from making the total bids equal the number of tricks
  is not used.

### Playing cards

- The player left of the dealer leads the first trick. The winner of each trick leads the next.
- Wizards and Jesters may always be played.
- Otherwise, a player must follow the led suit when holding a suited card of that suit. A player
  who cannot follow suit may play any card.
- A leading Jester does not establish a suit; the first later suited card does. If a Wizard is
  played before a suit is established, it fixes the winner and the remaining players are
  unrestricted.
- Easy opponents choose uniformly from legal bids, trump suits or cards. Classic Medium
  uses card strength and trick targets. Other Medium models track played cards or simulate
  possible deals. All opponents follow the same rules as human players.

### Winning tricks and scoring

The first Wizard wins the trick. With no Wizard, the highest trump wins; with no trump played, the
highest card of the led suit wins. If all four cards are Jesters, the first Jester wins.

An exact bid scores `20 + (10 × bid)` points. A missed bid scores `-10 × |tricks won - bid|`.
Scores accumulate across the match. Every player tied for the highest final score is declared
a winner.

## Online multiplayer

Choose **Play vs Friends**, enter a display name, and either create a room or join one with its
six-character code. Set each seat to Person or Computer, keeping at least two people.
The first Person seat belongs to the host. Each computer has its own Easy, Medium or Hard
setting, with the same Medium and Hard models as solo play. The host can start when all
people have joined. Each player sees the shared table with their
own seat at the bottom and only their own hand.

Before deploying this client, apply the [room computers migration](supabase/migrations/20261220062536_room_computers.sql),
the [Phase 9 allowlist](supabase/migrations/20261220070556_phase9_hard_models.sql),
the [Hard roster migration](supabase/migrations/20261220145342_hard_roster.sql),
the [Meruem migration](supabase/migrations/20261220153740_meruem_hard_model.sql),
the [Isagi and Komugi migration](supabase/migrations/20261220162050_isagi_komugi_hard_models.sql)
and the [Katakuri migration](supabase/migrations/20261222201259_katakuri_hard_model.sql)
to support the new choices. Older rooms keep their original settings.

Online rooms use anonymous Supabase identities, PostgreSQL row-level security, and private
Realtime channels. The host browser validates actions with the game engine and advances computer
turns, so the host must remain connected for the match. Returning with the same browser identity
and room code can reconnect an existing room member. The repository contains only the public
Supabase project URL and publishable browser key; no database password or secret/service key is
used by the client. Each browser identity may host one active room at a time, and rooms inactive
for 24 hours are removed when a new room is created.

During online bidding, every human player chooses a final bid at the same time. A chosen bid is
locked immediately, and no bid values are shown until every human has submitted; the host then
adds any computer bids and reveals the completed round together. During card play, cards that
cannot legally be played are disabled and visibly greyed out.

### Checking the live multiplayer service

If the site loads but players cannot create or join rooms, check the
[hosted Supabase project](https://supabase.com/dashboard/project/efibspovzdykavswvdwm).
If it is paused, resume the existing project and wait for restoration to finish.
Sign-in can start working before the room tables and functions are ready.
The normal GitHub Pages tests use a separate, disposable database.

With the project dependencies and Playwright Chromium installed, run this live check
from the repository root. It uses two anonymous browser sessions to create a private
room, join it, place sealed bids and play a card. It leaves the test match afterward.

```sh
PLAYWRIGHT_BASE_URL=https://denzeljohnson.github.io/wizard-card-game/ \
  npm run test:e2e -- --project=desktop-chromium --grep 'creates a private room'
```

While waiting in the lobby, each browser rechecks membership every four seconds
in case it missed a Realtime update. Guests also check whether the match has started.
These checks stop when play begins or the player leaves.

## Save, resume, and settings

An unfinished match is saved automatically in browser `localStorage` after accepted game-state
changes. Returning in the same browser exposes **Continue Game** when the saved match is valid.
Completed, abandoned, or invalid solo saves are cleared safely. Solo saves are local to the current
browser and device. Online state is kept separately in the private room and never overwrites a solo
save.

Sound is opt-in, synthesized in the browser, and stored separately from the match. The game remains
fully playable when browser storage or Web Audio is unavailable.

## Accessibility

The interface uses semantic landmarks, headings, buttons, dialogs, and a captioned score table.
All game actions are keyboard accessible, focus is visibly indicated and managed when dialogs or
result screens open, and disabled/illegal actions are conveyed programmatically as well as
visually. Text labels supplement color and card symbols. The layout supports desktop and narrow
mobile screens, and animation is minimized when the operating system requests reduced motion.

## Project structure

| Path | Purpose |
| --- | --- |
| `src/game/` | Pure deck, rules, scoring, state-machine, and validation logic |
| `src/ai/` | Model catalog, search, trained DQN and PPO weights and browser adapter |
| `training/` | Self-play workers, DQN and PPO training and checkpoint evaluation |
| `wizard_ai/` | Python simulator, replay checker, benchmarks and tournament runners |
| `tools/policy.mjs` | Bridge from Python to the same decision code that runs in the browser |
| `reports/` | Experiment designs, measured rankings and machine-readable results |
| `src/storage/` | Versioned, validated browser save handling |
| `src/app/` | Solo/online orchestration, persistence, and computer-turn scheduling |
| `src/multiplayer/` | Supabase client, private-room transport, seat mapping, and state redaction |
| `src/components/` | Accessible home, table, controls, dialogs, and result views |
| `src/audio/` | Optional synthesized sound cues and preference handling |
| `src/styles/` | Responsive fantasy-tavern presentation |
| `e2e/` | Seeded Playwright full-match, resume, accessibility, and viewport checks |
| `supabase/migrations/` | Online room schema, secured RPCs, RLS, and Realtime configuration |
| `.github/workflows/deploy.yml` | Tested GitHub Pages build and deployment |

## Deployment

Pushes to `main` and manual workflow dispatches run the GitHub Pages workflow. It installs the
locked dependencies with Node 24, runs the simulation and UI checks, builds the site, installs
Playwright Chromium and runs the browser suite. CI applies the checked-in migrations to a
disposable local Supabase stack for the online test. The dev server and Playwright test client
use its loopback URL and browser key. The production bundle always uses the original hosted
configuration. The workflow checks the artifact, uploads `dist/`, and deploys it to the
`github-pages` environment. The repository's Pages source must be configured as **GitHub Actions**.

Production site: <https://denzeljohnson.github.io/wizard-card-game/>

Repository: <https://github.com/DenzelJohnson/wizard-card-game>

## Fan-project notice

This is an independent, non-commercial fan project. Wizard and its associated names and game are
associated with their respective rights holders. This repository contains original code and
project-owned visual styling; it does not include copied commercial artwork.
