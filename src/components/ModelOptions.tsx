import { standings } from '../../reports/phase7-panel.json';
import { catalog, hardFlames, isHardModel, mediumModels } from '../ai/catalog';
import type { Model } from '../ai/engine';

export const hardModels = standings.map((row) => row.name).filter(isHardModel);

export function flames(model: Model) {
  return isHardModel(model) ? ' ' + '🔥'.repeat(hardFlames[model]) : '';
}

export function ModelOptions({ mode }: { mode: 'medium' | 'hard' }) {
  const models = mode === 'medium' ? mediumModels : hardModels;
  return models.map((id) => (
    <option key={id} value={id}>
      {catalog[id].name}
      {flames(id)}
    </option>
  ));
}
