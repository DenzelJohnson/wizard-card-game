// Single-block Transformer shared with training/transformer.py. Scores only
// legal actions. No rollouts, randomness, learned state or other seats' hands.
import { choices } from '../src/ai/engine/features.ts';
import type { View } from '../src/ai/engine/rules.ts';
import { EVENT, OPTION, transformerInput } from './transformer-input.ts';
import model from './weights/transformer.json' with { type: 'json' };

const { width, heads, hidden } = model;
const depth = width / heads;
const weights = Object.fromEntries(
  Object.entries(model.weights).map(([key, w]) => [key, Float64Array.from(w)]),
);

// Apply the same affine map to each row. Matrices use PyTorch row-major order.
function linear(name: string, x: Float64Array, input: number, output = width): Float64Array {
  const w = weights[name + '.weight'];
  const b = weights[name + '.bias'];
  if (w.length !== input * output) throw new Error('Invalid Transformer layer ' + name);
  const y = new Float64Array((x.length / input) * output);
  for (let src = 0, dst = 0; src < x.length; src += input) {
    for (let row = 0; row < output; row++) {
      let z = b ? b[row] : 0;
      const start = row * input;
      for (let i = 0; i < input; i++) z += x[src + i] * w[start + i];
      y[dst++] = z;
    }
  }
  return y;
}

function residual(name: string, x: Float64Array, update: Float64Array) {
  const w = weights[name + '.weight'];
  const b = weights[name + '.bias'];
  for (let start = 0; start < x.length; start += width) {
    let mean = 0;
    for (let i = start; i < start + width; i++) mean += x[i] += update[i];
    mean /= width;
    let variance = 0;
    for (let i = start; i < start + width; i++) variance += (x[i] - mean) ** 2;
    const scale = 1 / Math.sqrt(variance / width + 1e-5);
    for (let i = 0; i < width; i++) x[start + i] = (x[start + i] - mean) * scale * w[i] + b[i];
  }
}

function attend(sequence: Float64Array, tokens: Float64Array) {
  const q = linear('query', tokens, width);
  const k = linear('key', sequence, width);
  const v = linear('value', sequence, width);
  const scores = new Float64Array(sequence.length / width);
  const result = new Float64Array(tokens.length);
  const scale = 1 / Math.sqrt(depth);
  for (let row = 0; row < q.length; row += width) {
    for (let h = 0; h < width; h += depth) {
      const dst = row + h;
      let max = -Infinity;
      for (let j = 0; j < scores.length; j++) {
        const src = j * width + h;
        let dot = 0;
        for (let i = 0; i < depth; i++) dot += q[dst + i] * k[src + i];
        scores[j] = dot * scale;
        max = Math.max(max, scores[j]);
      }
      let total = 0;
      for (let j = 0; j < scores.length; j++) total += scores[j] = Math.exp(scores[j] - max);
      for (let j = 0; j < scores.length; j++) {
        const src = j * width + h;
        const alpha = scores[j] / total;
        for (let i = 0; i < depth; i++) result[dst + i] += alpha * v[src + i];
      }
    }
  }
  return linear('out', result, width);
}

function forward(v: View, moves: number[]) {
  const { state, options, events } = transformerInput(v, moves);
  // Keep the inner matrix loops on one typed-array representation.
  const context = linear('state', Float64Array.from(state), state.length);
  const action = linear('option', Float64Array.from(options), OPTION);
  const event = linear('event', Float64Array.from(events), EVENT);
  const sequence = new Float64Array(width + action.length + event.length);
  sequence.set(context);
  for (let i = 0; i < action.length; i++) sequence[width + i] = context[i % width] + action[i];
  sequence.set(event, width + action.length);

  // The public trick and hand tokens contribute keys and values to every head.
  // Only the state token and the legal options need output representations.
  const tokens = sequence.subarray(0, width + action.length);
  residual('norm1', tokens, attend(sequence, tokens));
  const ff = linear('up', tokens, width, hidden);
  for (let i = 0; i < ff.length; i++) ff[i] = Math.max(0, ff[i]);
  residual('norm2', tokens, linear('down', ff, hidden));
  const logits = Array.from(linear('policy', tokens.subarray(width), width, 1));
  const score = linear('win', tokens.subarray(0, width), width, 1)[0];
  return { logits, value: 1 / (1 + Math.exp(-score)) };
}

/** First-place credit for the acting seat before it takes its action, with ties split. */
export function transformerEvaluation(v: View): { logits: number[]; value: number } {
  return forward(v, choices(v));
}

export function transformerLogits(v: View): number[] {
  return transformerEvaluation(v).logits;
}

export function transformer(v: View): number {
  const moves = choices(v);
  if (moves.length === 1) return moves[0];
  const { logits } = forward(v, moves);
  return moves[logits.indexOf(Math.max(...logits))];
}
