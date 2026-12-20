import { expect, test } from 'vitest';
import { choices } from '../src/ai/engine/features.ts';
import { rng, type View } from '../src/ai/engine/rules.ts';
import { decide } from '../src/ai/engine/index.ts';
import { alternatives } from './selectorInput.ts';
import { advantage, selectMove } from './selector.ts';
import report from '../reports/phase8-training.json' with { type: 'json' };

const bid: View = {
  seat: 0,
  leader: 1,
  round: 3,
  phase: 'bid',
  scores: [40, 60, 0, 20],
  up: 32,
  trump: 2,
  table: [],
  history: [],
  bids: [],
  won: [0, 0, 0, 0],
  hand: [3, 10, 14, 24, 47],
  results: [
    { bids: [1, 2, 2, 2], won: [1, 2, 2, 2] },
    { bids: [0, 2, 2, 2], won: [0, 2, 2, 2] },
  ],
};

test('the TypeScript evaluator matches Python on held-out disagreements', () => {
  const { features, forecast } = report.parity;
  expect(features.length).toBe(3);
  for (let i = 0; i < 3; i++) expect(advantage(features[i])).toBeCloseTo(forecast[i], 7);
  expect(() => advantage([0])).toThrow();
});

test('hidden bids, true holdings and future score sheets cannot affect a proposal', () => {
  const hidden = {
    ...bid,
    bids: [1, 3, 0, 0],
    stock: [53],
    hands: [[1, 2], [40], [25], [41]],
    results: [...bid.results!, { bids: [5, 5, 5, 5], won: [1, 2, 1, 1] }],
  };
  for (let seed = 1; seed <= 12; seed++) {
    expect(alternatives(hidden, seed, 16)).toEqual(alternatives(bid, seed, 16));
    expect(selectMove(hidden, seed, 16)).toEqual(selectMove(bid, seed, 16));
  }
});

test('both experts use matched search seeds and the selector never changes their common move', () => {
  const views: View[] = [
    bid,
    { ...bid, phase: 'trump', up: 53, trump: -1, seat: 0, leader: 1 },
    { ...bid, phase: 'play', table: [27, 29, 31], bids: [1, 2, 1, 1] },
    { ...bid, phase: 'play', table: [9, 4, 6], bids: [1, 2, 1, 1] },
  ];
  let agreed = 0,
    contested = 0;
  for (const v of views) {
    const before = JSON.stringify(v);
    for (let seed = 1; seed <= 12; seed++) {
      const { a, b, features } = alternatives(v, seed, 16);
      expect(a).toBe(decide('ensemble', v, rng(seed), 16));
      expect(b).toBe(decide('league-hybrid-dqn', v, rng(seed), 16));
      const move = selectMove(v, seed, 16);
      expect(selectMove(v, rng(seed), 16)).toBe(move);
      expect(choices(v)).toContain(move);
      expect([a, b]).toContain(move);
      if (a === b) {
        agreed++;
        expect(features).toBeUndefined();
      } else {
        contested++;
        expect(move).toBe(advantage(features!) > 0 ? b : a);
      }
    }
    expect(JSON.stringify(v)).toBe(before);
  }
  expect(agreed).toBeGreaterThan(0);
  expect(contested).toBeGreaterThan(0);
});
