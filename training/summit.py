"""Fit a bid value and exact-contract network to self-play outcomes."""

import json
import sys
from pathlib import Path

import numpy as np
import torch
from torch import nn


def main(root):
    torch.manual_seed(7054)
    torch.set_num_threads(2)
    size = 8192 * 52
    data = [
        torch.from_numpy(np.fromfile(root / f"{k}.bin", dtype="<f4").reshape(size, 66))
        for k in range(4)
    ]
    train = torch.cat(data[:3])
    valid, test = data[3].chunk(2)
    net = nn.Sequential(nn.Linear(64, 32), nn.ReLU(), nn.Linear(32, 2, bias=False))
    opt = torch.optim.AdamW(net.parameters(), lr=0.007)

    def metrics(x):
        hit, score = net(x[:, :64]).unbind(1)
        rate = torch.nn.functional.binary_cross_entropy_with_logits(hit, x[:, 64])
        regression = ((score - x[:, 65]) ** 2).mean()
        return (
            rate + 0.095 * regression,
            float(regression.detach().sqrt() * 10),
            float(((torch.sigmoid(hit.detach()) - x[:, 64]) ** 2).mean()),
        )

    best = float("inf")
    for epoch in range(1, 25):
        if epoch in [15, 21]:
            for g in opt.param_groups:
                g["lr"] *= 0.3
        for ids in torch.randperm(len(train)).split(4096):
            loss, _, _ = metrics(train[ids])
            opt.zero_grad()
            loss.backward()
            opt.step()
        with torch.no_grad():
            cost, _, _ = metrics(valid)
            print(epoch, float(cost), flush=True)
            if float(cost) < best:
                best = float(cost)
                state = {k: v.clone() for k, v in net.state_dict().items()}
                chosen = epoch
    net.load_state_dict(state)
    with torch.no_grad():
        _, rmse, brier = metrics(test)
        baseline = float(((test[:, 64] - train[:, 64].mean()) ** 2).mean())
    stats = {
        "games": [24576, 4096, 4096],
        "examples": [len(train), len(valid), len(test)],
        "epoch": chosen,
        "validation_loss": best,
        "holdout_rmse_points": rmse,
        "holdout_brier": brier,
        "constant_brier": baseline,
    }
    assert brier < baseline
    print(stats)
    weights = torch.cat([state[k].flatten() for k in ("0.weight", "0.bias", "2.weight")])
    Path("research/weights/summit.json").write_text(
        json.dumps(weights.tolist(), separators=(",", ":")) + "\n"
    )
    Path("reports/summit-training.json").write_text(json.dumps(stats, indent=2) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
