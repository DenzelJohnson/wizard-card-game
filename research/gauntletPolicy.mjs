import { pathToFileURL } from 'node:url';
// Same protocol as policy.mjs, with two extra routing controls and research policies.
import { createInterface } from 'node:readline';
import { rng } from '../src/ai/engine/rules.ts';
import { decide, models } from '../src/ai/engine/index.ts';
import { specialist } from './roles.ts';
import { personality, styles } from './gauntlet.ts';

export function baseline(model, view, random, samples = 64) {
  const [style, intensity] = model.split(':');
  if (styles.includes(style)) return personality(style, view, random, Number(intensity ?? 1));
  if (model === 'roles-bp') return specialist(model, view, random, samples);
  if (model === 'council-t' || model === 'council-b') {
    if (view.phase[0] === model.at(-1))
      return specialist('roles-' + model.at(-1), view, random, samples);
    return decide('ensemble', view, random, samples);
  }
  if (!models.includes(model)) throw Error('Unknown player: ' + model);
  return decide(model, view, random, samples);
}

const trained = ['darwin-2', 'doomsday-2', 'amazo', 'amazo-1', 'amazo-2', 'amazo-blind'];
const heldout = ['closer', 'mimic', 'reversal', 'pressure'];
const cache = new Map();
export async function action(model, view, seed, samples = 64) {
  if (model === 'amazo-1-blind' || model === 'amazo-2-blind') {
    return action(model.slice(0, -6), { ...view, results: [] }, seed, samples);
  }
  if (heldout.includes(model)) {
    const { unseen } = await import('./unseen.ts');
    return unseen(model, view, rng(seed));
  }
  if (!trained.includes(model)) return baseline(model, view, rng(seed), samples);
  const { choose } = await import('./amazo.ts');
  if (model === 'amazo-1' || model === 'amazo-2') {
    if (!cache.has(model)) {
      const { readFileSync } = await import('node:fs');
      cache.set(
        model,
        JSON.parse(readFileSync(new URL('./weights/' + model + '.json', import.meta.url))),
      );
    }
    return choose('amazo', view, seed, samples, cache.get(model));
  }
  return choose(model, view, seed, samples);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for await (const line of createInterface({ input: process.stdin })) {
    const { model, view, seed, samples } = JSON.parse(line);
    const move = await action(model, view, seed, samples);
    if (!Number.isInteger(move)) throw Error('Invalid action');
    console.log(move);
  }
}
