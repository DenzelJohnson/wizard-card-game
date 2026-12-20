# Project Cell · Expanded competition

[Schedule and rules](summit-protocol.md) · [Results by lineup](summit-comparison.md) · [How the players work](../training/SUMMIT.md) · [Frozen trials](summit-runs.json) · [Earlier field](ascent.md)

The same challenger must reach **70% Gauntlet and 40% Champions** in one full trial. Each attempt plays 8,800 Gauntlet games and 9,240 Champions games. Both fields include Meruem, Komugi and Isagi as well as every previous rival. No league labels, opponent identities or memories of other games reach the player. The player can learn from its own match as cards and bids become public.

| Frozen model | Gauntlet | 95% interval | Champions | 95% interval | Outcome |
|---|---:|---:|---:|---:|---|
| [Candidate 4](summit-4.md) | 56.426% | 55.50%–57.35% | 34.594% | 33.76%–35.43% | Missed Gauntlet and Champions |
| [Candidate 5](summit-5.md) | 55.663% | 54.74%–56.58% | 34.816% | 34.00%–35.63% | Missed Gauntlet and Champions |
| [Candidate 6](summit-6.md) | 52.665% | 51.73%–53.60% | 32.706% | 31.89%–33.52% | Missed Gauntlet and Champions |
| [Candidate 7](summit-7.md) | 55.753% | 54.83%–56.68% | 35.428% | 34.59%–36.27% | Missed Gauntlet and Champions |

Every score was recounted across 72,160 games. A second match engine in Python independently replayed 640 games and confirmed the four final scores in each. Intervals group the four seat rotations for a given deal. They describe sampling uncertainty per trial and do not adjust for selection across trials. These results measure simulated competition. Human performance remains untested.

## Tables with the new opponents

These figures are the challenger’s share of first place in four-player games. In Gauntlet the listed opponent is the third rival alongside two scripted styles. In Champions the listed opponent is one of three rivals, so the rows overlap. The last row isolates tables with all three promoted players. That slice has a much smaller sample.

| Field and opponent | Games per trial | Candidate 4 | Candidate 5 | Candidate 6 | Candidate 7 |
|---|---:|---:|---:|---:|---:|
| Gauntlet · League PPO | 1,760 | 63.17% | 64.45% | 61.17% | 64.79% |
| Gauntlet · League DQN | 1,760 | 63.96% | 61.02% | 58.81% | 60.61% |
| Gauntlet · Meruem | 1,760 | 56.55% | 55.46% | 50.98% | 54.54% |
| Gauntlet · Komugi | 1,760 | 49.91% | 48.12% | 48.22% | 49.99% |
| Gauntlet · Isagi | 1,760 | 48.54% | 49.25% | 44.15% | 48.84% |
| Champions · Meruem | 2,520 | 32.48% | 33.37% | 31.04% | 33.06% |
| Champions · Komugi | 2,520 | 33.23% | 33.49% | 30.81% | 33.45% |
| Champions · Isagi | 2,520 | 30.99% | 31.64% | 29.66% | 32.55% |
| Champions · all three together | 56 | 28.57% | 38.99% | 27.68% | 28.57% |

## Verification

| Policy commit | Tournament | Scores | Matched replay sample |
|---|---|---|---|
| [Candidate 4](https://github.com/DenzelJohnson/wizard-card-game/tree/5ba7d6f7ed43c93c32c5487271a09f1f9d370436) | [GitHub Actions](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50650347592) | [All 18,040](summit-4-scores.zip) | [160 of 160](summit-4-replay.json) |
| [Candidate 5](https://github.com/DenzelJohnson/wizard-card-game/tree/41bbd5d1005705049db81ea3d5f1ae66e987326e) | [GitHub Actions](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50651883940) | [All 18,040](summit-5-scores.zip) | [160 of 160](summit-5-replay.json) |
| [Candidate 6](https://github.com/DenzelJohnson/wizard-card-game/tree/a834be8f25818cff870ddb011a02d77185c0a26c) | [GitHub Actions](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50653712952) | [All 18,040](summit-6-scores.zip) | [160 of 160](summit-6-replay.json) |
| [Candidate 7](https://github.com/DenzelJohnson/wizard-card-game/tree/874ead1748c3409e59790f51e0fcf85fa1d49342) | [GitHub Actions](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50655458334) | [All 18,040](summit-7-scores.zip) | [160 of 160](summit-7-replay.json) |
