import { readFileSync } from 'node:fs';
import { ascent, loadSimulator } from '../ascent/runtime.ts';

let simulator;
export function summit(view, seed, samples = 64) {
  simulator ??= loadSimulator(readFileSync(new URL('./lookahead.wasm', import.meta.url)));
  return ascent(view, seed, samples, 3, simulator);
}
