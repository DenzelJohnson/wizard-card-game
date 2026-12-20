import { expect, test } from 'vitest';
import { continuation } from './hand-replay.mjs';

const hands = [[13], [12], [4], [52]];
const v = {
  phase: 'trump',
  seat: 0,
  hand: hands[0],
  round: 7,
  scores: [30, 40, 0, 10],
  leader: 1,
  up: 53,
  trump: -1,
  table: [],
  bids: [],
  won: [0, 0, 0, 0],
  history: [],
};

test('changing trump changes who wins without exposing private cards or mutating the deal', () => {
  const original = structuredClone({ hands, v });
  for (const trump of [0, 1]) {
    const bidders = [];
    const [points] = continuation(v, hands, trump, (obs) => {
      expect(obs.phase).toBe('bid');
      expect(obs.trump).toBe(trump);
      expect(obs.hand).toEqual(hands[obs.seat]);
      expect(obs).not.toHaveProperty('hands');
      expect(obs.bids).toEqual([]);
      bidders.push(obs.seat);
      return 0;
    });
    expect(bidders).toEqual([0, 1, 2, 3]);
    expect(points).toBe(trump === 1 ? -10 : 20);
    expect({ hands, v }).toEqual(original);
  }
});

test('a counterfactual bid remains secret until the other three bids are made', () => {
  const bidding = { ...v, phase: 'bid', trump: 1 };
  const bidders = [];
  const [points] = continuation(bidding, hands, 1, (obs) => {
    bidders.push(obs.seat);
    expect(obs.bids).toEqual([]);
    return 0;
  });
  expect(bidders).toEqual([1, 2, 3]);
  expect(points).toBe(30);
});

test('the last trick of the match scores a shared win using the exact fraction', () => {
  // Seat 0 wins the trick with trump. At +30 it ties seat 1, who misses by one.
  const last = {
    ...v,
    round: 13,
    phase: 'play',
    scores: [0, 40, -20, -20],
    trump: 1,
    bids: [1, 0, 0, 0],
    won: [0, 1, 5, 0],
    table: [12, 4, 52],
  };
  const result = continuation(last, [[13], [], [], []], 13, () => {
    throw Error('No further decisions');
  });
  expect(result).toEqual([30, 50]);
});
