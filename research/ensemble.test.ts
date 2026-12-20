import { expect, it } from 'vitest';
import { choices } from '../src/ai/engine/features.ts';
import { J, W, rng, type View } from '../src/ai/engine/rules.ts';
import { ensemble, proposalScores } from './ensemble.ts';
import { proposals } from './ensembleInput.ts';

const bid: View = {
  phase: 'bid',
  seat: 0,
  hand: [0, 12, 13, 14, 40, J, W],
  up: 39,
  trump: 3,
  leader: 1,
  table: [],
  history: [],
  bids: [],
  won: [0, 0, 0, 0],
  scores: [40, 80, 50, -10],
  round: 13,
};
const play: View = { ...bid, phase: 'play', leader: 0, bids: [2, 3, 1, 0] };
const fresh = () => rng(6550000);

it('always proposes a legal action without writing to the observation', () => {
  const trump: View = { ...bid, phase: 'trump', up: W, trump: -1 };
  for (const v of [bid, trump, play]) {
    const before = JSON.stringify(v);
    const move = ensemble(v, fresh(), 8);
    expect(choices(v)).toContain(move);
    expect(ensemble(v, fresh(), 8)).toBe(move);
    expect(JSON.stringify(v)).toBe(before);
  }
});

it('keeps secret bids and true holdings out of the gate and its experts', () => {
  const secret = Object.defineProperty({ ...bid, bids: [6, 5, 4, 3] }, 'hands', {
    get() {
      throw new Error('Hidden cards accessed');
    },
  });
  expect(proposals(secret, fresh(), 8)).toEqual(proposals(bid, fresh(), 8));
});

it('spends no search budget on a forced play', () => {
  const fail = () => {
    throw new Error('Unexpected draw');
  };
  expect(ensemble({ ...play, hand: [J, J] }, fail, 8)).toBe(J);
});

it('matches NumPy and changes its preference with visible context for the same expert support', () => {
  const a = proposals(bid, fresh(), 8);
  const b = proposals(play, fresh(), 8);
  if (!a.actions || !b.actions) throw new Error('Expected disagreement');
  expect(a.actions).toEqual([1, 2, 2, 1]);
  const scores = proposalScores(a.context, a.support);
  expect(scores[0]).toBeCloseTo(11.816147, 5);
  expect(scores[1]).toBeCloseTo(11.88175, 5);
  expect(ensemble(bid, fresh(), 8)).toBe(2);
  const other = proposalScores(b.context, a.support);
  expect(other[0]).toBeGreaterThan(other[1]);
});
