import { readFileSync } from 'node:fs';
import { ascent, loadSimulator } from '../ascent/runtime.ts';
import forecast from '../weights/summit-forecast.json' with { type: 'json' };
import weights from '../weights/paired.json' with { type: 'json' };

let simulator;
export function paired(view, seed, samples = 64) {
  simulator ??= loadSimulator(
    readFileSync(new URL('./paired.wasm', import.meta.url)),
    [...forecast.bid, ...weights.bid, ...weights.play],
  );
  // Spend extra search on the larger hands and close of the match, where
  // alternatives have long continuations or greatly affect finishing first.
  const deep = view.hand.length >= 5 || view.round >= 11;
  const budget = deep ? Math.min(2048, Math.ceil(samples * 1.5)) : samples;
  return ascent(view, seed, budget, 8, simulator);
}
