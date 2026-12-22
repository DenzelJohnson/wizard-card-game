import { afterEach, expect, it, vi } from 'vitest';
import { assertEssentialGameState } from '../game/invariants';
import { createMatch, legalActions, reduceGame } from '../game/state';
import { loadGame, saveGame, SAVE_KEY } from '../storage/save';
import { mediumModels } from './catalog';
import { pool, rng } from './engine/rules';
import { hardHint } from './hard';
import { chooseMediumAction } from './medium';
import { modelAction, privateView } from './modelAction';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem(SAVE_KEY);
});

it.each(mediumModels)('plays and resumes %s as Medium on both schedules', (model) => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  for (const format of ['seven', 'classic'] as const) {
    let state = createMatch(56, 'medium', model, format);
    const rounds = format === 'classic' ? 15 : 13;
    expect(state.mediumModel).toBe(model);
    for (let step = 0; step < 800 && state.phase !== 'match-result'; step++) {
      const legal = legalActions(state);
      const choice = chooseMediumAction(state);
      expect(hardHint(state)).toBeNull();
      if (state.activePlayerId && state.activePlayerId !== 'human' &&
          ['choose-trump', 'bidding', 'playing'].includes(state.phase)) {
        expect(choice?.rng).toEqual(state.rng);
        if (model !== 'classic-medium') {
          expect(choice?.action).toEqual(modelAction(state, model, rng(0x80000000)));
        }
      } else {
        expect(choice).toBeNull();
      }
      const action = choice?.action ?? legal[0];
      expect(legal).toContainEqual(action);
      state = reduceGame(state, action);
      assertEssentialGameState(state, true);
      if (action.type === 'DEAL_ROUND') {
        expect(saveGame(localStorage, state).ok).toBe(true);
        const saved = loadGame(localStorage);
        expect(saved).toEqual({ ok: true, state });
        if (saved.ok) state = saved.state;
        if (state.round === 15) {
          expect(state.revealedUpCard).toBeNull();
          expect(pool(privateView(state))).toHaveLength(45);
        }
      }
    }
    expect(state.phase).toBe('match-result');
    expect(state.roundScores).toHaveLength(rounds);
  }
}, 30_000);

it('rejects other modes and unknown IDs in the Medium save field', () => {
  for (const mediumModel of ['math', 'random', 'unknown', null]) {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createMatch(56, 'medium'), mediumModel }));
    expect(loadGame(localStorage)).toEqual({ ok: false, reason: 'invalid' });
  }
});
