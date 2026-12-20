import { describe, it, expect } from 'vitest';
import { decide, models } from './index';
import { exactOne, exactLastTwo } from './exact';
import { winner, deck, rng, type View } from './rules';

const view: View = {
  seat: 0,
  leader: 0,
  phase: 'bid',
  hand: [27],
  up: 38,
  trump: 2,
  bids: [],
  won: [0, 0, 0, 0],
  table: [],
  history: [],
};

describe('hidden information policies', () => {
  it('uses exact physical multiplicities for each one-card seat and trump', () => {
    for (const [card, up, trump] of [
      [27, 38, 2],
      [52, 53, 1],
      [53, 52, -1],
      [12, 52, -1],
      [14, 50, 3],
    ]) {
      const rest = deck.slice();
      for (const c of [card, up]) rest.splice(rest.indexOf(c), 1);
      const wins = [0, 0, 0, 0];
      for (let a = 0; a < 58; a++)
        for (let b = 0; b < 58; b++)
          for (let c = 0; c < 58; c++) {
            if (a === b || a === c || b === c) continue;
            for (let pos = 0; pos < 4; pos++) {
              const cards = [rest[a], rest[b], rest[c]];
              cards.splice(pos, 0, card);
              if (winner(cards, trump) === pos) wins[pos]++;
            }
          }
      for (let pos = 0; pos < 4; pos++) {
        expect(exactOne({ ...view, seat: pos, hand: [card], up, trump })).toBeCloseTo(
          wins[pos] / (58 * 57 * 56),
          10,
        );
      }
    }
  });
  it('conditions a revealed dealer choice on the assumed trump policy', () => {
    const v = { ...view, hand: [31], up: 53 };
    expect(exactOne(v, 'match')).toBeLessThan(3 / 7);
    expect(exactOne(v)).toBeGreaterThan(3 / 7);
  });
  it('solves a last-seat two-card ending under card and void constraints', () => {
    const v: View = {
      ...view,
      phase: 'play',
      leader: 1,
      hand: [27, 52],
      table: [13, 14, 15],
      won: [0, 1, 0, 0],
      bids: [1, 1, 1, 1],
      history: [{ leader: 0, cards: [3, 31, 5, 7] }],
    };
    const rest = deck.slice();
    for (const c of [v.up, ...v.hand, ...v.table, ...v.history[0].cards])
      rest.splice(rest.indexOf(c), 1);
    let total = 0,
      points = 0;
    for (let a = 0; a < rest.length; a++)
      for (let b = 0; b < rest.length; b++)
        for (let c = 0; c < rest.length; c++) {
          if (a === b || a === c || b === c || rest[a] < 13) continue;
          total++;
          // Play jester, seat 3 wins and leads. The remaining trump needs to win.
          points += winner([rest[c], 27, rest[a], rest[b]], 2) === 1 ? 30 : -10;
        }
    expect(exactLastTwo(v, 52)).toBeCloseTo(points / total, 10);
    expect(decide('math', v, rng(5))).toBe(27);
  });
  it('distinguishes random actions from Classic Easy physical draws', () => {
    const v: View = {
      ...view,
      phase: 'play',
      hand: [27, 52, 52],
      bids: [1, 1, 1, 1],
    };
    expect(decide('random', v, () => 0.4)).toBe(27);
    expect(decide('classic-easy', v, () => 0.4)).toBe(52);
  });
  it('accounts for future bids being hidden and samples reproducibly', () => {
    const v: View = { ...view, round: 1, scores: [0, 0, 0, 0], hand: [0, 3, 6, 14, 30, 38, 52], up: 44, trump: 3 };
    for (const model of models) {
      const action = decide(model, v, rng(17));
      expect(action).toBe(decide(model, v, rng(17)));
      expect(action).toBeGreaterThanOrEqual(0);
      expect(action).toBeLessThanOrEqual(7);
    }
  });
});

describe('hybrid decisions', () => {
  const noSampling = () => {
    throw new Error('Unexpected random deal');
  };

  const hybrids = ['hybrid-ppo', 'hybrid-dqn', 'league-hybrid-ppo', 'league-hybrid-dqn'] as const;
  it.each(hybrids)('%s keeps exact and forced decisions', (id) => {
    const one = { ...view, hand: [31], up: 53 };
    expect(decide(id, one, noSampling)).toBe(0);
    const ending: View = {
      ...view,
      phase: 'play',
      leader: 1,
      hand: [27, 52],
      table: [13, 14, 15],
      bids: [1, 0, 1, 0],
    };
    expect(decide(id, ending, noSampling)).toBe(decide('math', ending, noSampling));
    expect(decide(id, { ...ending, hand: [18, 27] }, noSampling)).toBe(18);
  });

  it('can accept or overturn a learned bid on the same sampled deals', () => {
    const players = ['math', 'ppo', 'dqn', 'hybrid-ppo', 'hybrid-dqn'] as const;
    const bids = (hand: number[], up: number, trump: number) =>
      players.map((id) => decide(id, { ...view, hand, up, trump }, rng(92)));
    expect(bids([5, 13, 15, 24, 35], 1, 0)).toEqual([0, 1, 1, 1, 1]);
    expect(bids([1, 32, 40, 50, 51], 21, 1)).toEqual([0, 1, 1, 0, 0]);
    expect(bids([6, 14, 23, 51, 53], 53, 1)).toEqual([3, 3, 2, 3, 2]);
  });

  it('uses league preferences alongside the simulated bids', () => {
    const players = ['math', 'league-ppo', 'league-dqn', ...hybrids] as const;
    const bids = (hand: number[], up: number, trump: number) =>
      players.map((id) => decide(id, { ...view, hand, up, trump }, rng(92)));
    expect(bids([6, 7, 11, 12, 26], 52, -1)).toEqual([3, 1, 1, 1, 2, 2, 2]);
    expect(bids([5, 10, 24, 37, 39], 15, 1)).toEqual([2, 1, 1, 1, 2, 1, 1]);
  });

  it('can find distinct plays with the original and league weights on the same deals', () => {
    const v: View = {
      ...view,
      phase: 'play',
      hand: [13, 17, 18, 46, 51],
      up: 28,
      bids: [1, 1, 1, 1],
    };
    const players = ['math', 'ppo', 'dqn', 'hybrid-ppo', 'hybrid-dqn'] as const;
    expect(players.map((id) => decide(id, v, rng(92)))).toEqual([17, 51, 51, 18, 13]);
    const league = ['league-ppo', 'league-dqn', 'league-hybrid-ppo', 'league-hybrid-dqn'] as const;
    expect(league.map((id) => decide(id, v, rng(92)))).toEqual([51, 46, 13, 18]);
  });
});
