import { expect, test } from 'vitest';
import { J, W, type View } from '../src/ai/engine/rules.ts';
import { scout, SCOUT_NAMES, SCOUT_WIDTH, type ScoutResult } from './scout.ts';

const bid: View = {
  seat: 0,
  leader: 1,
  phase: 'bid',
  round: 1,
  up: 14,
  trump: 1,
  hand: [1, 11, 21, 22, 32, 47, W],
  bids: [],
  won: [0, 0, 0, 0],
  history: [],
  table: [],
};
const first = { bids: [1, 2, 1, 2], won: [1, 2, 0, 4] };
const second = { bids: [1, 4, 0, 1], won: [1, 4, 1, 0] };
const played: ScoutResult = {
  bids: [1, 2, 0, 0],
  won: [0, 2, 0, 2],
  trump: 0,
  plays: [
    { leader: 0, cards: [12, W, J, 7] },
    { leader: 1, cards: [13, 14, 5, 16] },
    { leader: 3, cards: [39, 40, 42, 41] },
    { leader: 1, cards: [J, 4, W, 9] },
  ],
};

function named(v: View) {
  const x = scout(v);
  expect(x).toHaveLength(SCOUT_WIDTH);
  expect(x.every((value) => Math.abs(value) <= 1)).toBe(true);
  return Object.fromEntries(SCOUT_NAMES.map((key, i) => [key, x[i]]));
}

test('three equal priors shrink small samples and separate misses in both directions', () => {
  expect(SCOUT_WIDTH).toBe(96);
  expect(new Set(SCOUT_NAMES).size).toBe(96);
  const x = scout(bid);
  expect(x.slice(0, 32)).toEqual(x.slice(32, 64));
  expect(x.slice(0, 32)).toEqual(x.slice(64));
  const start = named(bid);
  const one = named({ ...bid, round: 2, results: [first] });
  const two = named({ ...bid, round: 3, results: [first, second] });
  expect(start['+1.uncertainty']).toBe(1);
  expect(one['+1.uncertainty']).toBeGreaterThan(two['+1.uncertainty']);
  expect(one['+1.exact']).toBe(0.6);
  expect(two['+1.largeExact']).toBeCloseTo(4 / 6);
  expect(one['+2.overbid']).toBeGreaterThan(one['+2.underbid']);
  expect(one['+3.overbid']).toBeLessThan(one['+3.underbid']);
  expect(two['+2.zeroExact']).toBeLessThan(start['+2.zeroExact']);
  expect(two['+1.bidHalf']).toBeGreaterThan(two['+2.bidHalf']);
  expect(scout(bid)).toEqual(x);
});

test('score pressure uses the start of each hand, and changes retain the direction of time', () => {
  const results = [first, second];
  const v = { ...bid, round: 3, results };
  const x = named(v);
  expect(x['+1.bidAhead']).toBeGreaterThan(0.25);
  expect(x['+2.bidBehind']).toBeLessThan(0.25);
  expect(x['+1.scoreMargin']).toBeGreaterThan(0);
  const explicit = [first, { ...second, scores: [30, 40, -10, -20] }];
  expect(scout({ ...v, results: explicit, scores: [60, 100, -20, -30] })).toEqual(scout(v));
  const reverse = named({ ...v, results: [second, first] });
  expect(x['+1.bidShare']).toBeCloseTo(reverse['+1.bidShare']);
  expect(x['+1.bidChange']).toBeGreaterThan(0);
  expect(reverse['+1.bidChange']).toBeLessThan(0);
  const hit = { ...first, bids: first.won };
  expect(named({ ...v, results: [first, hit] })['+3.exactChange']).toBeGreaterThan(0);
});

test('observed expenditures and overtakes use each seat’s actual position and running quota', () => {
  const v = { ...bid, round: 2, results: [played] };
  const x = named(v);
  expect(x['+1.earlyWizard']).toBeGreaterThan(x['+1.lateWizard']);
  expect(x['+1.earlyJester']).toBeLessThan(x['+1.lateJester']);
  expect(x['+2.earlyTrump']).toBeLessThan(x['+2.lateTrump']);
  expect(x['+3.earlyTrump']).toBeGreaterThan(x['+3.lateTrump']);
  expect(x['+3.cut']).toBeCloseTo(3 / 5);
  expect(x['+1.overtakeChasing']).toBeCloseTo(4 / 6);
  const less = { ...played, bids: [1, 1, 0, 0] };
  const met = named({ ...v, results: [less] });
  expect(met['+1.overtakeChasing']).toBeCloseTo(3 / 5);
  expect(met['+1.overtakeMet']).toBeCloseTo(2 / 5);
  // Seat 2 took the lead on the second trick before seat 3 trumped it.
  expect(x['+2.overtakeMet']).toBeCloseTo(2 / 6);
  expect(x['+3.void1']).toBe(0); // Its previous void expired at the deal.
  const sheet = named({ ...v, results: [{ bids: played.bids, won: played.won }] });
  expect(sheet['+1.timingUncertainty']).toBe(1);
  expect(sheet['+1.exact']).toBe(x['+1.exact']);
  expect(x['+1.timingUncertainty']).toBeLessThan(1);
});

