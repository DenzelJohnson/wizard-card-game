import { expect, test } from 'vitest';
import { cell, currentMatch, predict, utility } from './cell.ts';
import { beats } from './cellFeatures.ts';
import { choices } from '../src/ai/engine/features.ts';
import { deck, W, J, winner, type View } from '../src/ai/engine/rules.ts';
import weights from './weights/cell.json' with { type: 'json' };
import training from '../reports/cell-training.json' with { type: 'json' };

const input: View = {
  seat: 0,
  round: 1,
  phase: 'bid',
  hand: [2, 7, 10, 19, 20, 32, W],
  leader: 1,
  trump: 0,
  up: 3,
  table: [],
  history: [],
  scores: [0, 0, 0, 0],
  results: [],
  bids: [],
  won: [0, 0, 0, 0],
};

test('start with unknown opponents on every game and ignore any caller metadata', () => {
  const known = { bids: [0, 3, 2, 1], won: [0, 0, 4, 3] };
  const contaminated = {
    ...input,
    results: [known],
    bids: [1, 1, 3, 3],
    names: ['a', 'b', 'c', 'd'],
    field: 'gauntlet',
    opponents: ['x', 'y', 'z'],
    hands: [[J], [W], [0], [6]],
    stock: [12],
  };
  const fresh = currentMatch(input);
  expect(currentMatch(contaminated)).toEqual(fresh);
  expect(new Set(fresh.map((x) => JSON.stringify(x))).size).toBe(1);
  const later = { ...input, round: 2, hand: input.hand.slice(1), results: [known] };
  expect(currentMatch(later)[1].bias).toBeGreaterThan(0);
  for (let k = 1; k <= 6; k++) {
    const before = cell(input, k, 4);
    cell(later, k + 1, 4);
    expect(cell(contaminated, k, 4)).toBe(before);
    expect(cell(input, k, 4)).toBe(before);
  }
});

test('rollout winner agrees with the engine including special cards', () => {
  for (const trump of [-1, 0, 1, 2, 3]) {
    for (const a of deck)
      for (const b of deck) {
        expect(beats(b, a, trump)).toBe(winner([a, b], trump) === 1);
      }
  }
});

test('reproduce held-out rollout predictions', () => {
  for (const phase of ['bid', 'play'] as const)
    for (const [features, y] of training[phase].examples) {
      expect(predict(weights[phase], new Int16Array(features as number[]))).toBe(y);
    }
});

test('match utility gives exact first-place credit on the final hand', () => {
  const value = utility({ ...input, round: 13 });
  expect(value([0, 0, 0, 0], [0, 0, 0, 0])).toBe(0);
  expect(value([0, 0, 0, 0], [0, 1, 1, 5])).toBe(75);
  expect(value([0, 0, 0, 0], [0, 0, 3, 4])).toBe(25);
  expect(value([0, 0, 0, 0], [7, 0, 0, 0])).toBe(-25);
});

test('only legal actions with a public trick in progress and a void', () => {
  const v: View = {
    ...input,
    round: 3,
    phase: 'play',
    leader: 2,
    hand: [2, 7, 32, W],
    bids: [1, 2, 2, 0],
    won: [0, 0, 1, 0],
    table: [4, 5],
    history: [{ leader: 1, cards: [23, 12, 22, 19] }],
  };
  expect(choices(v)).toContain(cell(v, 123, 16));
});
