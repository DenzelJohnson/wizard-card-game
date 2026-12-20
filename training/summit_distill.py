"""Measure how well a small network can predict the searcher's own future decisions."""

import json
import sys
from pathlib import Path

import numpy as np
import torch
from torch import nn


def load_data(root):
    shards = []
    for i in range(4):
        a = np.fromfile(root / f"{i}.bin", dtype="<f4").reshape(-1, 180)
        if (
            not np.array_equal(np.unique(a[:, 179]), np.arange(1024 * i, 1024 * i + 1024))
            or not np.all(
                (a[:, 176] >= 2) & (a[:, 176] <= 8) & (a[:, 177] >= 0) & (a[:, 177] < a[:, 176])
            )
            or not np.all(np.bincount(a[a[:, 178] == 1, 179].astype(int) - 1024 * i) == 13)
        ):
            raise ValueError("Bad practice data")
        shards.append(a)
    return torch.from_numpy(np.concatenate(shards))


def model(initial=None):
    net = nn.Sequential(nn.Linear(64, 32), nn.ReLU(), nn.Linear(32, 1, bias=False))
    if initial is not None:
        nn.utils.vector_to_parameters(torch.tensor(initial, dtype=torch.float32), net.parameters())
    return net


def evaluate(net, x):
    args = torch.cat([x[:, None, :48].expand(-1, 8, -1), x[:, 48:176].reshape(-1, 8, 16)], dim=2)
    logits = net(args).squeeze(-1).masked_fill(torch.arange(8) >= x[:, 176:177], -1e8)
    labels = x[:, 177].long()
    ok = logits.argmax(1) == labels
    return nn.functional.cross_entropy(logits, labels), ok


def fit(x, initial):
    train = x[x[:, 179] < 3072]
    valid = x[(x[:, 179] >= 3072) & (x[:, 179] < 3584)]
    test = x[x[:, 179] >= 3584]
    # Fine-tune the same architecture so both networks can run at rollout speed.
    net = model(initial)
    opt = torch.optim.AdamW(net.parameters(), lr=0.003)
    best = float("inf")
    for epoch in range(1, 31):
        for batch in torch.randperm(len(train)).split(768):
            opt.zero_grad()
            loss, _ = evaluate(net, train[batch])
            loss.backward()
            opt.step()
        with torch.no_grad():
            nll, _ = evaluate(net, valid)
            if nll.item() < best:
                best = nll.item()
                params = nn.utils.parameters_to_vector(net.parameters()).tolist()
                selected = epoch
    with torch.no_grad():
        prior = model(initial)
        learned = model(params)
        loss, after = evaluate(learned, test)
        _, before = evaluate(prior, test)
        changes = after.float() - before.float()

        def score(mask):
            return {
                "decisions": int(mask.sum()),
                "initial_correct": int(before[mask].sum()),
                "fitted_correct": int(after[mask].sum()),
                "initial": before[mask].float().mean().item(),
                "fitted": after[mask].float().mean().item(),
            }

        # Bootstrap whole games to preserve dependence between successive choices.
        ids = test[:, 179].long() - 3584
        by_game = torch.bincount(ids, weights=changes, minlength=512)
        sizes = torch.bincount(ids, minlength=512)
        draws = torch.randint(512, (2000, 512), generator=torch.Generator().manual_seed(791))
        delta = by_game[draws].sum(1) / sizes[draws].sum(1)
        return {
            "examples": [len(train), len(valid), len(test)],
            "epoch": selected,
            "validation_loss": best,
            "test_loss": loss.item(),
            "all": score(torch.ones(len(test), dtype=torch.bool)),
            "change_interval": torch.quantile(delta, torch.tensor([0.025, 0.975])).tolist(),
            "leader": score(test[:, 4] == 1),
            "full_hand": score(test[:, 0] == 1.75),
        }, params


def main(root):
    torch.manual_seed(2351)
    torch.set_num_threads(1)
    x = load_data(root)
    stats = {"games": [3072, 512, 512], "teacher": "cell-4", "samples": 8}
    initial = {
        "bid": json.loads(Path("src/ai/engine/ppo-actor.json").read_text())["bid"],
        "play": json.loads(Path("research/weights/ascent.json").read_text()),
    }
    weights = {}
    for name in ("bid", "play"):
        stats[name], weights[name] = fit(x[x[:, 178] == int(name == "bid")], initial[name])
        print(name, stats[name]["all"], stats[name]["change_interval"], flush=True)
    (root / "forecast.json").write_text(json.dumps(weights, separators=(",", ":")) + "\n")
    Path("reports/summit-distill.json").write_text(json.dumps(stats, indent=2) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
