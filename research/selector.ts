import type { Random, View } from '../src/ai/engine/rules.ts';
import { alternatives } from './selectorInput.ts';
import weights from './weights/selector.json' with { type: 'json' };

import { predictValue } from './regression.ts';

// Positive scaled continuation value favors the hybrid's move.
export function advantage(features: number[]) {
  return predictValue(weights, features);
}

export function selectMove(v: View, seed: number | Random, samples = 64) {
  const { a, b, features } = alternatives(v, seed, samples);
  if (!features) return a;
  return advantage(features) > 0 ? b : a;
}
