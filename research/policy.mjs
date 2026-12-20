// Research checkpoints stay outside the web client and its asset graph.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { decide, models } from '../src/ai/engine/base.ts';
import { rng } from '../src/ai/engine/rules.ts';
import { matchWin } from './matchWin.ts';
const guides = new Map();
const networks = new Map();
function guide(kind, step) {
  const path = step ? `./weights/${kind}-${step}.json` : `../src/ai/engine/league-${kind}.json`;
  if (!guides.has(path)) {
    const weights = JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
    guides.set(path, { kind, weights });
  }
  return guides.get(path);
}
async function move({ model, view, seed, samples }) {
  const random = rng(seed);
  if (models.includes(model)) return decide(model, view, random, samples);
  if (model.startsWith('roles-') || model.startsWith('council-')) {
    const { specialist } = await import('./roles.ts');
    return specialist(model, view, random, samples);
  }
  if (model === 'ensemble-bid' || model === 'hybrid-bid') {
    const useEnsemble = (model === 'ensemble-bid') === (view.phase !== 'play');
    return decide(useEnsemble ? 'ensemble' : 'league-hybrid-dqn', view, random, samples);
  }
  if (model === 'move-selector') {
    return (await import('./selector.ts')).selectMove(view, seed, samples);
  }
  const hybrid = /^(hand|win|belief)-(ppo|dqn)(?:-(\d+))?$/.exec(model);
  if (hybrid) {
    const [, mode, kind, step] = hybrid;
    const likelihood = mode === 'belief' ? (await import('./belief.ts')).belief(view) : undefined;
    return matchWin(guide(kind, step), view, random, samples, likelihood, mode === 'hand');
  }
  if (model === 'transformer') return (await import('./transformer.ts')).transformer(view);
  if (/^zero-[0-3]$/.test(model)) {
    const { analyze } = await import('./zero.ts');
    if (model !== 'zero-0' && !networks.has(model)) {
      networks.set(
        model,
        JSON.parse(readFileSync(new URL('./weights/' + model + '.json', import.meta.url), 'utf8')),
      );
    }
    return analyze(view, random, samples, networks.get(model)).action;
  }
  throw Error('Unknown model ' + model);
}
for await (const line of createInterface({ input: process.stdin })) {
  const action = await move(JSON.parse(line));
  if (!Number.isInteger(action)) throw Error('Invalid decision');
  console.log(action);
}
