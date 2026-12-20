import { expect, it } from 'vitest';
import { transformer, transformerEvaluation, transformerLogits } from '../research/transformer';
import { transformerInput } from '../research/transformer-input';
import { choices } from '../src/ai/engine/features';
import { J, W, type View } from '../src/ai/engine/rules';

const bid: View = {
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
const play: View = {
  ...bid,
  phase: 'play',
  hand: [0, 13, 25, J, W, W],
  table: [J, 15, W],
  bids: [2, 1, 1, 1],
};

it('scores only legal actions and picks a deterministic maximum for each phase', () => {
  expect(choices(play)).toEqual([13, 25, J, W]);
  const trump: View = { ...bid, phase: 'trump', up: W, trump: -1 };
  for (const v of [bid, trump, play, { ...play, hand: [13] }]) {
    const legal = choices(v);
    const { logits, value } = transformerEvaluation(v);
    expect(logits).toHaveLength(legal.length);
    expect(logits.every(Number.isFinite)).toBe(true);
    expect(logits).toEqual(transformerLogits(v));
    expect(transformer(v)).toBe(legal[logits.indexOf(Math.max(...logits))]);
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThanOrEqual(1);
  }
});

it('ignores unavailable deal data and all secret bids during bidding', () => {
  const guarded = { ...bid };
  for (const key of ['hands', 'stock', 'seed', 'bids', 'scoresAfter', 'actions']) {
    Object.defineProperty(guarded, key, {
      get() {
        throw new Error('Read ' + key);
      },
    });
  }
  expect(transformerEvaluation(guarded)).toEqual(transformerEvaluation(bid));
});

it('uses order within the public history even when totals and visible cards match', () => {
  const history = [
    { leader: 1, cards: [38, 27, 28, 29] },
    { leader: 1, cards: [11, 1, 2, 3] },
  ];
  const v = { ...play, history, won: [0, 2, 0, 0], hand: [0, 13, 25, J, W] };
  const reordered = { ...v, history: [...history].reverse() };
  expect(transformerInput(v).state).toEqual(transformerInput(reordered).state);
  expect(transformerInput(v).options).toEqual(transformerInput(reordered).options);
  const before = transformerLogits(v);
  const after = transformerLogits(reordered);
  expect(before.some((z, i) => Math.abs(z - after[i]) > 1e-7)).toBe(true);
});

it('associates logits with moves when private cards appear in a different order', () => {
  const flip = { ...play, hand: [...play.hand].reverse() };
  const first = transformerEvaluation(play);
  const second = transformerEvaluation(flip);
  expect(second.value).toBeCloseTo(first.value, 9);
  choices(flip).forEach((c, i) => {
    expect(second.logits[i]).toBeCloseTo(first.logits[choices(play).indexOf(c)], 9);
  });
});

it('retains private card information beyond aggregate counts and legal actions', () => {
  const a = { ...play, hand: [1, 2, 4, 13, 25, W] };
  const b = { ...play, hand: [0, 3, 4, 13, 25, W] };
  expect(choices(a)).toEqual(choices(b));
  expect(transformerInput(a).state).toEqual(transformerInput(b).state);
  expect(transformerInput(a).options).toEqual(transformerInput(b).options);
  const before = transformerLogits(a);
  const after = transformerLogits(b);
  expect(before.some((z, i) => Math.abs(z - after[i]) > 1e-7)).toBe(true);
});

it('preserves decisions and value under a rotation of all four seats', () => {
  const rotate = (values: number[]) => [values[3], ...values.slice(0, 3)];
  const rotated = {
    ...play,
    seat: 1,
    leader: 2,
    bids: rotate(play.bids),
    scores: rotate(play.scores!),
    won: rotate(play.won),
  };
  expect(transformerEvaluation(play)).toEqual(transformerEvaluation(rotated));
});
