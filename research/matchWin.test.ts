import { expect, test } from 'vitest';
import { rng, type View } from '../src/ai/engine/rules.ts';
import guide from '../src/ai/engine/league-dqn.json' with { type: 'json' };
import { matchCredit, matchWin, outcome } from './matchWin.ts';

const view: View = {
  seat: 0,
  scores: [0, 0, -100, -100],
  round: 13,
  phase: 'play',
  hand: [1, 2],
  up: 15,
  trump: 1,
  leader: 0,
  table: [],
  history: [],
  bids: [1, 1, 0, 0],
  won: [0, 0, 0, 0],
};

test('scoreboard and shared match winners affect search even at equal own points', () => {
  expect(matchCredit([40, 40, 40, 0], 1, 13)).toBe(1 / 3);
  expect(matchCredit([40, 40, 40, 0], 3, 13)).toBe(0);
  expect(matchCredit([0, 0, 0, 0], 0, 1)).toBe(0.25);
  expect(matchCredit([20, 0, 0, 0], 0, 12)).toBeGreaterThan(matchCredit([20, 0, 0, 0], 0, 1));
  const value = outcome(view);
  expect(value(1, view.bids, [1, 0, 1, 0])).toBeGreaterThan(value(1, view.bids, [1, 1, 0, 0]));
});
test('seeded policies are deterministic and never write to a player view', () => {
  for (const phase of ['play', 'bid', 'trump'] as const) {
    const v = {
      ...view,
      phase,
      bids: phase === 'play' ? view.bids : [],
      up: phase === 'trump' ? 53 : 15,
      trump: phase === 'trump' ? -1 : 1,
    };
    const before = JSON.stringify(v);
    const decide = () => matchWin({ kind: 'dqn', weights: guide }, v, rng(762), 16);
    const action = decide();
    expect(action).toBe(decide());
    expect(phase === 'play' ? v.hand : phase === 'bid' ? [0, 1, 2] : [0, 1, 2, 3]).toContain(
      action,
    );
    expect(JSON.stringify(v)).toBe(before);
  }
});