test('the live hand contributes only exposed cards and the final forced card is excluded from tactics', () => {
  const last: View = {
    ...bid,
    phase: 'play',
    seat: 0,
    hand: [9],
    bids: played.bids,
    won: [0, 2, 0, 1],
    trump: 0,
    up: 0,
    history: played.plays!.slice(0, 3),
    leader: 1,
    table: [J, 4, W],
  };
  const x = named(last);
  const settled = named({ ...bid, round: 2, results: [played] });
  expect(x['+3.void1']).toBe(1);
  expect(x['+3.lateWizard']).toBe(settled['+3.lateWizard']);
  expect(x['+3.overtakeMet']).toBeCloseTo(2 / 5);
  expect(x['+1.powerLead']).toBeCloseTo(1 / 5);
  expect(x['+1.uncertainty']).toBe(1);
  expect(scout(last)).toEqual(scout({ ...last, hand: [2] }));
});

test('current table respects Jester leads, Wizard leads, no trump and revealed bids', () => {
  const play: View = { ...bid, phase: 'play', bids: [0, 1, 2, 2], table: [J, 19, 3] };
  const x = named(play);
  expect(x['+1.void1']).toBe(0);
  expect(x['+3.void1']).toBe(1);
  expect(x['+3.voidTrump']).toBe(1);
  expect(x['+3.voidLed']).toBe(1);
  expect(x['+3.overtakeChasing']).toBeLessThan(0.5);
  expect(named({ ...play, table: [W, 19, 3] })['+3.void1']).toBe(0);
  const noTrump = named({ ...play, up: J, trump: -1 });
  expect(noTrump['+3.voidTrump']).toBe(0);
  expect(noTrump['+2.earlyTrump']).toBeCloseTo(13 / 60);
});

test('clockwise rotation preserves every feature and leaves the view unchanged', () => {
  const v: View = {
    ...bid,
    phase: 'play',
    round: 2,
    results: [played],
    bids: [0, 1, 2, 2],
    scores: [-10, 40, 20, -20],
    history: [{ leader: 0, cards: [1, W, 4, 5] }],
    hand: [11, 21, 22, 32, 47],
    table: [J, 19, 3],
    won: [0, 1, 0, 0],
  };
  const before = JSON.stringify(v);
  const rotate = (x: number[]) => [x[3], x[0], x[1], x[2]];
  const tricks = (plays: View['history']) =>
    plays.map(({ leader, cards }) => ({ leader: (leader + 1) % 4, cards }));
  const rotated: ScoutResult = {
    ...played,
    bids: rotate(played.bids),
    won: rotate(played.won),
    plays: tricks(played.plays!),
  };
  expect(
    scout({
      ...v,
      seat: 1,
      leader: 2,
      scores: rotate(v.scores!),
      history: tricks(v.history),
      bids: rotate(v.bids),
      won: rotate(v.won),
      results: [rotated],
    }),
  ).toEqual(scout(v));
  expect(JSON.stringify(v)).toBe(before);
});

test('no access to hidden holdings, identities, secret bids or future score sheets', () => {
  const forbidden = () => {
    throw Error('Read hidden information');
  };
  for (const phase of ['trump', 'bid', 'play'] as const) {
    const v = {
      ...bid,
      phase,
      round: 2,
      results: [played],
      bids: phase === 'play' ? [2, 2, 1, 1] : [],
    };
    const guarded = { ...v, results: [played, first, second] };
    Object.defineProperty(guarded.results, 1, { get: forbidden });
    for (const key of ['stock', 'hands', 'playerIds', 'models', 'seed']) {
      Object.defineProperty(guarded, key, { get: forbidden });
    }
    if (phase !== 'play') {
      for (const key of ['bids', 'history', 'table']) {
        Object.defineProperty(guarded, key, { get: forbidden });
      }
    }
    expect(scout(guarded)).toEqual(scout(v));
  }
  expect(scout({ ...bid, round: undefined, results: [played] })).toEqual(scout(bid));
});
