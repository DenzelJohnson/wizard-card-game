# Project Cell · Who takes first place?

[Full trial results](summit.md) · [Script](../wizard_ai/summit_comparison.py)

These are breakdowns of the same full trials. Only the full fields count toward the 70% and 40% targets. Each challenger played different deals.

## First-place share by lineup

The first group in each field contains only earlier opponents. The second includes at least one of Meruem, Komugi or Isagi. Both use fresh games from this experiment. The groups have different lineups and deals, so differences are descriptive. Tied winners divide first-place credit equally.

| Field | Meruem, Komugi or Isagi present | Games per model | Candidate 4 | Candidate 5 | Candidate 6 | Candidate 7 | Candidate 8 |
|---|---|---:|---:|---:|---:|---:|---:|
| Gauntlet | No | 3,520 | 63.57% | 62.74% | 59.99% | 62.70% | 63.53% |
| Gauntlet | Yes | 5,280 | 51.67% | 50.95% | 47.78% | 51.12% | 51.63% |
| Champions | No | 3,136 | 38.27% | 38.28% | 36.05% | 39.18% | 38.58% |
| Champions | Yes | 6,104 | 32.71% | 33.03% | 30.99% | 33.50% | 33.19% |

## Gauntlet score comparisons

Each row compares two players in the same 1,760 four-player games. A challenger can beat the listed rival and still finish behind a scripted player. The gap is the challenger's final score minus the rival's, averaged across games. The approximate 95% intervals use the 440 independent deal blocks in each row. These intervals have no adjustment for multiple comparisons.

| Challenger | Rival | Ahead | Level | Behind | Mean score gap | 95% interval |
|---|---|---:|---:|---:|---:|---:|
| Candidate 4 | League PPO | 1,154 | 59 | 547 | +37.3 | +33.7 to +40.9 |
| Candidate 5 | League PPO | 1,177 | 61 | 522 | +40.9 | +37.1 to +44.7 |
| Candidate 6 | League PPO | 1,124 | 60 | 576 | +33.2 | +29.1 to +37.2 |
| Candidate 7 | League PPO | 1,169 | 63 | 528 | +36.2 | +32.4 to +40.0 |
| Candidate 8 | League PPO | 1,177 | 55 | 528 | +39.4 | +35.2 to +43.6 |
| Candidate 4 | League DQN | 1,156 | 63 | 541 | +32.0 | +28.0 to +35.9 |
| Candidate 5 | League DQN | 1,110 | 60 | 590 | +29.8 | +25.9 to +33.7 |
| Candidate 6 | League DQN | 1,075 | 83 | 602 | +27.3 | +23.5 to +31.0 |
| Candidate 7 | League DQN | 1,098 | 74 | 588 | +28.8 | +24.9 to +32.6 |
| Candidate 8 | League DQN | 1,131 | 58 | 571 | +31.3 | +27.4 to +35.2 |
| Candidate 4 | Meruem | 1,018 | 68 | 674 | +25.2 | +21.1 to +29.3 |
| Candidate 5 | Meruem | 1,011 | 70 | 679 | +24.9 | +21.0 to +28.9 |
| Candidate 6 | Meruem | 937 | 57 | 766 | +16.0 | +11.8 to +20.2 |
| Candidate 7 | Meruem | 1,004 | 57 | 699 | +21.2 | +17.3 to +25.1 |
| Candidate 8 | Meruem | 1,008 | 63 | 689 | +24.4 | +20.5 to +28.3 |
| Candidate 4 | Komugi | 904 | 66 | 790 | +6.1 | +2.1 to +10.1 |
| Candidate 5 | Komugi | 878 | 66 | 816 | +6.7 | +2.7 to +10.6 |
| Candidate 6 | Komugi | 872 | 69 | 819 | +1.4 | -2.6 to +5.4 |
| Candidate 7 | Komugi | 899 | 65 | 796 | +5.4 | +1.6 to +9.1 |
| Candidate 8 | Komugi | 914 | 79 | 767 | +10.2 | +6.4 to +14.1 |
| Candidate 4 | Isagi | 884 | 56 | 820 | +5.5 | +1.7 to +9.3 |
| Candidate 5 | Isagi | 880 | 71 | 809 | +4.3 | +0.3 to +8.3 |
| Candidate 6 | Isagi | 824 | 57 | 879 | -3.0 | -6.9 to +1.0 |
| Candidate 7 | Isagi | 872 | 66 | 822 | +1.5 | -2.3 to +5.3 |
| Candidate 8 | Isagi | 885 | 75 | 800 | +6.2 | +2.5 to +10.0 |
