"""Imitate the future card decisions of Meruem with a compact rollout network."""

import json
import sys
from pathlib import Path

import numpy as np
import torch
from torch import nn


def main(root):
    torch.set_num_threads(1)
    torch.manual_seed(476)
    data = []
    for i in range(4):
        x = np.fromfile(root / f"{i}.bin", dtype="<f4").reshape(-1, 178)
        if not np.all(
            (x[:, 176] >= 2) & (x[:, 176] <= 7) & (x[:, 177] >= 0) & (x[:, 177] < x[:, 176])
        ):
            raise ValueError("Invalid examples")
        data.append(torch.tensor(x))
    train = torch.cat(data[:3])
    valid, test = data[-1].chunk(2)
    net = nn.Sequential(nn.Linear(64, 32), nn.ReLU(), nn.Linear(32, 1, bias=False))
    optim = torch.optim.AdamW(net.parameters(), lr=0.006)

    def metrics(rows):
        inp = torch.cat(
            [rows[:, None, :48].expand(-1, 8, -1), rows[:, 48:176].reshape(-1, 8, 16)], 2
        )
        logits = net(inp).squeeze(-1).masked_fill(torch.arange(8) >= rows[:, 176:177], -1e8)
        target = rows[:, 177].long()
        return nn.functional.cross_entropy(logits, target), (
            logits.argmax(1) == target
        ).float().mean()

    best = 100
    for ep in range(1, 26):
        for batch in torch.randperm(len(train)).split(768):
            loss, _ = metrics(train[batch])
            optim.zero_grad()
            loss.backward()
            optim.step()
        with torch.no_grad():
            cost, acc = metrics(valid)
            if cost.item() < best:
                state = {k: v.clone() for k, v in net.state_dict().items()}
                best = cost.item()
                epoch = ep
    net.load_state_dict(state)
    with torch.no_grad():
        loss, acc = metrics(test)
    stats = {
        "matches": 6144,
        "start": 41000000,
        "examples": [len(train), len(valid), len(test)],
        "epoch": epoch,
        "validation_loss": best,
        "holdout_loss": loss.item(),
        "agreement": acc.item(),
    }
    print(stats, flush=True)
    weights = torch.cat([state[k].flatten() for k in ("0.weight", "0.bias", "2.weight")])
    Path("research/weights/ascent.json").write_text(
        json.dumps(weights.tolist(), separators=(",", ":")) + "\n"
    )
    Path("reports/ascent-training.json").write_text(json.dumps(stats, indent=2) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
