import { expect, test } from 'vitest';
import { decide } from '../src/ai/engine/base.ts';
import { choices } from '../src/ai/engine/features.ts';
import { J, W, rng, type View } from '../src/ai/engine/rules.ts';
import { personality, styles } from './gauntlet.ts';

const bid: View = {
  phase: 'bid',
  seat: 0,
  round: 3,
  leader: 1,
  up: 14,
  trump: 1,
  hand: [2, 3, 20, 21, W],
  table: [],
  history: [],
  bids: [],
  won: [0, 0, 0, 0],
  scores: [30, 20, 40, 10],
};
const lead: View = { ...bid, phase: 'play', leader: 0, bids: [2, 1, 2, 0] };
const follow: View = {
  ...lead,
  round: 5,
  leader: 1,
  hand: [0, 12, 20],
  table: [1, 8, 4], // Seat 2 is winning. Seat 0 must follow suit.
  bids: [0, 1, 1, 1],
};

test('all styles use legal options and public information at every intensity', () => {
  const views: View[] = [
    { ...bid, phase: 'trump', up: W, trump: -1 },
    bid,
    { ...bid, round: 7, hand: [J] },
    { ...bid, round: 7, hand: [W] },
    lead,
    follow,
    { ...follow, round: 6, hand: [J, J] },
    { ...follow, round: 4, hand: [0, J, W, W], table: [J, 8, 4], up: J, trump: -1 },
  ];
  for (const v of views) {
    const before = JSON.stringify(v);
    const baseline = decide('advanced', v, rng(1));
    const guarded = { ...v };
    const keys = ['stock', 'hands', 'seed', 'styles', 'scoresAfter'];
    if (v.phase !== 'play') keys.push('bids');
    for (const key of keys) {
      Object.defineProperty(guarded, key, {
        get() {
          throw Error('Read hidden field ' + key);
        },
      });
    }
    for (const style of styles) {
      expect(personality(style, guarded, rng(1), 0)).toBe(baseline);
      for (const intensity of [0.5, 1]) {
        const move = personality(style, guarded, rng(1), intensity);
        expect(choices(v)).toContain(move);
        expect(personality(style, v, rng(1), intensity)).toBe(move);
      }
    }
    expect(JSON.stringify(v)).toBe(before);
  }
});

test('gambler and coward shift bids, accountant counts strong cards, intensity mixes decisions', () => {
  expect(decide('advanced', bid, rng(1))).toBe(2);
  expect(personality('gambler', bid, () => 0.49, 0.5)).toBe(3);
  expect(personality('gambler', bid, () => 0.51, 0.5)).toBe(2);
  expect(personality('coward', bid, rng(1))).toBe(1);
  expect(personality('accountant', bid, rng(1))).toBe(1);
  const certain = { ...bid, round: 6, hand: [W, W] };
  expect(personality('accountant', certain, rng(1))).toBe(2);
  expect(personality('coward', certain, rng(1))).toBe(1);
});

test('hoarder saves power, sprinter spends it early, bully keeps chasing past the bid', () => {
  expect(personality('hoarder', lead, rng(1))).toBe(3);
  const late = { ...lead, round: 6, hand: [3, W], bids: [1, 1, 0, 0] };
  expect(personality('hoarder', late, rng(1))).toBe(W);
  expect(personality('sprinter', lead, rng(1))).toBe(W);
  const done = { ...lead, bids: [0, 1, 2, 0] };
  expect(personality('sprinter', done, rng(1))).toBe(2);
  expect(personality('bully', done, rng(1))).toBe(W);
});

test('saboteur denies or gives tricks while opportunist singles out the score leader', () => {
  expect(personality('saboteur', follow, rng(1))).toBe(12);
  const unwanted = { ...follow, bids: [1, 1, 0, 1] };
  expect(personality('saboteur', unwanted, rng(1))).toBe(0);
  expect(personality('opportunist', follow, rng(1))).toBe(12);
  const otherLeader = { ...follow, scores: [30, 20, 40, 50] };
  expect(personality('opportunist', otherLeader, rng(1))).toBe(0);
  expect(personality('saboteur', otherLeader, rng(1))).toBe(12);
});

test('beginner wastes trump under a Wizard and wildcard sometimes samples a legal move', () => {
  const beaten = { ...lead, round: 5, leader: 3, table: [W], hand: [2, 12, 20] };
  expect(personality('beginner', beaten, rng(1))).toBe(20);
  expect(decide('advanced', beaten, rng(1))).toBe(2);
  expect(personality('wildcard', bid, () => 0)).toBe(0);
  expect(personality('wildcard', bid, () => 0.25)).toBe(2);
});

test('chameleon switches styles as the public round advances', () => {
  expect(personality('chameleon', bid, rng(1))).toBe(3);
  const four = { ...lead, round: 4, hand: [3, 20, 21, W] };
  const seven = { ...bid, round: 7, hand: [W] };
  const ten = { ...follow, round: 10, hand: [0, 12, 20, 35] };
  expect(personality('chameleon', four, rng(1))).toBe(3);
  expect(personality('chameleon', seven, rng(1))).toBe(0);
  expect(personality('chameleon', ten, rng(1))).toBe(12);
});
