// Teach the simulated future self how Meruem plays. Other seats use the
// original self-play PPO with independent exploration and mild bid noise.
import { openSync, writeSync, closeSync } from 'node:fs';
import { match } from './match.mjs';
import { mix, key } from './streams.mjs';
import { cell } from '../research/cell.ts';
import { greedy } from '../src/ai/engine/ppo.ts';
import actor from '../src/ai/engine/ppo-actor.json' with { type: 'json' };
import { choices, encode, INPUT } from '../src/ai/engine/features.ts';
import { rng } from '../src/ai/engine/rules.ts';

const [prefix, offset] = process.argv.slice(2);
if (!prefix || !Number.isSafeInteger(Number(offset)))
  throw Error('Expected output prefix and seed');
const fd = openSync(prefix + '.bin', 'wx');
const x = new Float32Array(INPUT + 2);
const start = Number(offset);
for (let i = 0; i < 1536; i++) {
  const id = start + i,
    random = rng(mix(id ^ 0x731ac)),
    seat = id % 4;
  const noise = [0, 1, 2, 3].map(() => random() ** 2 * 0.32);
  match(
    rng(mix(id)),
    (v) => {
      const legal = choices(v);
      if (legal.length === 1) return legal[0];
      const teacher = greedy(actor, v);
      if (v.seat !== seat) {
        if (random() >= noise[v.seat]) return teacher;
        if (v.phase === 'bid')
          return Math.min(v.hand.length, Math.max(0, teacher + (random() < 0.5 ? 1 : -1)));
        return legal[Math.floor(random() * legal.length)];
      }
      if (v.phase !== 'play') return teacher;
      const action = cell(v, mix(id ^ 0x2a42 ^ Math.imul(key(v), 0x85ebca6b)), 24);
      x.fill(0);
      encode(v, legal, x);
      x[INPUT] = legal.length;
      x[INPUT + 1] = legal.indexOf(action);
      writeSync(fd, Buffer.from(x.buffer));
      return random() < 0.06 ? legal[Math.floor(random() * legal.length)] : action;
    },
    false,
    undefined,
    [],
  );
  if ((i + 1) % 256 === 0) console.log(i + 1);
}
closeSync(fd);
