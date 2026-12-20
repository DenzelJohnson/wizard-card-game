import { expect, it } from 'vitest';
import { J, W, pool, type View } from '../src/ai/engine/rules.ts';
import { belief, marginals } from './belief.ts';
import { evidence } from './beliefFeatures.ts';

const play: View = {
  phase: 'play',
  seat: 2,
  hand: [11, J, W],
  up: 2,
  trump: 0,
  leader: 3,
  history: [{ leader: 0, cards: [0, 17, J, W] }],
  table: [41, 42, 43],
  bids: [0, 1, 2, 1],
  won: [0, 0, 0, 1],
};
const hands = [[4, 5], [W, 15], play.hand, [J, 14]];

it('uses the released PyTorch potentials and clips the joint importance weight', () => {
  const weight = belief(play);
  expect(weight(hands)).toBeCloseTo(0.2191167175, 6);
  expect(weight([[4, 5], [14, 15], play.hand, [J, W]])).toBeCloseTo(Math.exp(-2.5), 7);
  expect(weight(hands.map((h) => h.slice().reverse()))).toBeCloseTo(weight(hands), 10);
});

it('does not access hidden labels or partial bids and uses only an announced dealer choice', () => {
  const bail = () => {
    throw new Error('Hidden information accessed');
  };
  const bid: View = {
    ...play,
    phase: 'bid',
    up: W,
    history: [],
    table: [],
    leader: 0,
    won: [0, 0, 0, 0],
    get bids(): number[] {
      return bail();
    },
  };
  const guarded = Object.defineProperties(bid, {
    hands: { get: bail },
    stock: { get: bail },
    styles: { get: bail },
    seed: { get: bail },
  });
  expect(evidence(guarded).active).toEqual([true, false, false]);
  expect(marginals(guarded)).toEqual(
    marginals({ ...play, phase: 'bid', up: W, history: [], table: [], leader: 0, bids: [] }),
  );
  const neutral = Object.assign({}, play, { history: [], table: [], leader: 0, bids: [] });
  expect(belief({ ...neutral, phase: 'bid' })(hands)).toBe(1);
  expect(belief({ ...neutral, phase: 'trump', up: W, trump: -1 })(hands)).toBe(1);
  const sealedPlay = Object.defineProperties(
    { ...play },
    { hands: { get: bail }, stock: { get: bail } },
  );
  expect(belief(sealedPlay)(hands)).toBe(belief(play)(hands));
});

it('accounts for unseen copies, capacity, the stock and proven voids', () => {
  const unseen = pool(play);
  for (const model of ['uniform', 'learned'] as const) {
    const p = marginals(play, model);
    for (let c = 0; c < 54; c++) {
      expect(p.reduce((sum, row) => sum + row[c], 0)).toBeCloseTo(Number(unseen.includes(c)), 10);
      if (c < 13) expect(p[1][c]).toBe(0);
    }
    expect(p[3][4]).toBeGreaterThan(0); // A Wizard off-suit does not prove a void.
    expect(p[1][W]).toBeGreaterThan(0);
    for (const [s, n] of [2, 2, 0, 2, 43].entries()) {
      expect(unseen.reduce((sum, c) => sum + p[s][c], 0)).toBeCloseTo(n, 10);
    }
  }
});

it('agrees with counting legal allocations when one seat is void', () => {
  const v = { ...play, seat: 3, hand: [W], table: [] };
  // 54 unseen copies, 11 clubs unavailable to seat 1. Allocate seat 1
  // first, then draw a single copy for seat 0 from the remaining 53.
  const p = marginals(v, 'uniform');
  expect(p[1][W]).toBeCloseTo(1 / 43, 12);
  expect(p[0][5]).toBeCloseTo(1 / 53, 12);
  expect(p[0][W]).toBeCloseTo((1 - 1 / 43) / 53, 12);
});
