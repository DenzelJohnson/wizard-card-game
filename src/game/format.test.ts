import { describe, expect, it } from 'vitest';
import { createMatch, legalActions, reduceGame } from './state';
import { assertEssentialGameState } from './invariants';
import { PLAYER_IDS, type Difficulty } from './types';
import { sealedBidState } from '../multiplayer/sealedBidding';
import { redactStateForSeat, type RoomMember } from '../multiplayer/model';
import { loadGame, SAVE_KEY, saveGame } from '../storage/save';

const standard = [7, 6, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6, 7];
const classic = Array.from({ length: 15 }, (_, i) => i + 1);

describe('round schedules', () => {
  it.each(['easy', 'medium', 'hard'] as const)(
    'starts %s with seven cards by default',
    (difficulty) => {
      const initial = createMatch(123, difficulty);
      expect(initial.roundFormat).toBe('seven');
      const dealt = reduceGame(initial, { type: 'DEAL_ROUND' });
      for (const seat of PLAYER_IDS) expect(dealt.hands[seat]).toHaveLength(7);
    },
  );

  it.each(['easy', 'medium', 'hard'] as const)(
    'limits the classic override for %s',
    (difficulty) => {
      const game = createMatch(123, difficulty, undefined, 'classic');
      expect(game.roundFormat).toBe(difficulty === 'hard' ? 'seven' : 'classic');
    },
  );

  it.each(['easy', 'medium'] as const)(
    'scores complete %s games with either schedule',
    (difficulty) => {
      for (const format of ['seven', 'classic'] as const) {
        const schedule = format === 'seven' ? standard : classic;
        let state = createMatch(256, difficulty, undefined, format);
        for (const [index, size] of schedule.entries()) {
          expect(state.round).toBe(index + 1);
          state = reduceGame(state, { type: 'DEAL_ROUND' });
          expect(state.hands.human).toHaveLength(size);
          expect(state.revealedUpCard === null).toBe(size === 15);
          if (state.phase === 'choose-trump') state = reduceGame(state, legalActions(state)[0]);
          expect(legalActions(state)).toHaveLength(size + 1);
          for (let step = 0; state.phase !== 'round-result' && step < 100; step++) {
            const actions = legalActions(state);
            const action = state.phase === 'bidding' ? actions[size] : actions[0];
            expect(action).toBeDefined();
            state = reduceGame(state, action);
            assertEssentialGameState(state, true);
          }
          expect(state.phase).toBe('round-result');
          expect(state.roundScores[index].players.every((p) => p.bid === size)).toBe(true);
          state = reduceGame(state, { type: 'ACKNOWLEDGE_ROUND' });
        }
        expect(state.phase).toBe('match-result');
        expect(state.roundScores).toHaveLength(schedule.length);
      }
    },
  );

  it.each(['easy', 'medium', 'hard'] as const)(
    'resumes old %s saves with the original schedule',
    (difficulty) => {
      const game = createMatch(180, difficulty, undefined, 'classic');
      const state = reduceGame(game, { type: 'DEAL_ROUND' });
      saveGame(localStorage, state);
      const old = JSON.parse(localStorage.getItem(SAVE_KEY)!);
      delete old.roundFormat;
      localStorage.setItem(SAVE_KEY, JSON.stringify(old));
      expect(loadGame(localStorage)).toEqual({ ok: true, state });
      expect(state.hands.human).toHaveLength(difficulty === 'hard' ? 7 : 1);
      localStorage.removeItem(SAVE_KEY);
    },
  );

  it('rejects unsupported save formats and classic Hard games', () => {
    for (const roundFormat of ['classic', 'unknown', null]) {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createMatch(22, 'hard'), roundFormat }));
      expect(loadGame(localStorage)).toMatchObject({ ok: false, reason: 'invalid' });
    }
  });
});

describe.each([2, 3, 4])('online games with %i humans', (count) => {
  const members: RoomMember[] = PLAYER_IDS.slice(0, count).map((seat_id) => ({
    seat_id,
    user_id: seat_id,
    display_name: seat_id,
    room_id: 'room',
    joined_at: 'now',
  }));
  it.each(['easy', 'medium'] as const)(
    'limits every %s bid to the actual hand size',
    (difficulty: Difficulty) => {
      let state = createMatch(187, difficulty);
      for (const [index, size] of standard.entries()) {
        state = reduceGame(state, { type: 'DEAL_ROUND' });
        if (state.phase === 'choose-trump') state = reduceGame(state, legalActions(state)[0]);
        expect(state.round).toBe(index + 1);
        const view = redactStateForSeat(state, 'ember', members);
        expect(view.roundFormat).toBe('seven');
        expect(view.hands.ember).toHaveLength(size);
        expect(view.hands.human).toHaveLength(0);
        const submit = (bid: number) =>
          members.map(({ seat_id }) => ({ type: 'PLACE_BID', playerId: seat_id, bid }) as const);
        expect(sealedBidState(state, submit(size + 1), members)).toBeNull();
        const revealed = sealedBidState(state, submit(size), members);
        expect(revealed?.phase).toBe('playing');
        expect(revealed?.bids).toHaveLength(4);
        expect(revealed?.bids.every((b) => b.bid >= 0 && b.bid <= size)).toBe(true);
        state = revealed!;
        for (let i = 0; i < size * 5; i++) state = reduceGame(state, legalActions(state)[0]);
        expect(state.phase).toBe('round-result');
        state = reduceGame(state, { type: 'ACKNOWLEDGE_ROUND' });
      }
      expect(state.phase).toBe('match-result');
    },
  );
});
