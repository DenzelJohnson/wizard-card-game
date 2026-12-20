import { describe, expect, it } from 'vitest';
import { ensemble } from '../../../research/ensemble.ts';
import { strategy, opponentStrength } from './adaptive.ts';
import { decide } from './index.ts';
import { rng, type View } from './rules.ts';
import { privateView } from '../modelAction.ts';
import { createMatch, legalActions, reduceGame } from '../../game/state.ts';
import { PLAYER_IDS } from '../../game/types.ts';

const precise = [
  { bids: [1, 2, 2, 2], won: [1, 2, 2, 2] },
  { bids: [0, 2, 2, 2], won: [0, 2, 2, 2] },
];
const misses = precise.map((h) => ({ ...h, bids: [1, 0, 0, 0] }));
const position: View = {
  seat: 0,
  round: 3,
  phase: 'bid',
  scores: [0, 0, 0, 0],
  leader: 1,
  hand: [3, 10, 14, 24, 47],
  up: 32,
  trump: 2,
  bids: [],
  won: [0, 0, 0, 0],
  history: [],
  table: [],
};

describe('Phase 7', () => {
  it('uses the same ensemble as the tournament on every type of decision', () => {
    for (const phase of ['trump', 'bid', 'play'] as const) {
      const v = {
        ...position,
        phase,
        bids: phase === 'play' ? [1, 1, 1, 2] : [],
        up: phase === 'trump' ? 53 : 32,
        trump: phase === 'trump' ? -1 : 2,
      };
      expect(decide('ensemble', v, rng(3))).toEqual(ensemble(v, rng(3)));
    }
  });
  it('makes a different bid on the same deal when the opponents change', () => {
    const v1 = { ...position, results: precise },
      v2 = { ...position, results: misses };
    expect(strategy(v1)).toBe('ensemble');
    expect(strategy(v2)).toBe('league-hybrid-dqn');
    const choose = (v: View) => decide('opponent-adaptive', v, rng(2), 16);
    expect(choose(v1)).toBe(decide('ensemble', v1, rng(2), 16));
    expect(choose(v2)).toBe(decide('league-hybrid-dqn', v2, rng(2), 16));
    expect(choose(v1)).not.toBe(choose(v2));
    expect(opponentStrength(precise, 1)).toBeGreaterThan(opponentStrength(misses, 1));
  });
  it('starts fresh, ignores its own history and excludes unfinished rounds', () => {
    expect(strategy({ ...position, results: misses })).toBe('league-hybrid-dqn');
    expect(strategy({ ...position, round: 1, results: misses })).toBe('ensemble');
    expect(strategy({ ...position, results: [...precise, ...misses] })).toBe('ensemble');
    const changed = precise.map((r) => ({ ...r, bids: [5, ...r.bids.slice(1)] }));
    expect(strategy({ ...position, results: changed })).toBe(
      strategy({ ...position, results: precise }),
    );
  });
  it('uses only completed public bids and tricks in seat order after resuming', () => {
    let state = reduceGame(createMatch(4, 'hard', 'opponent-adaptive'), { type: 'DEAL_ROUND' });
    while (state.round < 2 || state.phase !== 'bidding' || !state.bids.length) {
      state = reduceGame(state, legalActions(state)[0]);
    }
    const view = privateView(state);
    const bySeat = PLAYER_IDS.map((s) =>
      state.roundScores[0].players.find((p) => p.playerId === s)!,
    );
    expect(view.bids).toEqual([]);
    expect(view.results).toEqual([
      { bids: bySeat.map((p) => p.bid), won: bySeat.map((p) => p.tricks) },
    ]);
    const concealed = {
      ...state,
      bids: [],
      drawPile: [],
      rng: { value: 0 },
      roundScores: state.roundScores.map((r) => ({ ...r, players: [...r.players].reverse() })),
      hands: { ...state.hands, [state.activePlayerId === 'human' ? 'ember' : 'human']: [] },
    };
    expect(privateView(concealed)).toEqual(view);
  });
});
