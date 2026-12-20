// Collect paired outcomes off-policy. Only replay, never the feature encoder,
// receives the actual hidden cards. Both actions use the same future policies.
import { writeFileSync, openSync, writeSync, closeSync } from 'node:fs';
import { proposals } from '../research/kakashiInput.ts';
import { styles } from '../research/gauntlet.ts';
import { baseline } from '../research/gauntletPolicy.mjs';
import { choices } from '../src/ai/engine/features.ts';
import { rng } from '../src/ai/engine/rules.ts';
import { continuation } from './hand-replay.mjs';
import { match } from './match.mjs';
import { key, mix } from './streams.mjs';

const [file, offset, count] = process.argv.slice(2);
const start = Number(offset),
  games = Number(count);
const players = ['kakashi', 'kakashi-2'];
if (!file || ![start, games].every((x) => Number.isSafeInteger(x) && x > 0))
  throw Error('Expected output prefix, start seed and number of games');
const fd = openSync(file + '.bin', 'wx');
const stats = { start, games, samples: 64, checks: 0, decisions: 0, rows: [0, 0], width: 103 };
const neural = ['league-ppo', 'league-dqn', 'ppo'];
try {
  for (let i = 0; i < games; i++) {
    const id = start + i,
      focus = id % 4,
      schedule = rng(mix(id ^ 0x315a7));
    const pick = (pool) => pool[Math.floor(schedule() * pool.length)];
    const table = Array.from({ length: 4 }, (_, seat) =>
      seat === focus || schedule() < 0.55
        ? pick(neural)
        : pick(styles) + ':' + (0.4 + 0.6 * schedule()),
    );
    const play = (v) =>
      baseline(table[v.seat], v, rng(mix(id ^ 0x4171 ^ Math.imul(key(v), 0x9e3779b1))));
    const audited = [];
    const game = match(
      rng(mix(id)),
      play,
      false,
      (v, hands) => {
        if (v.seat !== focus || v.phase === 'trump' || choices(v).length === 1) return;
        const seed = mix(id ^ 0x54c42 ^ Math.imul(key(v), 0x85ebca6b));
        const offers = players.map((model) => proposals(model, v, seed, stats.samples));
        if (offers[0].a !== offers[1].a) throw Error('Hiruzen mismatch');
        stats.decisions++;
        if (!offers.some((p) => p.features)) return;
        const labels = new Map();
        function result(action) {
          if (!labels.has(action)) labels.set(action, continuation(v, hands, action, play));
          return labels.get(action);
        }
        audited.push([v.round - 1, result(play(v))[0]]);
        for (const [which, { a, b, features }] of offers.entries()) {
          if (!features) continue;
          // Use a local game index to preserve integer precision in float32.
          const row = new Float32Array([i, which, ...result(a), ...result(b), ...features]);
          if (row.length !== stats.width || !row.every(Number.isFinite))
            throw Error('Invalid record');
          writeSync(fd, Buffer.from(row.buffer));
          stats.rows[which]++;
        }
      },
      [],
    );
    for (const [r, points] of audited) {
      if (game.points[r][focus] !== points) throw Error('Continuation check failed');
      stats.checks++;
    }
    if ((i + 1) % 128 === 0) console.log(i + 1, stats.rows);
  }
} finally {
  closeSync(fd);
}
writeFileSync(file + '.json', JSON.stringify(stats) + '\n', { flag: 'wx' });
console.log(stats);
