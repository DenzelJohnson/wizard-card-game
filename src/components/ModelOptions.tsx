import { catalog, hardModels, mediumModels } from '../ai/catalog';
import type { Model } from '../ai/engine';

export { hardModels };

export function flames(model: Model) {
  const count = catalog[model].flames ?? 0;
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

const leagues = ['Open League S1', 'Champions League S1', 'Champions League S2'];

export function ModelProfile({ model }: { model: Model }) {
  const { specialty, description, strength, accolades } = catalog[model];
  return (
    <div className="model-profile">
      {specialty && <strong>{specialty}</strong>}
      <p>{description}</p>
      {strength && <p><strong>Strengths</strong> · {strength}</p>}
      {accolades && (
        <div className="model-accolades">
          <strong>Accolades</strong>
          <dl>
            {accolades.map((place, i) => (
              <div key={leagues[i]}>
                <dt>{leagues[i]}</dt>
                <dd>{place}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
