// Research checkpoints stay outside the web client and its asset graph.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { decide, models } from '../src/ai/engine/index.ts';
import { rng } from '../src/ai/engine/rules.ts';
import { matchWin } from './matchWin.ts';
const guides = new Map();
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
  const hybrid = /^(win|belief)-(ppo|dqn)(?:-(\d+))?$/.exec(model);
  if (hybrid) {
    const [, mode, kind, step] = hybrid;
    const likelihood = mode === 'belief' ? (await import('./belief.ts')).belief(view) : undefined;
    return matchWin(guide(kind, step), view, random, samples, likelihood);
  }
  if (model === 'transformer') return (await import('./transformer.ts')).transformer(view);
  throw Error('Unknown model ' + model);
}
for await (const line of createInterface({ input: process.stdin })) {
  const action = await move(JSON.parse(line));
  if (!Number.isInteger(action)) throw Error('Invalid decision');
  console.log(action);
}
