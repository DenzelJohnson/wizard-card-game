# Project Cell · Expanded competition

[Schedule and rules](summit-protocol.md) · [Results by lineup](summit-comparison.md) · [How the players work](../training/SUMMIT.md) · [Frozen trials](summit-runs.json) · [Earlier field](ascent.md)

A single challenger must reach **70% Gauntlet and 40% Champions** in one full trial. Each attempt plays 8,800 Gauntlet games and 9,240 Champions games. Both fields include Meruem, Komugi and Isagi alongside every earlier rival. Challengers see their own cards and this match's public record. They receive no opponent identities, past matches, league labels, secret bids, stock or other hands.

**No tested model met both targets.**

| Candidate | Approach | Gauntlet | 95% interval | Champions | 95% interval |
|---|---|---:|---:|---:|---:|
| [4](summit-4.md) | Two-step search | 56.426% | 55.50%–57.35% | 34.594% | 33.76%–35.43% |
| [5](summit-5.md) | Learned bid values | 55.663% | 54.74%–56.58% | 34.816% | 34.00%–35.63% |
| [6](summit-6.md) | Opponent card preferences | 52.665% | 51.73%–53.60% | 32.706% | 31.89%–33.52% |
| [7](summit-7.md) | Three-decision search | 55.753% | 54.83%–56.68% | 35.428% | 34.59%–36.27% |
| [8](summit-8.md) | Three-decision search with learned bid probabilities | 56.391% | 55.48%–57.30% | 35.019% | 34.23%–35.81% |

Candidate 4 had the highest observed Gauntlet share, 13.57 percentage points below the 70% target.

Candidate 7 had the highest observed Champions share, 4.57 percentage points below the 40% target.

Every score was recounted across 90,200 games. A second match engine in Python independently replayed 800 games and confirmed all four final scores in each. The intervals group four seat rotations per deal. They describe sampling uncertainty for individual trials and do not adjust for selection across trials. Small gaps between leaders may come from the deals. Human performance remains untested.

## Tables with the new opponents

Each percentage is the challenger's first-place share in four-player games. Tied winners divide credit evenly. In Gauntlet the listed rival plays alongside two scripted styles. In Champions the listed rival is one of three, so rows overlap. The final row isolates the much smaller sample where all three additions play together.

| Field and opponent | Games per trial | Candidate 4 | Candidate 5 | Candidate 6 | Candidate 7 | Candidate 8 |
|---|---:|---:|---:|---:|---:|---:|
| Gauntlet · League PPO | 1,760 | 63.17% | 64.45% | 61.17% | 64.79% | 64.52% |
| Gauntlet · League DQN | 1,760 | 63.96% | 61.02% | 58.81% | 60.61% | 62.55% |
| Gauntlet · Meruem | 1,760 | 56.55% | 55.46% | 50.98% | 54.54% | 54.69% |
| Gauntlet · Komugi | 1,760 | 49.91% | 48.12% | 48.22% | 49.99% | 50.94% |
| Gauntlet · Isagi | 1,760 | 48.54% | 49.25% | 44.15% | 48.84% | 49.26% |
| Champions · Meruem | 2,520 | 32.48% | 33.37% | 31.04% | 33.06% | 34.05% |
| Champions · Komugi | 2,520 | 33.23% | 33.49% | 30.81% | 33.45% | 32.26% |
| Champions · Isagi | 2,520 | 30.99% | 31.64% | 29.66% | 32.55% | 31.96% |
| Champions · all three together | 56 | 28.57% | 38.99% | 27.68% | 28.57% | 24.70% |

## Verification

| Policy commit | Tournament | Scores | Matched replay sample |
|---|---|---|---|
| [Candidate 4](https://github.com/DenzelJohnson/wizard-card-game/tree/5ba7d6f7ed43c93c32c5487271a09f1f9d370436) | [GitHub Actions](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50650347592) | [All 18,040](summit-4-scores.zip) | [160 of 160](summit-4-replay.json) |
| [Candidate 5](https://github.com/DenzelJohnson/wizard-card-game/tree/41bbd5d1005705049db81ea3d5f1ae66e987326e) | [GitHub Actions](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50651883940) | [All 18,040](summit-5-scores.zip) | [160 of 160](summit-5-replay.json) |
| [Candidate 6](https://github.com/DenzelJohnson/wizard-card-game/tree/a834be8f25818cff870ddb011a02d77185c0a26c) | [GitHub Actions](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50653712952) | [All 18,040](summit-6-scores.zip) | [160 of 160](summit-6-replay.json) |
| [Candidate 7](https://github.com/DenzelJohnson/wizard-card-game/tree/874ead1748c3409e59790f51e0fcf85fa1d49342) | [GitHub Actions](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50655458334) | [All 18,040](summit-7-scores.zip) | [160 of 160](summit-7-replay.json) |
| [Candidate 8](https://github.com/DenzelJohnson/wizard-card-game/tree/3338bd4c35d2fcfc40a273dc7dcb7fe294168253) | [GitHub Actions](https://github.com/DenzelJohnson/wizard-card-game/actions/runs/50657106641) | [All 18,040](summit-8-scores.zip) | [160 of 160](summit-8-replay.json) |
