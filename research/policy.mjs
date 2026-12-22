// Research checkpoints stay outside the web client and its asset graph.
import { pathToFileURL } from 'node:url';
import { paired } from './challenge/index.mjs';
import { contract, inferred, planner, rival, summit } from './summit/index.mjs';
import { ascent } from './ascent/index.mjs';
import { cell } from './cell.ts';
import { kakashi } from './kakashi.ts';
import { specialist } from './roles.ts';
import { selectMove } from './selector.ts';
import { belief } from './belief.ts';
import { transformer } from './transformer.ts';
import { analyze } from './zero.ts';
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
export function move({ model, view, seed, samples }) {
  if (model === 'cell-9') return paired(view, seed, samples);
  if (model === 'cell-8') return inferred(view, seed, samples);
  if (model === 'cell-7') return planner(view, seed, samples);
  if (model === 'cell-6') return rival(view, seed, samples);
  if (model === 'cell-5') return contract(view, seed, samples);
  if (model === 'cell-4') return summit(view, seed, samples);
  if (model === 'cell-3') return ascent(view, seed, samples, 3);
  if (model === 'cell-2') return ascent(view, seed, samples);
  if (model === 'cell-1') return cell(view, seed, samples);
  if (model === 'kakashi' || model === 'kakashi-2') return kakashi(model, view, seed, samples);
  const random = rng(seed);
  if (models.includes(model)) return decide(model, view, random, samples);
  if (model.startsWith('roles-') || model.startsWith('council-')) {
    return specialist(model, view, random, samples);
  }
  if (model === 'ensemble-bid' || model === 'hybrid-bid') {
    const useEnsemble = (model === 'ensemble-bid') === (view.phase !== 'play');
    return decide(useEnsemble ? 'ensemble' : 'league-hybrid-dqn', view, random, samples);
  }
  if (model === 'move-selector') {
    return selectMove(view, seed, samples);
  }
  const hybrid = /^(hand|win|belief)-(ppo|dqn)(?:-(\d+))?$/.exec(model);
  if (hybrid) {
    const [, mode, kind, step] = hybrid;
    const likelihood = mode === 'belief' ? belief(view) : undefined;
    return matchWin(guide(kind, step), view, random, samples, likelihood, mode === 'hand');
  }
  if (model === 'transformer') return transformer(view);
  if (/^zero-[0-3]$/.test(model)) {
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
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for await (const line of createInterface({ input: process.stdin })) {
    const action = move(JSON.parse(line));
    if (!Number.isInteger(action)) throw Error('Invalid decision');
    console.log(action);
  }
}
