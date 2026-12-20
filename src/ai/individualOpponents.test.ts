import { afterEach, expect, it, vi } from 'vitest';
import { createMatch, legalActions, reduceGame } from '../game/state';
import { loadGame, saveGame, SAVE_KEY } from '../storage/save';
import { rng } from './engine/rules';
import { chooseHardAction, hardHint } from './hard';
import { chooseMediumAction } from './medium';
import { modelAction, privateView } from './modelAction';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem(SAVE_KEY);
});

const hard = { ember: 'council-b', rowan: 'amazo-2', mira: 'move-selector' } as const;
const medium = { ember: 'basic', rowan: 'classic-medium', mira: 'advanced' } as const;

it.each([
  ['hard', hard, 'seven'],
  ['medium', medium, 'classic'],
  ['medium', medium, 'seven'],
] as const)('uses each seat’s chosen %s policy throughout a match (%s, %s)', (mode, lineup, format) => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  let state = createMatch(56, mode, lineup, format);
  const seen = new Set<string>();
  for (let step = 0; step < 800 && state.phase !== 'match-result'; step++) {
    const legal = legalActions(state);
    const seat = state.activePlayerId;
    const choice = mode === 'hard' ? chooseHardAction(state, rng(42)) : chooseMediumAction(state);
    if (seat && ['choose-trump', 'bidding', 'playing'].includes(state.phase)) {
      if (seat === 'human') {
        expect(choice).toBeNull();
        if (mode === 'hard' && state.round === 1) expect(legal).toContainEqual(hardHint(state));
      } else {
        const model = lineup[seat];
        seen.add(seat);
        const expected = model === 'classic-medium'
          ? chooseMediumAction({ ...state, opponentModels: undefined, mediumModel: model })?.action
          : modelAction(state, model, rng(mode === 'hard' ? 42 : 0x80000000));
        expect(choice?.action).toEqual(expected);
        if (state.phase === 'bidding') expect(privateView(state).bids).toEqual([]);
        if (model === 'amazo-2' && state.round === 2) {
          expect(privateView(state).results?.[0]).toHaveProperty('plays.length', 7);
        }
      }
    }
    const action = choice?.action ?? legal[0];
    expect(legal).toContainEqual(action);
    state = reduceGame(state, action);
    if (state.phase === 'round-result') {
      expect(saveGame(localStorage, state).ok).toBe(true);
      const loaded = loadGame(localStorage);
      expect(loaded).toEqual({ ok: true, state });
      if (loaded.ok) state = loaded.state;
      expect(state.opponentModels).toEqual(lineup);
    }
  }
  expect(seen).toEqual(new Set(['ember', 'rowan', 'mira']));
  expect(state.phase).toBe('match-result');
});

it('rejects incomplete, conflicting or cross-difficulty opponent saves', () => {
  const state = createMatch(56, 'hard', hard);
  for (const invalid of [
    { opponentModels: { ember: 'ensemble' } },
    { opponentModels: { ...hard, human: 'ensemble' } },
    { opponentModels: { ...hard, mira: 'advanced' } },
    { opponentModels: { ...hard, mira: 'unknown' } },
    { hardModel: 'ensemble' },
    { difficulty: 'easy' },
    { difficulty: 'medium' },
  ]) {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...state, ...invalid }));
    expect(loadGame(localStorage)).toEqual({ ok: false, reason: 'invalid' });
  }
});
