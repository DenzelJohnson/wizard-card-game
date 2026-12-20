import { modelSeatName, opponentSelection } from '../game/opponents';
import type { GameState } from '../game/types';

export function scorePlayers(state: GameState) {
  const { players, difficulty } = state;
  if (difficulty === 'easy' || players.some((p) => p.isHuman && p.id !== 'human')) return players;

  // Older Medium saves predate the model selector.
  const selection = opponentSelection(state) ?? (difficulty === 'medium' ? 'classic-medium' : undefined);
  if (!selection) return players;

  const models = typeof selection === 'string'
    ? { ember: selection, rowan: selection, mira: selection }
    : selection;
  return players.map((player) => {
    const name = modelSeatName(player.id, models);
    return name ? { ...player, name } : player;
  });
}
