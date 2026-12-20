import { choices } from '../src/ai/engine/features.ts';
import { rng, type View } from '../src/ai/engine/rules.ts';
import { alternatives } from './selectorInput.ts';
import { advantage } from './selector.ts';
import { roleInput, ROLE_WIDTH } from './roleInput.ts';
import { value } from './roles.ts';
import { scout } from './scout.ts';

export const ACTION_WIDTH = 3 + ROLE_WIDTH + 1 + 7;

// Only recommendations are eligible. Duplicate actions retain all supporting votes.
export function candidates(input: View, seed: number, samples = 64) {
  const v = input.phase !== 'play' && input.bids.length ? { ...input, bids: [] } : input;
  const legal = choices(v);
  if (legal.length === 1) return { moves: legal, rows: [] };
  const { a, b, features } = alternatives(v, seed, samples);
  const darwin = features && advantage(features) > 0 ? b : a;
  const { moves, rows } = roleInput(v, rng(seed), samples, v.phase === 'play' ? a : b);
  const scores = rows.map((row) => value(v.phase, row));
  const expert = moves[scores.indexOf(Math.max(...scores))];
  const neural = [0, 1, 2].map((i) => moves[rows.findIndex((row) => row[64 + i * 2] === 1)]);
  const proposals = [a, b, darwin, expert, ...neural];
  const unique = [...new Set(proposals)];
  if (unique.length === 1) return { moves: unique, rows: [] };
  const phase = ['trump', 'bid', 'play'].map((p) => Number(v.phase === p));
  const history = scout(v);
  const design = unique.map((move) => {
    const i = moves.indexOf(move);
    if (i < 0) throw Error('Illegal proposal');
    return [
      ...phase,
      ...rows[i],
      scores[i],
      ...proposals.map((p) => Number(move === p)),
      ...history,
    ].map(Math.fround);
  });
  return { moves: unique, rows: design };
}
