import { activeModel, needsTrickHistory } from '../game/opponents';
import { decide, type Model } from './engine';
import { J, W, NO_UP_CARD, rng, type Random, type View } from './engine/rules';
import { handSize, MAX_ROUNDS } from '../game/format';
import {
  PLAYER_IDS,
  SUITS,
  type Card,
  type CompletedTrick,
  type GameAction,
  type GameState,
  type PlayerId,
} from '../game/types';

export const encodeModelCard = (c: Card) =>
  c.kind === 'wizard' ? W : c.kind === 'jester' ? J : SUITS.indexOf(c.suit) * 13 + c.rank - 2;

const encodeTrick = (trick: CompletedTrick) => ({
  leader: PLAYER_IDS.indexOf(trick.plays[0].playerId),
  cards: trick.plays.map((p) => encodeModelCard(p.card)),
});

export function privateView(state: GameState, model = activeModel(state)): View {
  const id = state.activePlayerId;
  if (!id || (!state.revealedUpCard && handSize(state) !== MAX_ROUNDS)) {
    throw new Error('Missing model decision');
  }
  const phase =
    state.phase === 'choose-trump' ? 'trump' : state.phase === 'bidding' ? 'bid' : 'play';
  const ascent = model === 'cell-2' || model === 'cell-3' || model === 'cell-8';
  return {
    phase,
    ...(model === 'cell-1' || model === 'opponent-adaptive' || model === 'move-selector' || model === 'darwin-2' || needsTrickHistory(model)
      ? {
          results: state.roundScores.map(({ players, completedTricks, trump }) => ({
            ...(ascent ? {
              scores: PLAYER_IDS.map((id) => {
                const player = players.find((p) => p.playerId === id)!;
                return player.cumulative - player.delta;
              }),
            } : {}),
            ...(needsTrickHistory(model) && completedTricks
              ? { plays: completedTricks.map(encodeTrick), trump: trump === null ? -1 : SUITS.indexOf(trump) }
              : {}),
            bids: PLAYER_IDS.map((s) => players.find((p) => p.playerId === s)!.bid),
            won: PLAYER_IDS.map((s) => players.find((p) => p.playerId === s)!.tricks),
          })),
        }
      : {}),
    seat: PLAYER_IDS.indexOf(id),
    round: state.round,
    scores: PLAYER_IDS.map((s) => state.scores[s]),
    hand: state.hands[id].map(encodeModelCard).sort((a, b) => a - b),
    up: state.revealedUpCard ? encodeModelCard(state.revealedUpCard) : NO_UP_CARD,
    trump: state.trump === null ? -1 : SUITS.indexOf(state.trump),
    leader:
      phase === 'play'
        ? PLAYER_IDS.indexOf(state.currentTrick[0]?.playerId ?? id)
        : (PLAYER_IDS.indexOf(state.dealerId) + 1) % 4,
    table: state.currentTrick.map((p) => encodeModelCard(p.card)),
    bids:
      phase === 'play' ? PLAYER_IDS.map((s) => state.bids.find((b) => b.playerId === s)!.bid) : [],
    won: PLAYER_IDS.map((s) => state.tricksWon[s]),
    history: state.completedTricks.map(encodeTrick),
  };
}

type Decision = Extract<GameAction, { playerId: PlayerId }>;

// Search noise stays independent of the deck, including after a saved game resumes.
export function modelAction(
  state: GameState,
  model: Model,
  random: Random = rng(Math.floor(Math.random() * 2 ** 32)),
): Decision {
  const view = privateView(state, model);
  const playerId = PLAYER_IDS[view.seat];
  const choice = decide(model, view, random);
  let action: Decision;
  if (view.phase === 'trump') action = { type: 'CHOOSE_TRUMP', playerId, suit: SUITS[choice] };
  else if (view.phase === 'bid') action = { type: 'PLACE_BID', playerId, bid: choice };
  else
    action = {
      type: 'PLAY_CARD',
      playerId,
      cardId: state.hands[playerId].find((c) => encodeModelCard(c) === choice)!.id,
    };
  return action;
}
