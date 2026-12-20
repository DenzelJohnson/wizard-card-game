import { expect, test } from 'vitest';
import { choices } from '../src/ai/engine/features.ts';
import { J, W, rng, type View } from '../src/ai/engine/rules.ts';
import { hiddenStyles, unseen } from './unseen.ts';

const bid: View = {
  phase: 'bid',
  round: 3,
  seat: 0,
  leader: 1,
  hand: [2, 3, 20, 21, W],
  up: 14,
  trump: 1,
  scores: [30, 20, 40, 10],
  bids: [],
  won: [0, 0, 0, 0],
  history: [],
  table: [],
};
const lead: View = { ...bid, phase: 'play', leader: 0, bids: [1, 1, 1, 1] };
const follow: View = { ...lead, leader: 2, table: [1, 8] };
const swapped = [30, 20, 10, 40];

test('the four holdouts make reproducible legal moves without accessing hidden information', () => {
  expect(hiddenStyles).toEqual(['closer', 'mimic', 'reversal', 'pressure']);
  const views: View[] = [
    { ...bid, phase: 'trump', up: W, trump: -1 },
    bid,
    lead,
    follow,
    { ...follow, round: 6, hand: [J, J] },
    { ...lead, round: 13, up: J, trump: -1, hand: [2, 4, 5, 13, 47, W, W] },
  ];
  for (const v of views) {
    const before = JSON.stringify(v);
    const guarded = { ...v };
    const hidden = ['seed', 'hands', 'stock', 'styles', 'scoresAfter'];
    if (v.phase !== 'play') hidden.push('bids');
    for (const key of hidden) {
      Object.defineProperty(guarded, key, {
        get() {
          throw Error('Read hidden field ' + key);
        },
      });
    }
    for (const style of hiddenStyles) {
      const action = unseen(style, guarded, rng(19));
      expect(choices(v)).toContain(action);
      expect(unseen(style, v, rng(19))).toBe(action);
    }
    expect(JSON.stringify(v)).toBe(before);
  }
});

test('closer solves a two-card ending without draws and switches to match search late', () => {
  const ending = { ...lead, round: 6, hand: [13, J], leader: 1, table: [27, 28, 30] };
  const noDraw = () => {
    throw Error('Unexpected rollout');
  };
  expect(unseen('closer', ending, noDraw)).toBe(13);
  expect(unseen('closer', lead, noDraw)).toBe(20);
  const late = { ...lead, round: 11 };
  expect(unseen('closer', late, rng(19))).toBe(20);
  expect(unseen('closer', { ...late, scores: swapped }, rng(19))).toBe(21);
});

test('mimic copies the leading rival’s earlier bid share and latest visible card strength', () => {
  const low = [
    { bids: [2, 2, 1, 2], won: [2, 2, 1, 2] },
    { bids: [2, 2, 1, 1], won: [2, 2, 1, 1] },
  ];
  const high = [
    { bids: [1, 1, 4, 1], won: [1, 1, 4, 1] },
    { bids: [1, 1, 4, 0], won: [1, 1, 4, 0] },
  ];
  expect(unseen('mimic', { ...bid, results: low }, rng(19))).toBe(2);
  expect(unseen('mimic', { ...bid, results: high }, rng(19))).toBe(3);
  expect(unseen('mimic', { ...bid, results: high.concat(low) }, rng(19))).toBe(3);
  // Both rivals have played. Which one is leading changes which card gets copied.
  expect(unseen('mimic', follow, rng(19))).toBe(2);
  expect(unseen('mimic', { ...follow, scores: swapped }, rng(19))).toBe(3);
});

test('reversal ducks when wins are plentiful and takes when rivals need more tricks', () => {
  const v = { ...follow, hand: [3, 12, 15, 27, 39] };
  expect(unseen('reversal', v, rng(19))).toBe(3);
  expect(unseen('reversal', { ...v, bids: [1, 2, 2, 2] }, rng(19))).toBe(12);
});

test('pressure changes its response when a different rival threatens the highest score', () => {
  const v = { ...follow, bids: [1, 2, 2, 2] };
  expect(unseen('pressure', v, rng(19))).toBe(W);
  expect(unseen('pressure', { ...v, scores: swapped }, rng(19))).toBe(2);
});
