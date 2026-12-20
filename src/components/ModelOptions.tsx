import { standings } from '../../reports/phase9-ranking.json';
import { catalog, hardModels, mediumModels } from '../ai/catalog';
import type { Model } from '../ai/engine';

export { hardModels };

export function flames(model: Model) {
  const count = standings.find((row) => row.name === model)?.flames ?? 0;
  return count ? ' ' + '🔥'.repeat(count) : '';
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
