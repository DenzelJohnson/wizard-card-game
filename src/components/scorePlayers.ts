import { catalog } from '../ai/catalog';
import { opponentSelection } from '../game/opponents';
import type { GameState } from '../game/types';

export function scorePlayers(state: GameState) {
  const { players, difficulty } = state;
  if (difficulty === 'easy' || players.some((p) => p.isHuman && p.id !== 'human')) return players;

  // Older Medium saves predate the model selector.
  const selection = opponentSelection(state) ?? (difficulty === 'medium' ? 'classic-medium' : undefined);
  if (!selection) return players;

  // Number copies in seat order before sorting, so a change in rank never renames a player.
  const models = players.map(({ id }) => {
    if (id === 'human') return undefined;
    return typeof selection === 'string' ? selection : selection[id];
  });
  return players.map((player, index) => {
    const model = models[index];
    if (!model) return player;
    const name = catalog[model].name;
    if (models.indexOf(model) === models.lastIndexOf(model)) return { ...player, name };
    const number = models.slice(0, index + 1).filter((id) => id === model).length;
    return { ...player, name: `${name} #${number}` };
  });
}
