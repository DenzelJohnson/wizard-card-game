// Offline self-play. A bidder sees its own cards, its own score and the
// public table. Training targets are attached after the full game ends.
import { openSync, writeSync, closeSync } from 'node:fs';
import { match } from './match.mjs';
import { mix } from './streams.mjs';
import { choices, encode, INPUT } from '../src/ai/engine/features.ts';
import { rng } from '../src/ai/engine/rules.ts';
import { greedy } from '../src/ai/engine/ppo.ts';
import base from '../src/ai/engine/ppo-actor.json' with { type: 'json' };
import future from '../research/weights/ascent.json' with { type: 'json' };

const student = { ...base, play: future };
const [root, index] = process.argv.slice(2),
  part = Number(index);
if (!root || ![0, 1, 2, 3].includes(part)) throw Error('Expected a directory and part 0–3');
const fd = openSync(root + '/' + part + '.bin', 'wx');
const rows = new Float32Array(52 * 66);
const x = new Float32Array(INPUT);
const games = 8192;
for (let i = 0; i < games; i++) {
  const id = part * games + i;
  const exploration = rng(mix(59600000 + id));
  // Vary card play and bidding frequencies without using any test lineup.
  const style = [0, 1, 2, 3].map(() => ({
    actor: exploration() < 0.65 ? student : base,
    mistake: exploration() ** 3 * 0.45,
    drift: (exploration() - 0.5) * 1.5,
  }));
  const result = match(rng(mix(58000000 + id)), (v) => {
    const moves = choices(v);
    if (moves.length === 1) return moves[0];
    const { actor, mistake, drift } = style[v.seat];
    const best = greedy(actor, v);
    if (v.phase !== 'bid')
      return exploration() < mistake ? moves[Math.floor(exploration() * moves.length)] : best;
    const u = exploration();
    const bid =
      u < 0.12
        ? Math.floor(exploration() * moves.length)
        : u < 0.56
          ? Math.max(
              0,
              Math.min(v.hand.length, best + (exploration() < 0.5 + drift * 0.5 ? 1 : -1)),
            )
          : best;
    x.fill(0);
    encode(v, [bid], x);
    const k = 4 * (v.round - 1) + v.seat;
    rows.set(x.subarray(0, 64), 66 * k);
    return bid;
  });
  for (let k = 0; k < 52; k++) {
    const score = result.points[k >> 2][k % 4];
    rows[k * 66 + 64] = Number(score >= 20);
    rows[k * 66 + 65] = score / 10;
  }
  writeSync(fd, Buffer.from(rows.buffer));
  if ((i + 1) % 1024 === 0) console.log(i + 1);
}
closeSync(fd);
