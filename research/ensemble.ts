import type { Random, View } from '../src/ai/engine/rules.ts';
import { proposals, CHANNELS } from './ensembleInput.ts';
import coefficients from './weights/ensemble.json' with { type: 'json' };

// Each visible feature changes how much to trust the four votes and three
// neural preference gaps. Only an action proposed by an expert can win.
export function proposalScores(context: number[], support: number[][]) {
  const weights = new Float64Array(CHANNELS);
  for (let i = 0; i < context.length; i++) {
    for (let j = 0; j < CHANNELS; j++) weights[j] += context[i] * coefficients[i][j];
  }
  return support.map((row) => row.reduce((sum, x, j) => sum + x * weights[j], 0));
}

export function ensemble(v: View, random: Random, samples = 64): number {
  const row = proposals(v, random, samples);
  if (!row.actions) return row.forced;
  const scores = proposalScores(row.context, row.support);
  return row.actions[scores.indexOf(Math.max(...scores))];
}
