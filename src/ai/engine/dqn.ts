import { ACTION, CONTEXT, INPUT, choices, encode } from './features.ts';
import type { View } from './rules.ts';

// Each phase has its own Q(s,a) network. Weights use PyTorch's row-major
// layout with each layer followed by its bias. Only legal moves are scored.
export const WIDTH = 48,
  SECOND = 24;
export type QNetwork = Record<View['phase'], number[]>;

export function qValues(weights: number[], x: Float32Array, count: number) {
  const stride = CONTEXT + ACTION;
  const firstBias = WIDTH * stride;
  const second = firstBias + WIDTH;
  const secondBias = second + WIDTH * SECOND;
  const output = secondBias + SECOND;
  if (weights.length !== output + SECOND + 1) throw new Error('Invalid DQN layer sizes');

  const base = new Float64Array(WIDTH);
  for (let h = 0; h < WIDTH; h++) {
    let z = weights[firstBias + h];
    for (let i = 0; i < CONTEXT; i++) z += weights[h * stride + i] * x[i];
    base[h] = z;
  }

  const y = new Float64Array(count);
  const hidden = new Float64Array(WIDTH);
  for (let a = 0; a < count; a++) {
    for (let h = 0; h < WIDTH; h++) {
      let z = base[h];
      for (let i = 0; i < ACTION; i++)
        z += weights[h * stride + CONTEXT + i] * x[CONTEXT + a * ACTION + i];
      hidden[h] = Math.max(0, z);
    }
    let value = weights[output + SECOND];
    for (let k = 0; k < SECOND; k++) {
      let z = weights[secondBias + k];
      for (let h = 0; h < WIDTH; h++) z += weights[second + k * WIDTH + h] * hidden[h];
      value += weights[output + k] * Math.max(0, z);
    }
    y[a] = value;
  }
  return y;
}

export function chooseDqn(network: QNetwork, view: View): number {
  const moves = choices(view);
  if (moves.length === 1) return moves[0];
  const x = new Float32Array(INPUT);
  encode(view, moves, x);
  const values = qValues(network[view.phase], x, moves.length);
  return moves[values.indexOf(Math.max(...values))];
}
