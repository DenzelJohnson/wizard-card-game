// Check how well the rollout networks anticipate the searcher's choices.
// The label is the searcher's action from its own legal, public observation.
import { openSync, writeSync, closeSync } from 'node:fs';
import { match } from './match.mjs';
import { mix, key } from './streams.mjs';
import { choices, encode, INPUT } from '../src/ai/engine/features.ts';
import { rng } from '../src/ai/engine/rules.ts';
import { greedy } from '../src/ai/engine/ppo.ts';
import base from '../src/ai/engine/ppo-actor.json' with { type: 'json' };
import future from '../research/weights/ascent.json' with { type: 'json' };
import { summit } from '../research/summit/index.mjs';

const [root, shard] = process.argv.slice(2);
const part = Number(shard);
if (!root || ![0, 1, 2, 3].includes(part)) throw Error('Expected a directory and part 0–3');
const fd = openSync(root + '/' + part + '.bin', 'wx');
const x = new Float32Array(INPUT + 4);
const prior = { ...base, play: future };
const decisions = { bid: [0, 0], play: [0, 0] };
for (let i = 0; i < 1024; i++) {
  const id = 1024 * part + i,
    focus = id % 4;
  const random = rng(mix(62700000 + id));
  const first = mix(62900000 + id);
  const styles = [0, 1, 2, 3].map(() => ({
    actor: random() < 0.5 ? prior : base,
    freq: 0.4 * random() ** 3,
    direction: random() < 0.5 ? 1 : -1,
  }));
  match(
    rng(mix(62000000 + id)),
    (v) => {
      const moves = choices(v);
      if (moves.length === 1) return moves[0];
      if (v.seat !== focus) {
        const { actor, freq, direction } = styles[v.seat];
        const action = greedy(actor, v);
        if (random() >= freq) return action;
        return v.phase === 'bid'
          ? Math.min(v.hand.length, Math.max(0, action + direction))
          : moves[Math.floor(random() * moves.length)];
      }
      const action = summit(v, mix(first ^ Math.imul(key(v), 0x85ebca6b)), 8);
      if (v.phase === 'trump') return action;
      if (!moves.includes(action)) throw Error('Illegal label');
      const counts = decisions[v.phase];
      counts[0] += Number(greedy(prior, v) === action);
      counts[1]++;
      x.fill(0);
      encode(v, moves, x);
      x.set([moves.length, moves.indexOf(action), Number(v.phase === 'bid'), id], INPUT);
      writeSync(fd, Buffer.from(x.buffer));
      return action;
    },
    false,
    undefined,
    [],
  );
  if ((i + 1) % 128 === 0) console.log(part, i + 1, decisions);
}
closeSync(fd);
