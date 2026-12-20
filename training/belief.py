"""Train shared seat/suit potentials for legal hidden holdings."""

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn


def predict(net, rows, width):
    x, active, suits, copies, slots, labels = rows.split([12 * width, 3, 12, 54, 3, 162], -1)
    scores = net(x.reshape(-1, 3, 4, width))
    # All suits use the same network. Jesters and Wizards have no suit.
    raw = torch.cat([scores[..., :13].flatten(2), scores[..., 13:].mean(2)], 2)
    raw = raw.clamp(-6, 6) * active.unsqueeze(2)
    allowed = suits.reshape(-1, 3, 4).repeat_interleave(13, 2)
    allowed = nn.functional.pad(allowed, (0, 2), value=1)
    stock = copies.sum(1, keepdim=True) - slots.sum(1, keepdim=True)

    # Fit one offset per owner so their predicted total matches the number
    # of slots. These are nuisance intercepts of the constrained softmax.
    # At its optimum the loss derivative w.r.t. each offset vanishes, so
    # compute the approximate minimizer outside the differentiation tape.
    with torch.no_grad():
        allowed *= (slots > 0).unsqueeze(2)
        base = raw.exp() * allowed
        mass = slots / stock
        for _ in range(8):
            weights = base * mass.unsqueeze(2)
            prob = weights / (1 + weights.sum(1, keepdim=True))
            total = (prob * copies.unsqueeze(1)).sum(2)
            mass *= slots / total.clamp_min(1e-8)
    logits = (raw + mass.clamp_min(1e-8).log().unsqueeze(2)).masked_fill(allowed == 0, -1e5)
    log_p = nn.functional.pad(logits, (0, 0, 0, 1)).log_softmax(1)
    # Ground truth enters only here. Multiple copies of a special contribute
    # a count per owner, never an identifier for a particular physical copy.
    target = labels.reshape(-1, 3, 54)
    stock_labels = copies - target.sum(1)
    target = torch.cat([target, stock_labels.unsqueeze(1)], 1)
    return -(target * log_p).sum() / copies.sum()


def train(data, output, epochs, seed):
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    with data.open("rb") as f:
        spec = json.loads(f.readline())
        array = np.memmap(f, dtype=np.float32, mode="c", offset=f.tell())
    rows = torch.from_numpy(array.reshape(-1, spec["stride"]))
    print(f'{len(rows)} views, seed {seed}, {spec["panel"]}', flush=True)
    net = nn.Sequential(nn.Linear(spec["width"], 32), nn.ReLU(), nn.Linear(32, 15))
    optimizer = torch.optim.Adam(net.parameters(), lr=0.008)
    for epoch in range(epochs):
        optimizer.param_groups[0]["lr"] = 0.008 * (1 - 0.9 * epoch / max(1, epochs - 1))
        total = 0
        for indices in torch.randperm(len(rows)).split(512):
            batch = rows.index_select(0, indices)
            optimizer.zero_grad(set_to_none=True)
            loss = predict(net, batch, spec["width"])
            loss.backward()
            optimizer.step()
            total += loss.item() * len(batch)
        print(f"epoch {epoch + 1} loss {total / len(rows):.7f}", flush=True)
    weights = {k: v.detach().tolist() for k, v in net.named_parameters()}
    output.write_text(json.dumps(weights, separators=(",", ":"), allow_nan=False) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("data", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--epochs", type=int, default=10)
    parser.add_argument("--seed", type=int, default=4250000)
    args = parser.parse_args()
    train(args.data, args.output, args.epochs, args.seed)
