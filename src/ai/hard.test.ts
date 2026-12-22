import { expect, it } from 'vitest';
import { assertEssentialGameState } from '../game/invariants';
import { createMatch, legalActions, reduceGame } from '../game/state';
import { loadGame, saveGame } from '../storage/save';
import { cell } from '../../research/cell';
import { decide, models } from './engine';
import { SUITS } from '../game/types';
import { rng } from './engine/rules';
import { chooseHardAction, hardHint, privateView } from './hard';

// Frozen tournament choices from research/summit/index.mjs. In these three
// positions Isagi would choose 0, 2 and 50, so an accidental fallback fails.
it.each([
  { phase: 'trump', hand: [4, 8, 13, 19, 29, 52, 52], up: 53, expected: 1 },
  { phase: 'bid', hand: [7, 12, 15, 18, 29, 40, 53], up: 13, expected: 3 },
  { phase: 'play', hand: [14, 31, 37, 44, 47, 50, 52], up: 19, expected: 37 },
] as const)('matches the Katakuri tournament policy for $phase', ({ phase, hand, up, expected }) => {
  const choice = decide('cell-8', {
    phase, seat: 0, hand: [...hand], round: 1, up,
    leader: phase === 'trump' ? 1 : 0,
    trump: phase === 'trump' ? -1 : 1,
    bids: phase === 'play' ? [1, 1, 2, 1] : [],
    scores: [0, 0, 0, 0], won: [0, 0, 0, 0], table: [], history: [],
  }, () => 12345 / 2 ** 32);
  expect(choice).toBe(expected);
});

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
}, 30_000);
it('gives Amazo completed public plays while keeping the next round’s bids secret', () => {
  let state = createMatch(4, 'hard', 'amazo-2');
  while (state.round < 2 || state.phase !== 'bidding' || !state.bids.length) {
    state = reduceGame(state, legalActions(state)[0]);
  }
  const view = privateView(state);
  expect(view.bids).toEqual([]);
  expect(view.results).toHaveLength(1);
  expect(view.results?.[0]).toMatchObject({
    plays: Array.from({ length: 7 }, () => ({
      leader: expect.any(Number),
      cards: Array(4).fill(expect.any(Number)),
    })),
  });
  for (const model of ['cell-2', 'cell-3', 'cell-8'] as const) {
    const observer = privateView(state, model);
    expect(observer.bids).toEqual([]);
    expect(observer.results).toEqual([{ ...view.results![0], scores: [0, 0, 0, 0] }]);
  }
  expect(privateView(state, 'move-selector').results?.[0]).not.toHaveProperty('plays');
  expect(privateView(state, 'cell-1').results).toEqual(privateView(state, 'move-selector').results);
  expect(privateView(state, 'darwin-2').results).toEqual(privateView(state, 'move-selector').results);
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

it('advises the human through all three phases using only Meruem’s private view', () => {
  let state = createMatch(56, 'hard', 'random');
  const stages = new Set<string>();
  while (state.phase !== 'round-result') {
    const legal = legalActions(state);
    const hint = hardHint(state);
    if (
      state.activePlayerId === 'human' &&
      ['choose-trump', 'bidding', 'playing'].includes(state.phase)
    ) {
      stages.add(state.phase);
      expect(legal).toContainEqual(hint);
      const masked = {
        ...state,
        hardModel: 'ppo' as const,
        hands: { human: state.hands.human, ember: [], rowan: [], mira: [] },
        drawPile: [],
        rng: { value: 1 },
        bids: state.phase === 'bidding' ? [] : state.bids,
      };
      expect(hardHint(masked)).toEqual(hint);
      // Check the exact model choice independently of the UI and selected opponent.
      const view = privateView(state, 'cell-1');
      const seed = 0x48e135a9 + 16 * state.round + state.completedTricks.length;
      const expected = cell(view, Math.floor(rng(seed)() * 2 ** 32));
      if (hint?.type === 'CHOOSE_TRUMP') expect(hint.suit).toBe(SUITS[expected]);
      if (hint?.type === 'PLACE_BID') expect(hint.bid).toBe(expected);
      if (hint?.type === 'PLAY_CARD') {
        const card = state.hands.human.find((c) => c.id === hint.cardId)!;
        expect(privateView({ ...state, hands: { ...state.hands, human: [card] } }).hand).toEqual([
          expected,
        ]);
      }
    } else {
      expect(hint).toBeNull();
    }
    state = reduceGame(state, hint ?? legal[0]);
  }
  expect(stages).toEqual(new Set(['choose-trump', 'bidding', 'playing']));
  expect(hardHint(state)).toBeNull();
});
