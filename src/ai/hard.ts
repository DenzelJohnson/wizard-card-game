import { activeModel } from '../game/opponents';
import type { GameState } from '../game/types';
import type { Random } from './engine/rules';
import { adviceRandom } from './advisor';
import { topHardModel } from './catalog';
import { modelAction } from './modelAction';
export { privateView } from './modelAction';

export function chooseHardAction(state: GameState, random?: Random) {
  const playerId = state.activePlayerId;
  const model = activeModel(state);
  if (
    state.difficulty !== 'hard' ||
    !model ||
    !playerId ||
    playerId === 'human' ||
    !['choose-trump', 'bidding', 'playing'].includes(state.phase)
  )
    return null;
  const action = modelAction(state, model, random);
  return { action, rng: state.rng };
}

export function canShowHint(state: GameState) {
  return (
    state.difficulty === 'hard' &&
    !!(state.opponentModels ?? state.hardModel) &&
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
  return modelAction(state, topHardModel,
    adviceRandom(state.round, state.completedTricks.length, state.currentTrick.length));
}
