// Generate a compact move log. Replaying avoids feeding hidden hands, future
// observations, seeds or match outcomes to the feature encoder.
import { closeSync, openSync, writeSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { decide } from '../src/ai/engine/index.ts';
import { rng } from '../src/ai/engine/rules.ts';
import { match } from './match.mjs';

// Scramble consecutive game IDs before initializing the LCG. Keep decision
// randomness independent of the deal and separate for each seat.
export function stream(id, key = 0) {
  let seed = Math.imul(id ^ key, 0x9e3779b1);
  seed = Math.imul(seed ^ (seed >>> 16), 0x85ebca6b);
  return rng(seed ^ (seed >>> 13));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [path, start, count, budget] = process.argv.slice(2);
  if (![start, count, budget].every((s) => Number.isInteger(+s) && +s > 0)) {
    throw new Error('Expected OUTPUT START_ID GAMES SEARCH_BUDGET');
  }
  const fd = openSync(path, 'wx');
  try {
    for (let g = 0; g < +count; g++) {
      const id = +start + g;
      const search = [0x129edabb, 0x55212fb3, 0x9a67cb58, 0x315d2413].map((key) => stream(id, key));
      const actions = [];
      const { scores } = match(stream(id), (v) => {
        const a = decide('league-hybrid-dqn', v, search[v.seat], +budget);
        actions.push(a);
        return a;
      });
      writeSync(fd, JSON.stringify({ id, actions, scores }) + '\n');
      if ((g + 1) % 256 === 0 || g + 1 === +count) console.error(g + 1, '/', count, 'games');
    }
  } finally {
    closeSync(fd);
  }
}
