import { expect, it } from 'vitest';

import { topHardModel } from '../ai/catalog';
import { privateView } from '../ai/modelAction';
import { loadGame, saveGame } from '../storage/save';
import { replayDecision, reviewRounds } from './roundReview';
import { createMatch, legalActions, reduceGame } from './state';
import type { GameState } from './types';

function advance(state: GameState, retainRoundReview = true): GameState {
  const action = legalActions(state)[0];
  return reduceGame(state, action.type === 'ACKNOWLEDGE_TRICK' ? { ...action, retainRoundReview } : action);
}

it('rebuilds the original advisor observation for every saved decision with any Hard opponents', () => {
  let state = createMatch(56, 'hard', { ember: 'council-t', rowan: 'council-t', mira: 'council-t' });
  const original: GameState[] = [];
  while (state.round <= 3) {
    if (state.activePlayerId === 'human' && ['choose-trump', 'bidding', 'playing'].includes(state.phase)) {
      original.push(state);
    }
    state = advance(state);
  }

  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
  expect(saveGame(storage, state).ok).toBe(true);
  const loaded = loadGame(storage);
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw Error('Saved Hard match did not resume');

  const rounds = reviewRounds(loaded.state);
  expect(rounds.map(({ tricks }) => tricks.length)).toEqual([7, 6, 5]);
  expect(rounds[0].decisions[0].kind).toBe('trump');
  const replayed = rounds.flatMap((round) => round.decisions.map((decision) => {
    const position = replayDecision(loaded.state, round, decision);
    expect(position).toBeDefined();
    return privateView(position!, topHardModel);
  }));
  expect(replayed).toEqual(original.map((position) => privateView(position, topHardModel)));
});

it('keeps an unfinished trick and secret bids private up to the selected position', () => {
  let state = createMatch(56, 'hard');
  while (!(state.round === 2 && state.phase === 'bidding' && state.activePlayerId === 'human')) state = advance(state);
  expect(state.bids.length).toBeGreaterThan(0);

  const beforeBid = state;
  state = advance(state);
  let round = reviewRounds(state).at(-1)!;
  const bid = round.decisions.find(({ kind }) => kind === 'bid')!;
  expect(round.bids).toEqual([{ playerId: 'human', bid: 0 }]);
  expect(privateView(replayDecision(state, round, bid)!, topHardModel)).toEqual(privateView(beforeBid, topHardModel));

  while (!(state.phase === 'playing' && state.activePlayerId === 'human')) state = advance(state);
  const beforePlay = state;
  state = advance(state);
  round = reviewRounds(state).at(-1)!;
  const play = round.decisions.find(({ kind }) => kind === 'play')!;
  expect(round.tricks[0].plays).toEqual(state.currentTrick);
  expect(privateView(replayDecision(state, round, play)!, topHardModel)).toEqual(privateView(beforePlay, topHardModel));
});
