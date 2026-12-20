import { expect, test } from 'vitest';
import { choices } from '../src/ai/engine/features.ts';
import { rng, type View } from '../src/ai/engine/rules.ts';
import { combinations, route, specialist, value } from './roles.ts';
import { roleInput } from './roleInput.ts';
import { roles } from '../reports/phase9-training.json' with { type: 'json' };

const phases = ['trump', 'bid', 'play'] as const;
const v: View = {
  seat: 0,
  leader: 1,
  phase: 'trump',
  hand: [1, 8, 22, 24, 53],
  trump: -1,
  up: 53,
  round: 3,
  scores: [40, 20, 50, 10],
  table: [],
  history: [],
  won: [0, 0, 0, 0],
  bids: [],
};

test('the three independent specialists match the frozen Python exports', () => {
  for (const phase of phases) {
    const { features, values } = roles[phase].holdout.parity;
    for (const [i, x] of features.entries()) expect(value(phase, x)).toBeCloseTo(values[i], 7);
  }
});

test('seven replacements and one isolated trump control use the intended players', () => {
  const plans = combinations.map((model) => phases.map((phase) => route(model, phase)));
  const s = 'specialist',
    h = 'league-hybrid-dqn',
    e = 'ensemble';
  expect(plans).toEqual([
    [s, h, e],
    [h, s, e],
    [h, h, s],
    [s, s, e],
    [s, h, s],
    [h, s, s],
    [s, s, s],
    [s, h, h],
  ]);
});

test('Hiruzen and Kabuto replace exactly one of the Council’s three decisions', () => {
  expect(phases.map((phase) => route('council-t', phase))).toEqual([
    'specialist', 'ensemble', 'ensemble',
  ]);
  expect(phases.map((phase) => route('council-b', phase))).toEqual([
    'ensemble', 'specialist', 'ensemble',
  ]);
});

test('all combinations keep bids private and only return legal options', () => {
  for (const phase of phases) {
    const view = {
      ...v,
      phase,
      trump: phase === 'trump' ? -1 : 2,
      table: phase === 'play' ? [3, 6, 7] : [],
      bids: phase === 'play' ? [0, 2, 0, 1] : [],
    };
    const hidden = {
      ...view,
      hands: [[53], [46], [17], [4]],
      stock: [25],
      bids: phase === 'play' ? view.bids : [5, 1, 1, 2],
    };
    expect(roleInput(view, rng(8))).toEqual(roleInput(hidden, rng(8)));
    expect(roleInput(view, rng(8)).moves).toEqual(choices(view));
    for (const model of [...combinations, 'council-t', 'council-b'] as const) {
      const action = specialist(model, view, rng(11));
      expect(choices(view)).toContain(action);
      expect(specialist(model, hidden, rng(11))).toBe(action);
    }
  }
});
