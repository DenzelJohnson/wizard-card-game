import { ACTION, CONTEXT, INPUT, choices, encode } from './features.ts';
import type { View } from './rules.ts';

export const HIDDEN = 32;
export type Actor = Record<View['phase'], number[]>;

// Packed row-major [hidden, context + action], hidden bias and readout.
// Compute the shared context only once per decision.
export function logits(weights: number[], x: Float32Array, count: number) {
  const stride = CONTEXT + ACTION,
    offset = HIDDEN * stride;
  const y = new Float64Array(count);
  for (let h = 0; h < HIDDEN; h++) {
    const start = h * stride;
    let z = weights[offset + h];
    for (let i = 0; i < CONTEXT; i++) z += weights[start + i] * x[i];
    for (let a = 0; a < count; a++) {
      let t = z;
      for (let i = 0; i < ACTION; i++)
        t += weights[start + CONTEXT + i] * x[CONTEXT + a * ACTION + i];
      if (t > 0) y[a] += t * weights[offset + HIDDEN + h];
    }
  }
  return y;
}

export function greedy(actor: Actor, view: View): number {
  const moves = choices(view);
  if (moves.length === 1) return moves[0];
  const x = new Float32Array(INPUT);
  encode(view, moves, x);
  const y = logits(actor[view.phase], x, moves.length);
  let best = 0;
  for (let i = 1; i < y.length; i++) if (y[i] > y[best]) best = i;
  return moves[best];
}
