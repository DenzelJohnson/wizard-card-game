"""Run matched development panels and an independent final challenge."""

import argparse
from pathlib import Path

from .gauntlet import NAMES, REFERENCE, STYLES, run, schedule

TRAINED = {
    "darwin-2": "Darwin II",
    "doomsday-2": "Doomsday II",
    "amazo": "Amazo",
    "amazo-blind": "Amazo without past hands",
    "amazo-1": "Amazo S1",
    "amazo-2": "Amazo S2",
}
FINAL = {**NAMES, **TRAINED}
HIDDEN = ("closer", "mimic", "reversal", "pressure")
CHAMPIONS = ("roles-tb", "move-selector", "ensemble")
CONTROLS = ["amazo-1-blind", "amazo-2-blind"]
PANELS = {
    "phase10": list(NAMES),
    "phase13": list(TRAINED)[:4],
    "phase14a": ["amazo-1"],
    "phase14b": ["amazo-2"],
    "phase15": list(FINAL),
}


def blind_schedule():
    for i, target in enumerate(HIDDEN):
        for k in range(24):
            rival = HIDDEN[(i + 1 + k % 3) % 4]
            yield (23_000_000 + 24 * i + k, target, (target, rival, REFERENCE[k % 2]))
    for i, style in enumerate(STYLES):
        for k in range(6):
            second = STYLES[(i + 1 + k) % 11]
            yield (
                23_001_000 + 6 * i + k,
                style,
                (style + (":0.7" if k % 2 else ":0.9"), second + ":0.45", REFERENCE[k % 2]),
            )
    for k in range(32):
        yield (23_002_000 + k, "champions", CHAMPIONS)


def plan(panel):
    return list(blind_schedule() if panel == "phase15" else schedule())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("panel", choices=[*PANELS, "memory"])
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()
    if args.out.exists():
        parser.error("choose a fresh output file")
    if args.panel == "memory":
        run(blind_schedule(), CONTROLS, args.workers, args.out)
    else:
        run(plan(args.panel), PANELS[args.panel], args.workers, args.out)


if __name__ == "__main__":
    main()
