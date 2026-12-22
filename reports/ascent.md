# Project Cell · Higher targets

[Test plan](ascent-protocol.md) · [Methods and reproduction](../training/ASCENT.md) · [Run records](ascent-runs.json)

A single frozen player must reach **60% Gauntlet** and **35% Champions** in the same trial. Each entry has its own 7,040 Gauntlet games and 8,960 Champions games. Meruem's original trial used 50% and 26%. The [next experiment](summit.md) added Meruem, Komugi and Isagi to both fields.

| Model | Gauntlet | 95% interval | Champions | 95% interval | Outcome |
|---|---:|---:|---:|---:|---|
| [Meruem](cell-1.md) | 52.912% | 51.88%–53.94% | 30.045% | 29.23%–30.86% | Met original targets |
| [Komugi (candidate 2)](ascent-2.md) | 59.754% | 58.72%–60.79% | 35.675% | 34.85%–36.50% | Missed Gauntlet |
| [Isagi (candidate 3)](ascent-3.md) | 61.915% | 60.92%–62.91% | 36.678% | 35.86%–37.50% | Met both higher targets |

**Stopped at candidate 3.** Both unrounded shares in that trial cleared their thresholds. The higher-target experiment used 32,000 games in total. Each candidate was judged separately.

Each match starts with three unfamiliar players. The policy gets its own hand and the public record of this game. It receives no information about opponent identity or competition. Each table rotates through all four seats. A tie splits first-place credit evenly. The intervals keep the four rotations of each deal together. They describe sampling uncertainty for each trial. Testing successive candidates can favor a lucky result. Performance against people remains unmeasured.

## Verification

Each score archive contains 20 batches of 800 complete games. The tournament checks every game against its deals. A separate Python engine replays two predetermined four-game tables per batch, one per field. The [tests](../tests/test_ascent.py) compare all sampled scores, recount all tie credits, check disjoint deals and confirm the published summaries.

| Frozen model | Run | Scores | Independently matched games |
|---|---|---|---:|
| [Komugi (candidate 2)](https://github.com/DenzelJohnson/wizard-card-game/tree/775efe1cd197e237c5b78637895800ef94ea9564) | [GitHub Actions](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50647093321) | [All 16,000](ascent-2-scores.zip) | [160 of 160](ascent-2-replay.json) |
| [Isagi (candidate 3)](https://github.com/DenzelJohnson/wizard-card-game/tree/6ee6ec83cb057cff5e366283f2bf37d857de21ab) | [GitHub Actions](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50647729553) | [All 16,000](ascent-3-scores.zip) | [160 of 160](ascent-3-replay.json) |
