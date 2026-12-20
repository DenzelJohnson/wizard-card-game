import type { View } from '../src/ai/engine/rules.ts';
import { alternatives } from './selectorInput.ts';
import weights from './weights/selector.json' with { type: 'json' };

type Layer = [number[][], number[]];
const networks = weights.nets as Layer[][];

// A positive advantage favors the hybrid's move over the ensemble's.
// The output is measured in scaled continuation value, not win probability.
export function advantage(features: number[]) {
  if (features.length !== weights.mean.length) throw Error('Unexpected feature count');
  const x = features.map((v, i) =>
    Math.max(-5, Math.min(5, (v - weights.mean[i]) / weights.scale[i])),
  );
  let total = 0;
  for (const layers of networks) {
    let y = x;
    for (let i = 0; i < layers.length; i++) {
      const [w, b] = layers[i];
      y = w.map((row, j) => {
        let sum = b[j];
        for (let k = 0; k < row.length; k++) sum += row[k] * y[k];
        return i === layers.length - 1 ? sum : Math.tanh(sum);
      });
    }
    total += y[0];
  }
  return total / networks.length;
}

export function selectMove(v: View, seed: number, samples = 64) {
  const { a, b, features } = alternatives(v, seed, samples);
  if (!features) return a;
  return advantage(features) > 0 ? b : a;
}
