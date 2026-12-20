# Phase 15 · Testing Amazo with Wizard players

**Awaiting volunteers.** The repository has no qualifying expert matches. The
Gauntlet, self-play leagues and automated tests all use simulated participants.
There is no human win rate to report.

## Proposed pilot

The primary question is how much first-place credit **one Amazo seat** earns
against **three self-reported experts** over the full 13-hand game. Test the
original model (`amazo`) and the two self-play generations (`amazo-1`, `amazo-2`)
separately. A solo volunteer facing three copies of one model answers a different
question. Keep that format and any mixed-experience tables separate.

1. Before play, record the code revision, checkpoint identifiers, number of tables,
   stopping rule and seating schedule. Use a fresh study directory for each build.
   Freeze all three models and keep these matches out of training.
2. Invite experienced players who know the [rules](../RESEARCH.md#rules-implemented).
   Explain the study, what will be kept, who can see it and when it will be deleted.
   Participation is optional. The program asks each volunteer to consent privately
   and self-assess expertise. Only a unanimous yes to the expertise question puts
   the table in the expert group. This cannot establish tournament skill or identity.
3. One possible pilot uses eight disjoint trios of three volunteers each. Each trio
   plays four games per version with the model once in each seat. That gives 24
   volunteers, 32 matches per version and 96 matches in all. These are proposed
   counts, **zero of which have been collected**. Randomize the order of the 12
   games within each trio before play, rotate the humans and allow breaks.
4. Use a neutral moderator. Keep conversation, hints and outside aids out of play.
   Use fresh deals so nobody can remember hidden cards from another game. Keep
   every consented completion. Count withdrawals, technical stops and protocol
   deviations separately without saving private information. Avoid stopping early
   because a model is winning.

## Run a private table

Use a local checkout with Python 3.12, Node 24 and the frozen research weights.
No server, account or public room is needed. Run the [local checks](../tests/test_human_eval.py)
before the session. These exercise mock decisions without collecting study data.

```sh
python3.12 -m unittest tests.test_human_eval
python3.12 -m wizard_ai.human_trial --model amazo --humans 1 2 3
```

The command above puts the model in seat 0. Change `--model` and `--humans`
according to the prearranged schedule. Seats run clockwise from 0 through 3.
For a separate solo session use, for example,
`python3.12 -m wizard_ai.human_trial --model amazo-2 --humans 0`.
Use `--out runs/human` to select the default study directory or choose another
private directory. The command line identifies the model, so this setup alone
does not blind players to the version.

**Protect each turn.** Use a trusted terminal that supports an alternate screen.
Disable screen sharing, session logging and recording. Check that a private
screen disappears after a turn and cannot be recovered from scrollback. Keep
everyone except the acting participant away from the display and keyboard.
The moderator handles the device between turns only. A shared terminal cannot
prevent observation, recording by the host or collusion.

- At each seat prompt, pass the device and press Enter in private. Type `YES` to
  participate. Press Enter for a new random code on the first visit. Keep and
  reuse that code throughout the study, including across model variants. Never
  enter a name, account ID or contact information.
- Each player sees their own cards, the public table and numbered legal actions.
  C, D, H and S mean clubs, diamonds, hearts and spades. In a trick, `2=QH`
  means seat 2 played the queen of hearts. Choose the bracketed number, then
  press Enter. Input is masked. Enter `S` for scores or `H1`, `H2` and so on
  to see public plays from a completed hand, which Amazo can also consult.
  Wait for the neutral seat prompt before handing the device over.
- The [simulator](../wizard_ai/simulator.py) commits all four bids together. A
  Wizard upcard lets the dealer choose trump before bidding. Each computer
  receives its own observation and independent policy randomness with a
  64-sample budget. The deal seed stays private.
- Ctrl+C stops a game. The [runner](../wizard_ai/human_trial.py) saves a score
  sheet only after all 13 hands finish and the [replay check](../wizard_ai/validation.py)
  verifies legal plays, trick winners and scoring. A new file is created per
  match. It excludes deals, seeds, card histories and names.

## Analyze volunteered scores

After collecting matches, run the [analyzer](../wizard_ai/human_eval.py) on all
files for one study together. It prints aggregate JSON without participant IDs.
Keep the source sheets local. Random codes link repeated participation, so treat
them as private even though the files contain no names.

```sh
python3.12 -m wizard_ai.human_eval runs/human/*.jsonl
```

For separate volunteered score sheets, use UTF-8 JSON Lines with exactly the
following fields per match. Keep every vector in the same clockwise seat order.

| Field | Required value |
| --- | --- |
| `source` | `consented-human` only for genuine, volunteered play |
| `match_id` | Fresh 16-digit lowercase hexadecimal code, retained on re-export |
| `model` | `amazo`, `amazo-1` or `amazo-2` |
| `humans` | Four entries. One or three distinct 16-digit lowercase hexadecimal volunteer codes, with JSON `null` for each model seat |
| `expertise` | `self-reported-experts` if all volunteers say yes, otherwise `other` |
| `hands` | 13 objects, each with `bids` and `tricks` arrays of four integers |
| `scores` | Four signed integer final totals |

The importer rejects repeated match IDs, extra fields, illegal bids, impossible
trick totals and inconsistent scores. Each hand awards 7, 6, 5, 4, 3, 2, 1, 2,
3, 4, 5, 6 or 7 tricks in that order. An exact bid earns 20 plus 10 per trick
won. A miss costs 10 per trick off. A submitted sheet alone cannot prove legal
card play, consent, model identity, expertise or who made the decisions.

## Read the results

- `matches` counts complete games. `unique_volunteers` counts distinct codes.
  `model_seat_counts` checks seat balance. Report all three along with the model,
  experience category and number of humans per match.
- A win earns one unit of credit split equally among tied first-place seats.
  Each group's `win_share` divides credit by **seat appearances**. Three model
  seats in one match give three appearances and only one game. `shared_first`
  counts appearances in ties. `share_gap` is the model share minus the human
  share. Multiply by 100 for percentage points. Equal credit is 25% per seat.
- Mean final score and exact-bid accuracy are secondary measures. The analysis
  is descriptive. Repeated games by the same trio, seats at one table and hands
  within a game are correlated. Eight trios would still be a small pilot.
  Any later uncertainty analysis should account for shared participants and
  compare versions within independent trios.
