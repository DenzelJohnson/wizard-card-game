import { isMediumModel } from '../ai/catalog';
import { chooseEasyAction } from '../ai/easy';
import { chooseMediumAction } from '../ai/medium';
import { modelAction } from '../ai/modelAction';
import type { GameState } from '../game/types';
import type { ComputerModel } from './types';

// The host supplies the policy for this turn only. Never persist one seat's
// model as the match-wide solo model, or expose a bid to another computer.
export function computerAction(state: GameState, model: ComputerModel) {
  if (!state.activePlayerId) return null;
  const seat = [state.activePlayerId];
  if (model === 'classic-easy') return chooseEasyAction(state, seat);
  if (isMediumModel(model)) return chooseMediumAction({ ...state, mediumModel: model }, seat);
  return { action: modelAction({ ...state, hardModel: model }, model), rng: state.rng };
}
