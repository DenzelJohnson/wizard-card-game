// The tournament sends one private observation per line, not a game state.
import { createInterface } from 'node:readline';
import { decide, models } from '../src/ai/engine/index.ts';
import { rng } from '../src/ai/engine/rules.ts';
if (process.argv.includes('--models')) {
  console.log(JSON.stringify(models));
  process.exit(0);
}
const input = createInterface({ input: process.stdin });
input.on('line', (line) => {
  const { model, view, seed, samples } = JSON.parse(line);
  console.log(decide(model, view, rng(seed), samples));
});
