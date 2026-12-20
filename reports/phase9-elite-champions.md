# Champions League · Elite qualifiers

**Trump + Bid Specialists** finished first with 26.63% of first-place credit. **Bid + Play Specialists** finished **#3** with 25.75%, after placing #4 in Elite with 26.07%. It won 439 games outright and tied for first in 61.

## Standings

Both Champions tournaments used the same format. This run invited the Elite top eight. The original invited the Open top eight. A dash indicates a player who missed the original field.

| Rank | Model | First-place share | 95% interval | Mean score | Elite rank | Original Champions rank |
|---:|---|---:|---:|---:|---:|---:|
| 1 | Trump + Bid Specialists | 26.63% | 25.05%–28.21% | 195.18 | 3 | 4 |
| 2 | Move Selector | 26.61% | 24.88%–28.34% | 219.10 | 1 | 2 |
| 3 | Bid + Play Specialists | 25.75% | 24.14%–27.36% | 187.46 | 4 | — |
| 4 | Purely Self Trained · PPO | 25.50% | 23.91%–27.10% | 219.85 | 7 | 3 |
| 5 | Adaptive Ensemble | 24.82% | 23.29%–26.35% | 218.80 | 2 | 1 |
| 6 | Bid Specialist · Ensemble Play | 24.58% | 23.05%–26.11% | 191.09 | 5 | 5 |
| 7 | Trump Specialist · Ensemble Play | 23.91% | 22.23%–25.59% | 214.27 | 6 | 8 |
| 8 | Policy & Value Search · Generation 0 | 22.20% | 20.64%–23.76% | 212.82 | 8 | — |

## Bid + Play Specialists against each rival

Each row covers 780 four-player games. The two shares measure first-place credit. The last three columns compare Bid + Play’s score directly with the rival’s, even if another player won. Each game appears in three rows.

| Rival | Bid + Play share | Rival share | Gap in percentage points | 95% interval for gap | Higher | Equal | Lower |
|---|---:|---:|---:|---:|---:|---:|---:|
| Trump + Bid Specialists | 25.06% | 27.67% | -2.61 | -6.61 to +1.39 | 351 | 22 | 407 |
| Move Selector | 24.87% | 27.03% | -2.16 | -6.44 to +2.12 | 334 | 22 | 424 |
| Purely Self Trained · PPO | 26.00% | 25.62% | +0.38 | -3.50 to +4.27 | 350 | 33 | 397 |
| Adaptive Ensemble | 25.11% | 24.34% | +0.77 | -2.77 to +4.30 | 345 | 19 | 416 |
| Bid Specialist · Ensemble Play | 25.77% | 24.47% | +1.30 | -2.73 to +5.33 | 381 | 17 | 382 |
| Trump Specialist · Ensemble Play | 27.26% | 22.35% | +4.91 | +0.64 to +9.19 | 361 | 28 | 391 |
| Policy & Value Search · Generation 0 | 26.18% | 21.77% | +4.40 | +0.47 to +8.33 | 343 | 30 | 407 |

## Format and verification

All 70 lineups played 13 sets of fresh deals with four seat rotations apiece. The 3,640 full games each used 13 hands (7 → 1 → 7). Each player entered 1,820 games. Tied winners split credit equally. Total points break exact ties in credit, then model ID. The approximate 95% intervals group rotations by deal set, with 455 sets per player and 195 per pair. Intervals are unadjusted for multiple comparisons. Both deals and opponents changed since the first Champions tournament.

[Schedule](phase9-elite-champions-protocol.md) · [Previous leagues](phase9-leagues.md) · [Scores](phase9-elite-champions.jsonl) · [Results](phase9-elite-champions.json)

```sh
python3.12 -m wizard_ai.phase9_champions
out=$(mktemp -d)
python3.12 -m wizard_ai.phase9_leagues elite-champions --out "$out/replay.jsonl"
cmp "$out/replay.jsonl" reports/phase9-elite-champions.jsonl
```
