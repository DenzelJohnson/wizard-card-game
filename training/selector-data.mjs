import { openSync, writeSync, closeSync } from 'node:fs';
import { match } from './match.mjs';
import { continuation } from './hand-replay.mjs';
import { decide } from '../src/ai/engine/index.ts';
import { rng } from '../src/ai/engine/rules.ts';
import { alternatives } from '../research/selectorInput.ts';
import { strategy } from '../src/ai/engine/adaptive.ts';

const [file, offset, count, draws] = process.argv.slice(2);
const start = +offset,
  games = +count,
  samples = +draws;
if (![start, games, samples].every((x) => Number.isSafeInteger(x) && x > 0))
  throw Error('Expected file, seed, games, samples');
const out = openSync(file, 'wx');
function mix(x) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}
const neural = ['league-dqn', 'ppo', 'league-ppo', 'dqn'];
const basic = ['intermediate', 'advanced', 'statistical'];
const phases = ['trump', 'bid', 'play'];
let rows = 0,
  checks = 0,
  agreeing = 0;
try {
  for (let g = 0; g < games; g++) {
    const id = start + g,
      observer = id % 4,
      schedule = rng(mix(id ^ 0x51113));
    const candidates = [...neural, ...basic];
    const pick = (pool) => pool[Math.floor(schedule() * pool.length)];
    // Alternate neural, reference and mixed tables. Independent deal randomness.
    const group = Math.floor(id / 4) % 3;
    const roster = Array.from({ length: 4 }, () =>
      pick(group === 0 ? neural : group === 1 ? basic : candidates),
    );
    roster[observer] = pick(['league-dqn', 'ppo', 'league-ppo']);
    const key = (v) =>
      v.round * 1024 +
      phases.indexOf(v.phase) * 256 +
      v.history.length * 16 +
      v.table.length * 4 +
      v.seat;
    const choose = (v) =>
      decide(roster[v.seat], v, rng(mix(id ^ 0x1e3779b1 ^ Math.imul(key(v), 0x9e3779b1))), 16);
    const history = [],
      audit = [];
    const game = match(rng(mix(id)), choose, false, (v, hands) => {
      if (v.phase === 'play' && !v.history.length && !v.table.length)
        history.push({ bids: v.bids, won: v.won });
      if (v.seat !== observer || (v.phase === 'play' && v.hand.length === 1)) return;
      const view = { ...v, results: history.slice(0, v.round - 1) };
      const { a, b, features } = alternatives(
        view,
        mix(id ^ 0xf361aa5 ^ Math.imul(key(v), 0x85ebca6b)),
        samples,
      );
      if (!features) {
        agreeing++;
        return;
      }
      const expert = Number(strategy(view) === 'league-hybrid-dqn');
      const actual = choose(v);
      const labels = [a, b].flatMap((action) => {
        const [points, value] = continuation(v, hands, action, choose);
        if (action === actual) audit.push([v.round - 1, points]);
        return [points, value];
      });
      if (!rows)
        writeSync(
          out,
          JSON.stringify({ start, games, samples, width: features.length, neural, basic }) + '\n',
        );
      const row = new Float32Array([id, expert, ...labels, ...features]);
      writeSync(out, Buffer.from(row.buffer));
      rows++;
    });
    for (const [round, points] of audit) {
      if (game.points[round][observer] !== points) throw Error('Replay mismatch');
      checks++;
    }
    if ((g + 1) % 256 === 0)
      console.log(g + 1, 'games', rows, 'disagreements', checks, 'verified continuations');
  }
} finally {
  closeSync(out);
}
console.log(JSON.stringify({ start, games, samples, rows, checks, agreeing }));
