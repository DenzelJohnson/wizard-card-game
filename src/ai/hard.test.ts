import { expect, it } from 'vitest';
import { assertEssentialGameState } from '../game/invariants';
import { createMatch, legalActions, reduceGame } from '../game/state';
import { loadGame, saveGame } from '../storage/save';
import { models } from './engine';
import { rng } from './engine/rules';
import { chooseHardAction, privateView } from './hard';

it.each(models)('runs and restores a full 13-hand match with %s', (model) => {
  let state = createMatch(101, 'hard', model);
  const random = rng(28);
  const sizes: number[] = [];
  while (state.phase !== 'match-result') {
    const legal = legalActions(state);
    const action = chooseHardAction(state, random)?.action ?? legal[0];
    expect(legal).toContainEqual(action);
    state = reduceGame(state, action);
    assertEssentialGameState(state, true);
    if (action.type === 'DEAL_ROUND') {
      sizes.push(state.hands.human.length);
      expect(state.revealedUpCard).not.toBeNull();
    }
    if (state.phase === 'bidding') {
      expect(privateView(state).bids).toEqual([]);
      expect(legalActions(state)).toHaveLength(sizes.at(-1)! + 1);
    }
    if (state.phase !== 'match-result') {
      saveGame(localStorage, state);
      const loaded = loadGame(localStorage);
      expect(loaded.ok).toBe(true);
      if (loaded.ok) {
        expect(loaded.state.hardModel).toBe(model);
        state = loaded.state;
      }
    }
  }
  expect(sizes).toEqual([7, 6, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6, 7]);
  expect(state.roundScores).toHaveLength(13);
});
it('exposes no hidden bids, hands, draw pile or deal seed', () => {
  let s = reduceGame(createMatch(4, 'hard', 'math'), { type: 'DEAL_ROUND' });
  while (s.phase !== 'bidding' || !s.bids.length) s = reduceGame(s, legalActions(s)[0]);
  const view = privateView(s);
  expect(view.bids).toEqual([]);
  expect(
    privateView({
      ...s,
      drawPile: [],
      rng: { value: 123 },
      bids: [],
      hands: { ...s.hands, [s.activePlayerId === 'human' ? 'ember' : 'human']: [] },
    }),
  ).toEqual(view);
  expect(Object.keys(view).sort()).toEqual(
    [
      'seat',
      'scores',
      'round',
      'phase',
      'hand',
      'up',
      'trump',
      'leader',
      'table',
      'bids',
      'won',
      'history',
    ].sort(),
  );
});
it('rejects an unknown model ID in a save', () => {
  const state = createMatch(14, 'hard', 'math');
  localStorage.setItem(
    'wizard-card-game/save-v1',
    JSON.stringify({ ...state, hardModel: 'hybrid' }),
  );
  expect(loadGame(localStorage).ok).toBe(false);
});
