import type { View } from '../src/ai/engine/rules.ts';
import { candidates, ACTION_WIDTH } from './candidates.ts';
import { predictValue } from './regression.ts';
import weights from './weights/amazo.json' with { type: 'json' };

type Policy = 'darwin-2' | 'doomsday-2' | 'amazo' | 'amazo-blind';
type Network = Parameters<typeof predictValue>[0];

function darwin(row: number[]) {
  return predictValue(weights.darwin, row.slice(0, ACTION_WIDTH));
}

function doomsday(row: number[]) {
  // The strategy selector sees phase, expert support and per-seat profiles.
  return predictValue(weights.doomsday, row.slice(0, 3).concat(row.slice(ACTION_WIDTH - 7)));
}

export function fused(row: number[]) {
  return [...row, Math.fround(darwin(row)), Math.fround(doomsday(row))];
}

export function choose(
  model: Policy,
  view: View,
  seed: number,
  samples = 64,
  net: Network = weights.amazo,
) {
  const v = model === 'amazo-blind' ? { ...view, results: [] } : view;
  const { moves, rows } = candidates(v, seed, samples);
  if (moves.length === 1) return moves[0];
  const scores = rows.map((row) => {
    if (model === 'darwin-2') return darwin(row);
    if (model === 'doomsday-2') return doomsday(row);
    return predictValue(net, fused(row));
  });
  return moves[scores.indexOf(Math.max(...scores))];
}
