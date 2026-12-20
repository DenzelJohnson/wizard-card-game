// The tournament sends one private observation per line, not a game state.
import { readFileSync } from 'node:fs';
import { chooseDqn } from '../src/ai/engine/dqn.ts';
import { greedy } from '../src/ai/engine/ppo.ts';
import { createInterface } from 'node:readline';
import { decide, models } from '../src/ai/engine/index.ts';
import { rng } from '../src/ai/engine/rules.ts';
if (process.argv.includes('--models')) {
  console.log(JSON.stringify(models));
  process.exit(0);
}
// Validation can measure earlier checkpoints without touching the shipped model.
const checkpointModel = { '--ppo-checkpoint': 'ppo', '--dqn-checkpoint': 'dqn' }[process.argv[2]];
const checkpoint = checkpointModel ? JSON.parse(readFileSync(process.argv[3], 'utf8')) : null;
const input = createInterface({ input: process.stdin });
input.on('line', (line) => {
  const { model, view, seed, samples } = JSON.parse(line);
  if (model === checkpointModel && checkpoint) {
    console.log(model === 'dqn' ? chooseDqn(checkpoint, view) : greedy(checkpoint, view));
  } else {
    console.log(decide(model, view, rng(seed), samples));
  }
});
