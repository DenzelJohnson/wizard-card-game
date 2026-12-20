import { expect, it } from 'vitest';
import { decide } from './index';
import actor from './ppo-actor.json' with { type: 'json' };
import { ACTION, CONTEXT, HIDDEN, INPUT, choices, encode, logits } from './ppo';
import { J, W, type View } from './rules';

const view: View = {
  seat: 0,
  leader: 1,
  phase: 'bid',
  hand: [0, 12, 13, 14, 40, J, W],
  up: 39,
  trump: 3,
  table: [],
  history: [],
  bids: [],
  won: [0, 0, 0, 0],
  scores: [40, 80, 50, -10],
  round: 13,
};

it('masks illegal plays, collapses duplicates and supports all bids and trump choices', () => {
  expect(choices(view)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  expect(choices({ ...view, phase: 'trump', up: W, trump: -1 })).toEqual([0, 1, 2, 3]);
  expect(
    choices({ ...view, phase: 'play', hand: [0, 13, 25, J, W, W], table: [J, 15, W] }),
  ).toEqual([13, 25, J, W]);
});

it('uses finite trained weights and the highest legal logit for each decision', () => {
  for (const v of [
    view,
    { ...view, phase: 'trump' as const, up: W, trump: -1 },
    { ...view, phase: 'play' as const, table: [J, 18, 17], bids: [1, 1, 1, 1] },
  ]) {
    const weights = actor[v.phase];
    expect(weights.length).toBe((CONTEXT + ACTION + 2) * HIDDEN);
    expect(weights.every(Number.isFinite)).toBe(true);
    const moves = choices(v);
    const x = new Float32Array(INPUT);
    encode(v, moves, x);
    const y = logits(weights, x, moves.length);
    expect(y.every(Number.isFinite)).toBe(true);
    expect(Math.max(...y)).toBeGreaterThan(Math.min(...y));
    const choice = decide('ppo', v, () => {
      throw new Error('PPO should not sample deals');
    });
    expect(choice).toBe(moves[y.indexOf(Math.max(...y))]);
  }
});
