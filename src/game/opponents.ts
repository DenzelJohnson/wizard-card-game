import { catalog, isHardModel, isMediumModel } from '../ai/catalog';
import type { Model } from '../ai/engine';
import { PLAYERS, PLAYER_IDS, type Difficulty, type GameState, type PlayerId } from './types';

export type OpponentId = Exclude<PlayerId, 'human'>;
export type OpponentModels = Readonly<Record<OpponentId, Model>>;
export type OpponentSelection = Model | OpponentModels;

export const opponents = PLAYERS.filter(
  (player): player is typeof player & { id: OpponentId } => player.id !== 'human',
);

export const opponentPositions = { ember: 'Left', rowan: 'Across', mira: 'Right' } as const;

// Number identical models in fixed seat order, independent of rank or viewer.
export function modelSeatName(id: PlayerId, models: Partial<Record<PlayerId, Model>>) {
  const model = models[id];
  if (!model) return undefined;
  const seats = PLAYER_IDS.filter((seat) => models[seat] === model);
  const name = catalog[model].name;
  return seats.length === 1 ? name : `${name} #${seats.indexOf(id) + 1}`;
}

export function isOpponentModels(value: unknown, difficulty: Difficulty): value is OpponentModels {
  if (!value || typeof value !== 'object' || difficulty === 'easy') return false;
  const models = value as Record<string, unknown>;
  return Object.keys(models).length === opponents.length && opponents.every(({ id }) => {
    const model = models[id];
    // Saved lineups can still contain Darwin after its removal from the menu.
    if (difficulty === 'hard') return typeof model === 'string' && (isHardModel(model) || model === 'move-selector');
    return isMediumModel(model);
  });
}

export function opponentSelection(state: GameState): OpponentSelection | undefined {
  return state.opponentModels ?? state.hardModel ?? state.mediumModel;
}

export function activeModel(state: GameState): Model | undefined {
  const id = state.activePlayerId;
  if (state.opponentModels && id && id !== 'human') return state.opponentModels[id];
  return state.hardModel ?? state.mediumModel;
}

export function needsTrickHistory(selection: unknown): boolean {
  const usesHistory = (model: unknown) =>
    model === 'amazo-2' || model === 'cell-2' || model === 'cell-3' || model === 'cell-8';
  return selection && typeof selection === 'object'
    ? Object.values(selection).some(usesHistory)
    : usesHistory(selection);
}
