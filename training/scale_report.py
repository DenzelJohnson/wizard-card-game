"""Verify exported actors and summarize exploration statistics at milestones."""

import argparse
import hashlib
import json
from pathlib import Path


def summary(directory):
    configuration = json.loads((directory / "config.json").read_text())
    checkpoints = []
    for line in (directory / "progress.jsonl").read_text().splitlines():
        row = json.loads(line)
        if "sha256" not in row:
            continue
        filename = f"{configuration['learner']}-{row['matches']}.json"
        if hashlib.sha256((directory / filename).read_bytes()).hexdigest() != row["sha256"]:
            raise ValueError(f"invalid weights in {directory / filename}")
        checkpoints.append({"file": filename, **row})
    return {"config": configuration, "checkpoints": checkpoints}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("runs", type=Path, nargs="+")
    args = parser.parse_args()
    print(
        json.dumps(
            {
                "metric_scope": "Cumulative training, including exploration and earlier policies",
                "runs": [summary(path) for path in args.runs],
            },
            indent=2,
        )
    )
