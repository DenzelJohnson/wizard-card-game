"""Collect fresh games against a frozen opponent pool then run a clipped policy update."""

import argparse
import hashlib
import json
import subprocess
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import torch

from wizard_ai.gauntlet import STYLES
from wizard_ai.phase9_report import credits

from .amazo import ROOT, WEIGHTS, export, normalize, restore

GAMES = 1024
REPORTS = ROOT / "reports"
DIR = ROOT / "runs" / "amazo"


def weakest(generation):
    panel, model = ("phase13", "amazo") if generation == 1 else ("phase14a", "amazo-1")
    scores = {s: [] for s in STYLES}
    for line in (REPORTS / f"{panel}-games.jsonl").read_text().splitlines():
        _, s, _, n, games = json.loads(line)
        if s in scores and n == model:
            scores[s].extend(credits(g)[0] for g in games)
    if any(len(v) != 40 for v in scores.values()):
        raise ValueError("incomplete development panel")
    return sorted(scores, key=lambda s: (sum(scores[s]), s))[:3]


def collect(generation):
    styles = weakest(generation)
    print("Focusing on", styles, flush=True)

    def shard(i):
        start = 18_000_000 + generation * 1_000_000 + 128 * i
        file = DIR / f"{start}.bin"
        with file.with_suffix(".log").open("x") as log:
            subprocess.run(
                [
                    "node",
                    "--experimental-strip-types",
                    "training/amazo-play.mjs",
                    str(file),
                    str(start),
                    "128",
                    str(generation),
                    *styles,
                ],
                cwd=ROOT,
                stdout=log,
                check=True,
            )
        print(start, flush=True)

    DIR.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(shard, range(8)))


def fit(generation):
    torch.set_num_threads(2)
    torch.manual_seed(901 + generation)
    styles = weakest(generation)
    parent = (
        json.loads((WEIGHTS / "amazo.json").read_text())["amazo"]
        if generation == 1
        else json.loads((WEIGHTS / "amazo-1.json").read_text())
    )
    parts, manifest = [], []
    for i in range(8):
        start = 18_000_000 + generation * 1_000_000 + 128 * i
        file = DIR / f"{start}.bin"
        info = json.loads(file.with_suffix(".log").read_text())
        rows = np.fromfile(file, np.float32).reshape(-1, 186)
        if (
            info["gen"] != generation
            or info["games"] != 128
            or info["start"] != start
            or info["styles"] != styles
            or info["rows"] != len(rows)
            or info["temperature"] != 0.12
            or not np.isfinite(rows).all()
            or not np.array_equal(np.unique(rows[:, 0]), np.arange(128))
        ):
            raise ValueError("invalid self-play shard")
        manifest.append({**info, "sha256": hashlib.sha256(file.read_bytes()).hexdigest()})
        rows[:, 0] += 128 * i
        parts.append(rows)
    data = np.concatenate(parts)
    starts = np.r_[0, np.flatnonzero(np.any(np.diff(data[:, :2], axis=0), axis=1)) + 1]
    counts = np.diff(np.r_[starts, len(data)])
    if (
        np.any(np.add.reduceat(data[:, 2], starts) != 1)
        or counts.min() < 2
        or counts.max() > 7
        or len(starts) != sum(m["decisions"] for m in manifest)
    ):
        raise ValueError("invalid action sets")
    net = restore(parent)
    x = normalize(data[:, 6:], parent)
    mask = torch.arange(7)[None, :] < torch.tensor(counts)[:, None]
    indices = torch.tensor(starts)[:, None] + torch.arange(7)[None, :]
    indices[~mask] = 0
    chosen = (torch.tensor(data[:, 2])[indices] * mask).argmax(1)
    old = (torch.tensor(data[:, 3])[indices]).masked_fill(~mask, -1e9)
    with torch.no_grad():
        parity = (net(x).flatten() / 0.12 - torch.tensor(data[:, 3])).abs().max().item()
        if parity > 0.001:
            raise ValueError(f"actor mismatch: {parity}")
    adv = torch.tensor(0.45 * data[starts, 4] + 0.55 * data[starts, 5])
    adv = (adv - adv.mean()) / adv.std().clamp_min(1e-6)
    before = old.log_softmax(1)
    opt = torch.optim.Adam(net.parameters(), lr=0.00015)
    trace = []
    # A conservative two-epoch PPO update on fresh actions from this parent only.
    for epoch in range(2):
        for ids in torch.randperm(len(starts)).split(512):
            rows = indices[ids]
            logits = net(x[rows]).squeeze(-1) / 0.12
            now = logits.masked_fill(~mask[ids], -1e9).log_softmax(1)
            ratio = (now - before[ids]).gather(1, chosen[ids, None]).flatten().exp()
            obj = torch.minimum(ratio * adv[ids], ratio.clamp(0.85, 1.15) * adv[ids])
            kl = (before[ids].exp() * (before[ids] - now)).sum(1)
            loss = -obj.mean() + 0.15 * kl.mean()
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(), 0.5, error_if_nonfinite=True)
            opt.step()
        with torch.no_grad():
            end = (net(x).flatten()[indices] / 0.12).masked_fill(~mask, -1e9)
            trace.append(
                {
                    "epoch": epoch + 1,
                    "kl": float((before.exp() * (before - end.log_softmax(1))).sum(1).mean()),
                    "greedy_changes": int((old.argmax(1) != end.argmax(1)).sum()),
                }
            )
    if not trace[-1]["greedy_changes"]:
        raise ValueError("unchanged policy")
    spec = {**parent, "generation": generation, "nets": [export(net)]}
    path = WEIGHTS / f"amazo-{generation}.json"
    path.write_text(json.dumps(spec, separators=(",", ":"), allow_nan=False) + "\n")
    result = {
        "shards": manifest,
        "actor_max_logit_error": parity,
        "training_games": GAMES,
        "decision_count": len(starts),
        "changes": trace,
        "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
    }
    (REPORTS / f"phase14-{generation}.json").write_text(
        json.dumps(result, indent=2, allow_nan=False) + "\n"
    )
    print(generation, styles, len(starts), trace)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("generation", choices=(1, 2), type=int)
    parser.add_argument("--fit-only", action="store_true")
    args = parser.parse_args()
    if not args.fit_only:
        collect(args.generation)
    fit(args.generation)
