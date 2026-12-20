"""Verify the exported TypeScript evaluator against fresh PyTorch inference."""

import json
import subprocess
import unittest

import torch

from .transformer import ROOT, Transformer

# Feed both implementations identical FP32 features, avoiding the trainer's
# optional FP16 storage round trip. Include all sizes, phases and forced moves.
CASES = """
import { match } from './training/match.mjs';
import { rng } from './src/ai/engine/rules.ts';
import { choices, MAX_OPTIONS } from './src/ai/engine/features.ts';
import { transformerEvaluation } from './research/transformer.ts';
import { transformerInput, STATE, EVENT, OPTION } from './research/transformer-input.ts';
const spec = {state: STATE, event: EVENT, option: OPTION, slots: 8, moves: MAX_OPTIONS};
const cases = [];
const random = rng(308185);
for (let i = 0; i < 4; i++) match(rng(107311 + i), (view) => {
  const moves = choices(view);
  const {state, options, events, phase} = transformerInput(view);
  const {logits, value} = transformerEvaluation(view);
  const row = new Float32Array(5 + STATE + MAX_OPTIONS * OPTION + spec.slots * EVENT);
  row.set([moves.length, events.length / EVENT, phase]);
  row.set(state, 5);
  row.set(options, 5 + STATE);
  row.set(events, 5 + STATE + MAX_OPTIONS * OPTION);
  cases.push({row: Array.from(row), logits, value});
  return moves[Math.floor(random()*moves.length)];
});
console.log(JSON.stringify({spec, cases}));
"""


class TransformerTests(unittest.TestCase):
    @torch.no_grad()
    def test_export(self):
        torch.set_num_threads(1)
        data = json.loads(
            subprocess.check_output(["node", "--input-type=module", "-e", CASES], cwd=ROOT)
        )
        trained = json.loads((ROOT / "research/weights/transformer.json").read_text())
        model = Transformer(data["spec"])
        state = {
            name: torch.tensor(trained["weights"][name]).view_as(param)
            for name, param in model.state_dict().items()
        }
        model.load_state_dict(state)
        cases = data["cases"]
        self.assertEqual({c["row"][2] for c in cases}, {0, 1, 2})
        for n in range(1, data["spec"]["moves"] + 1):
            group = [c for c in cases if len(c["logits"]) == n]
            self.assertTrue(group)
            inputs = torch.tensor([c["row"] for c in group])
            logits, value = model(inputs, n)
            torch.testing.assert_close(
                logits, torch.tensor([c["logits"] for c in group]), atol=3e-5, rtol=1e-5
            )
            torch.testing.assert_close(
                value.sigmoid(), torch.tensor([c["value"] for c in group]), atol=3e-6, rtol=1e-5
            )
            # Poison the labels and padded rows. Neither the teacher's decision
            # nor the final credit and padding can affect a prediction.
            inputs[:, 3:5] = 0.5
            spec = data["spec"]
            start = 5 + spec["state"]
            end = start + spec["moves"] * spec["option"]
            inputs[:, start + n * spec["option"] : end] = 0.5
            events = inputs[:, end:].reshape(len(group), spec["slots"], -1)
            events[torch.arange(spec["slots"]) >= inputs[:, 1:2]] = 0.5
            torch.testing.assert_close(model(inputs, n), (logits, value))


if __name__ == "__main__":
    unittest.main()
