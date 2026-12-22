import { describe, expect, it } from 'vitest';
import { hardHint } from '../ai/hard';
import { J, W } from '../ai/engine/rules';
import { createMatch, legalActions, reduceGame } from '../game/state';
import { PLAYER_IDS, SUITS, type Card } from '../game/types';
import { advise } from './advice';
import { addCard, editMatch, finishRound, newMatch, setUpCard, table, validMatch } from './game';

const start = () => newMatch(['A', 'B', 'C', 'D'], 0);
const code = (c: Card) =>
  c.kind === 'suited' ? SUITS.indexOf(c.suit) * 13 + c.rank - 2 : c.kind === 'wizard' ? W : J;

describe('live observations', () => {
  it('agrees with solo Hard hints across all 13 rounds with the same public history', () => {
    let state = createMatch(13, 'hard', 'council-t');
    let m = newMatch([...PLAYER_IDS], PLAYER_IDS.indexOf(state.dealerId));
    let plays = 0;
    while (state.phase !== 'match-result') {
      const actions = legalActions(state);
      const action = actions[Math.floor(actions.length / 2)];
      if (action.type === 'DEAL_ROUND') {
        state = reduceGame(state, action);
        expect(table(m).dealer).toBe(PLAYER_IDS.indexOf(state.dealerId));
        for (const c of state.hands.human) m = addCard(m, 'hand', code(c))!;
        m = addCard(m, 'up', code(state.revealedUpCard!))!;
        continue;
      }
      if (action.type === 'CHOOSE_TRUMP') m = { ...m, trump: SUITS.indexOf(action.suit) };
      if (action.type === 'PLACE_BID') {
        if (action.playerId === 'human') {
          const bid = advise(m)!;
          expect(bid.phase).toBe('bid');
          expect(hardHint(state)).toMatchObject({ type: 'PLACE_BID', bid: bid.choice });
          expect(bid.choice).toBeGreaterThanOrEqual(0);
          expect(bid.choice).toBeLessThanOrEqual(table(m).size);
        }
        m.bids[PLAYER_IDS.indexOf(action.playerId)] = action.bid;
      }
      if (action.type === 'PLAY_CARD') {
        m = { ...m, playing: true };
        expect(table(m).turn).toBe(PLAYER_IDS.indexOf(action.playerId));
        if (action.playerId === 'human') {
          const advice = advise(m)!;
          expect(advice.phase).toBe('play');
          const hint = hardHint(state);
          if (hint?.type !== 'PLAY_CARD') throw Error('Expected a card hint');
          expect(advice.choice).toBe(code(state.hands.human.find((card) => card.id === hint.cardId)!));
          expect(table(m).options).toContain(advice.choice);
          plays++;
        }
        const card = state.hands[action.playerId].find((c) => c.id === action.cardId)!;
        m = addCard(m, 'play', code(card))!;
      }
      if (action.type === 'ACKNOWLEDGE_TRICK') {
        expect(table(m).won).toEqual(PLAYER_IDS.map((id) => state.tricksWon[id]));
      }
      if (action.type === 'ACKNOWLEDGE_ROUND') {
        expect(table(m).totals).toEqual(PLAYER_IDS.map((id) => state.scores[id]));
        m = finishRound(m);
      }
      expect(validMatch(m)).toBe(true);
      // Mirror the solo game's retained review history even when the opponent
      // model itself has no use for completed tricks.
      state = reduceGame(state, action.type === 'ACKNOWLEDGE_TRICK' ? { ...action, retainRoundReview: true } : action);
    }
    expect(plays).toBe(55);
    expect(m.round).toBe(13);
    expect(table(m).totals).toEqual(PLAYER_IDS.map((id) => state.scores[id]));
  }, 30_000);

  it('keeps estimated hand cards, bids and intervening plays out of the game', () => {
    const m = { ...start(), hand: [W, 12] };
    expect(advise(m)).toBeNull();
    const guess = advise(m, true)!;
    expect(guess.assumptions).toEqual(['missing hand cards', 'face-up card']);
    expect(m.hand).toEqual([W, 12]);
    expect(m.up).toBeNull();
    const playing = {
      ...setUpCard(m, J),
      hand: [W, 12, 22, 4, 7, 39, 15],
      playing: true,
      plays: [0],
    };
    expect(advise(playing)).toBeNull();
    const play = advise(playing, true)!;
    expect(play.assumptions).toEqual(['unrecorded bids', 'plays before your turn']);
    expect([W, 12, 4, 7]).toContain(play.choice);
    expect(playing.plays).toEqual([0]);
    expect(playing.bids).toEqual([null, null, null, null]);
  });

  it('handles duplicate specials, trick leadership, score correction and rewind', () => {
    const m = {
      ...setUpCard(editMatch(start(), 7, [10, 0, 0, 20]), J),
      hand: [W],
      playing: true,
      bids: [0, 0, 0, 1],
    };
    expect(addCard(m, 'play', J)).not.toBeNull();
    const played = { ...m, plays: [W, W, W, W] };
    expect(table(played).won).toEqual([0, 0, 0, 1]);
    expect(table(played).totals).toEqual([30, 20, 20, 50]);
    const corrected = editMatch(played, 7, [20, 10, 0, 20]);
    expect(table(corrected).totals).toEqual([40, 30, 20, 50]);
    const next = finishRound(corrected);
    expect(next.results[0].plays).toEqual([{ leader: 3, cards: [W, W, W, W] }]);
    expect(validMatch(next)).toBe(true);
    expect(validMatch({ ...next, results: [{ ...next.results[0], plays: [] }] })).toBe(false);
    expect(validMatch({ ...next, hand: [1, 1] })).toBe(false);
    expect(editMatch(next, 7, [0, 0, 0, 0]).results).toEqual([]);
    expect(addCard({ ...m, up: W, trump: 1, plays: [W, W, W] }, 'play', W)).toBeNull();
  });
});
