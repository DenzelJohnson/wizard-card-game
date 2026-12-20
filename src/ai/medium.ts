import { activeModel } from '../game/opponents';
import { modelAction } from './modelAction';
import { handSize } from '../game/format';
import { legalActions } from '../game/state';
import { strongestSuit, estimateMediumBid, pickMediumCard } from './mediumPolicy';
export { estimateMediumBid } from './mediumPolicy';
import { type GameAction, type GameState, type PlayerId, type RngState } from '../game/types';

const DEFAULT_COMPUTER_IDS: readonly PlayerId[] = ['ember', 'rowan', 'mira'];

export function chooseMediumAction(
  state: GameState,
  computerIds: readonly PlayerId[] = DEFAULT_COMPUTER_IDS,
): { readonly action: GameAction; readonly rng: RngState } | null {
  const playerId = state.activePlayerId;
  if (
    playerId === null ||
    !computerIds.includes(playerId) ||
    !['choose-trump', 'bidding', 'playing'].includes(state.phase)
  ) {
    return null;
  }

  const model = activeModel(state);
  if (model && model !== 'classic-medium') {
    return { action: modelAction(state, model), rng: state.rng };
  }

  const choices = legalActions(state);
  if (choices.length === 0) {
    return null;
  }

  let action: GameAction | undefined;
  if (state.phase === 'choose-trump') {
    const suit = strongestSuit(state.hands[playerId]);
    action = choices.find((choice) => choice.type === 'CHOOSE_TRUMP' && choice.suit === suit);
  } else if (state.phase === 'bidding') {
    const estimate = estimateMediumBid(state.hands[playerId], state.trump, handSize(state));
    action = choices
      .filter(
        (choice): choice is Extract<GameAction, { type: 'PLACE_BID' }> =>
          choice.type === 'PLACE_BID',
      )
      .sort(
        (left, right) =>
          Math.abs(left.bid - estimate) - Math.abs(right.bid - estimate) || left.bid - right.bid,
      )[0];
  } else {
    const bid = state.bids.find((record) => record.playerId === playerId)?.bid ?? 0;
    const legal = state.hands[playerId].filter((card) =>
      choices.some((choice) => choice.type === 'PLAY_CARD' && choice.cardId === card.id),
    );
    const selected = pickMediumCard(
      legal,
      state.currentTrick.map((play) => play.card),
      state.trump,
      state.tricksWon[playerId] < bid,
    );
    action = { type: 'PLAY_CARD', playerId, cardId: selected.id };
  }

  return action === undefined ? null : { action, rng: state.rng };
}
