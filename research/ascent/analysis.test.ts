import { describe, expect, it } from 'vitest';

import { createMatch, legalActions, reduceGame } from '../../src/game/state';
import { privateView } from '../../src/ai/modelAction';
import binary from './engine-analysis.wasm?url&inline';
import { ascent, evaluateIsagi, loadSimulator } from './runtime';

const analysis = () => loadSimulator(Uint8Array.from(
  atob(binary.slice(binary.indexOf(',') + 1)), (char) => char.charCodeAt(0),
));

describe('Isagi analysis engine', () => {
  it('reports each bid and lead score without changing the shipped Isagi choice', () => {
    const seed = 314159265;
    const simulator = analysis();
    let state = reduceGame(createMatch(1888, 'hard', 'cell-3'), { type: 'DEAL_ROUND' });
    const bid = privateView(state, 'cell-3');
    const bids = evaluateIsagi(bid, seed, 64, simulator);
    expect(bids.best).toBe(ascent(bid, seed, 64, 3));
    expect(bids.options).toHaveLength(8);
    expect(bids.options.find((option) => option.action === 2)?.score).toBeCloseTo(88.8425403977, 8);
    while (state.phase === 'bidding') {
      const value = state.activePlayerId === 'ember' || state.activePlayerId === 'rowan' ? 1 : 2;
      const action = legalActions(state).find((item) => item.type === 'PLACE_BID' && item.bid === value)!;
      state = reduceGame(state, action);
    }
    const play = privateView(state, 'cell-3');
    const cards = evaluateIsagi(play, seed, 64, simulator);
    expect(cards.best).toBe(ascent(play, seed, 64, 3));
    expect(cards.options).toHaveLength(7);
    const best = cards.options.find((option) => option.action === cards.best)!;
    expect(best.score).toBeCloseTo(91.3257814823, 8);
    expect(best.simulation?.pairedError).toBe(0);
    expect(best.simulation?.win).toBeCloseTo(0.3141173858, 8);
  });

  it('evaluates each trump suit and keeps the original recommendation', () => {
    const state = reduceGame(createMatch(56, 'hard', 'cell-3'), { type: 'DEAL_ROUND' });
    const view = privateView(state, 'cell-3');
    expect(view.phase).toBe('trump');
    const report = evaluateIsagi(view, 31, 64, analysis());
    expect(report.best).toBe(ascent(view, 31, 64, 3));
    expect(report.options.map(({ action }) => action)).toEqual([0, 1, 2, 3]);
    expect(report.options.every(({ score }) => Number.isFinite(score))).toBe(true);
  });
});
