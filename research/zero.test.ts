import { expect, test } from 'vitest';
import { choices } from '../src/ai/engine/features.ts';
import { rng, type View } from '../src/ai/engine/rules.ts';
import { analyze, evaluate, trainingRow } from './zero.ts';

const start: View = {
  seat: 3,
  leader: 0,
  round: 1,
  scores: [0, 0, 0, 0],
  up: 53,
  trump: -1,
  phase: 'trump',
  hand: [3, 10, 15, 17, 28, 30, 53],
  table: [],
  history: [],
  won: [0, 0, 0, 0],
  bids: [],
};

test('trump and bids expand information sets before private bids are revealed', () => {
  for (const phase of ['trump', 'bid'] as const) {
    const v = { ...start, phase, trump: phase === 'bid' ? 2 : -1 };
    const before = JSON.stringify(v);
    const result = analyze(v, rng(872), 32);
    expect(JSON.stringify(v)).toBe(before);
    expect(result.visits).toBe(32);
    expect(result.expanded).toBeGreaterThan(0);
    expect(result.expanded).toBeLessThanOrEqual(result.visits);
    expect(result.dist.reduce((x, y) => x + y, 0)).toBeCloseTo(1);
    expect(choices(v)).toContain(result.action);
    expect(analyze(v, rng(872), 32)).toEqual(result);
    expect(result.e.value).toBeCloseTo(0.25);
    const row = trainingRow(result.e, result.dist);
    expect(row).toHaveLength(197);
    for (let i = result.dist.length; i < 8; i++) {
      expect(row[180 + i]).toBe(-100);
      expect(row[188 + i]).toBe(0);
    }
  }
});
test('tree policy only proposes follow-suit cards and legal specials', () => {
  const v: View = { ...start, phase: 'play', trump: 1, table: [2, 4, 5], bids: [1, 2, 0, 2] };
  const result = analyze(v, rng(98), 64);
  expect(result.e.moves).toEqual([3, 10, 53]);
  expect(result.e.moves).toContain(result.action);
  expect(result.e.prior.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  expect(() => analyze(v, rng(1), 0)).toThrow();
});
test('extra private state cannot affect observer policy or search', () => {
  const hidden = { ...start, secretBids: [4, 4, 5], opponentHands: [[7], [0], [52]], seed: 99 };
  expect(evaluate(hidden)).toEqual(evaluate(start));
  expect(analyze(hidden, rng(3), 16)).toEqual(analyze(start, rng(3), 16));
});
