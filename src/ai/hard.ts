import { decide, type Model } from './engine';
import { J, W, rng, type Random, type View } from './engine/rules';
import {
  PLAYER_IDS,
  SUITS,
  type Card,
  type GameAction,
  type GameState,
  type PlayerId,
} from '../game/types';

const encode = (c: Card) =>
  c.kind === 'wizard' ? W : c.kind === 'jester' ? J : SUITS.indexOf(c.suit) * 13 + c.rank - 2;

export function privateView(state: GameState): View {
  const id = state.activePlayerId;
  if (!id || !state.revealedUpCard) throw new Error('Missing Hard decision');
  const phase =
    state.phase === 'choose-trump' ? 'trump' : state.phase === 'bidding' ? 'bid' : 'play';
  return {
    phase,
    seat: PLAYER_IDS.indexOf(id),
    round: state.round,
    scores: PLAYER_IDS.map((s) => state.scores[s]),
    hand: state.hands[id].map(encode).sort((a, b) => a - b),
    up: encode(state.revealedUpCard),
    trump: state.trump === null ? -1 : SUITS.indexOf(state.trump),
    leader:
      phase === 'play'
        ? PLAYER_IDS.indexOf(state.currentTrick[0]?.playerId ?? id)
        : (PLAYER_IDS.indexOf(state.dealerId) + 1) % 4,
    table: state.currentTrick.map((p) => encode(p.card)),
    bids:
      phase === 'play' ? PLAYER_IDS.map((s) => state.bids.find((b) => b.playerId === s)!.bid) : [],
    won: PLAYER_IDS.map((s) => state.tricksWon[s]),
    history: state.completedTricks.map((t) => ({
      leader: PLAYER_IDS.indexOf(t.plays[0].playerId),
      cards: t.plays.map((p) => encode(p.card)),
    })),
  };
}

export function chooseHardAction(state: GameState, random?: Random) {
  const playerId = state.activePlayerId;
  if (
    !state.hardModel ||
    !playerId ||
    playerId === 'human' ||
    !['choose-trump', 'bidding', 'playing'].includes(state.phase)
  )
    return null;
  // Keep search noise independent of the deck, including after a saved game resumes.
  const action = decision(
    state,
    state.hardModel,
    random ?? rng(Math.floor(Math.random() * 2 ** 32)),
  );
  return { action, rng: state.rng };
}

export const HINT_MODEL = 'league-hybrid-dqn';

export function canShowHint(state: GameState) {
  return (
    state.difficulty === 'hard' &&
    !!state.hardModel &&
    state.activePlayerId === 'human' &&
    state.players.filter((p) => !p.isHuman).length === 3 &&
    state.players.some((p) => p.id === 'human' && p.isHuman) &&
    ['choose-trump', 'bidding', 'playing'].includes(state.phase) &&
    (state.phase !== 'bidding' || !state.bids.some((b) => b.playerId === 'human'))
  );
}

export function hardHint(state: GameState) {
  if (!canShowHint(state)) return null;
  // Reopening the same hint is stable and never advances either the deal
  // stream or the random stream used for computer decisions.
  const seed = 0x48e135a9 + 16 * state.round + state.completedTricks.length;
  return decision(state, HINT_MODEL, rng(seed));
}

type Decision = Extract<GameAction, { playerId: PlayerId }>;

function decision(state: GameState, model: Model, random: Random): Decision {
  const view = privateView(state);
  const playerId = PLAYER_IDS[view.seat];
  const choice = decide(model, view, random);
  let action: Decision;
  if (view.phase === 'trump') action = { type: 'CHOOSE_TRUMP', playerId, suit: SUITS[choice] };
  else if (view.phase === 'bid') action = { type: 'PLACE_BID', playerId, bid: choice };
  else
    action = {
      type: 'PLAY_CARD',
      playerId,
      cardId: state.hands[playerId].find((c) => encode(c) === choice)!.id,
    };
  return action;
}
