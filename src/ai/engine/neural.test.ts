import { expect, it } from 'vitest';
import { qValues } from './dqn';
import network from './dqn-network.json' with { type: 'json' };
import leagueDqn from './league-dqn.json' with { type: 'json' };
import leaguePpo from './league-ppo.json' with { type: 'json' };
import { decide } from './index';
import actor from './ppo-actor.json' with { type: 'json' };
import { ACTION, CONTEXT, INPUT, choices, encode } from './features';
import { HIDDEN, logits } from './ppo';
import { J, W, type View } from './rules';

const view: View = {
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

it('masks illegal plays, collapses duplicates and supports all bids and trump choices', () => {
  expect(choices(view)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  expect(choices({ ...view, phase: 'trump', up: W, trump: -1 })).toEqual([0, 1, 2, 3]);
  expect(
    choices({ ...view, phase: 'play', hand: [0, 13, 25, J, W, W], table: [J, 15, W] }),
  ).toEqual([13, 25, J, W]);
});

const phases: View[] = [
  view,
  { ...view, phase: 'trump', up: W, trump: -1 },
  { ...view, phase: 'play', table: [J, 18, 17], bids: [1, 1, 1, 1] },
];

it('uses finite trained PPO weights and the highest legal logit for each decision', () => {
  for (const v of phases) {
    const weights = actor[v.phase];
    expect(weights.length).toBe((CONTEXT + ACTION + 2) * HIDDEN);
    expect(weights.every(Number.isFinite)).toBe(true);
    const moves = choices(v);
    const x = new Float32Array(INPUT);
    encode(v, moves, x);
    const y = logits(weights, x, moves.length);
    expect(y.every(Number.isFinite)).toBe(true);
    expect(Math.max(...y)).toBeGreaterThan(Math.min(...y));
    const choice = decide('ppo', v, () => {
      throw new Error('PPO should not sample deals');
    });
    expect(choice).toBe(moves[y.indexOf(Math.max(...y))]);
  }
});

it('matches the released PyTorch Q-values and takes the highest legal value', () => {
  const reference = {
    bid: [0.194954, 0.683841, 0.606108, 0.10944, -0.393717, -0.766903, -1.073379, -1.383657],
    trump: [0.686872, 0.593923, 0.642827, 0.596025],
    play: [0.462232, 0.479712, 0.41542, 0.076708],
  };
  for (const v of phases) {
    const moves = choices(v);
    const x = new Float32Array(INPUT);
    encode(v, moves, x);
    const values = qValues(network[v.phase], x, moves.length);
    const expected = reference[v.phase];
    expect(values.length).toBe(expected.length);
    expected.forEach((q, i) => expect(values[i]).toBeCloseTo(q, 5));
    const choice = decide('dqn', v, () => {
      throw new Error('Evaluation cannot explore');
    });
    expect(choice).toBe(moves[expected.indexOf(Math.max(...expected))]);
  }
});

it('each hybrid uses its own network to choose a suit when a Wizard turns up', () => {
  const trump = phases[1];
  const noSampling = () => {
    throw new Error('Unexpected random deal');
  };
  expect(decide('hybrid-ppo', trump, noSampling)).toBe(decide('ppo', trump, noSampling));
  expect(decide('hybrid-dqn', trump, noSampling)).toBe(decide('dqn', trump, noSampling));
});

it('each league hybrid uses its matching league checkpoint when choosing trump', () => {
  const noSampling = () => {
    throw new Error('Unexpected random deal');
  };
  const trump = { ...phases[1], round: 11, hand: [3, 5, 19, 44, J] };
  expect(decide('hybrid-ppo', trump, noSampling)).toBe(2);
  expect(decide('hybrid-dqn', trump, noSampling)).toBe(1);
  expect(decide('league-ppo', trump, noSampling)).toBe(1);
  expect(decide('league-dqn', trump, noSampling)).toBe(0);
  expect(decide('league-hybrid-ppo', trump, noSampling)).toBe(decide('league-ppo', trump, noSampling));
  expect(decide('league-hybrid-dqn', trump, noSampling)).toBe(decide('league-dqn', trump, noSampling));
});

it('uses the fine-tuned weights for every phase without search or exploration', () => {
  const noSampling = () => {
    throw new Error('League players should use only the trained network');
  };
  for (const v of phases) {
    const moves = choices(v);
    const x = new Float32Array(INPUT);
    encode(v, moves, x);
    for (const [id, model, original, predict] of [
      ['league-ppo', leaguePpo, actor, logits],
      ['league-dqn', leagueDqn, network, qValues],
    ] as const) {
      const weights = model[v.phase];
      expect(weights).toHaveLength(original[v.phase].length);
      expect(weights.every(Number.isFinite)).toBe(true);
      expect(weights).not.toEqual(original[v.phase]);
      const values = predict(weights, x, moves.length);
      expect(decide(id, v, noSampling)).toBe(moves[values.indexOf(Math.max(...values))]);
    }
  }
});

it('learned new bidding decisions against the league and keeps the originals selectable', () => {
  const bid: View = {
    seat: 0,
    leader: 0,
    phase: 'bid',
    up: J,
    trump: -1,
    hand: [1, 15, 27, 39, W],
    bids: [],
    table: [],
    history: [],
    won: [0, 0, 0, 0],
  };
  const noSampling = () => {
    throw new Error('Cannot sample deals');
  };
  expect(decide('ppo', bid, noSampling)).toBe(1);
  expect(decide('league-ppo', bid, noSampling)).toBe(2);
  const second = { ...bid, hand: [3, 7, 8, 24, J] };
  expect(decide('dqn', second, noSampling)).toBe(1);
  expect(decide('league-dqn', second, noSampling)).toBe(0);
});
