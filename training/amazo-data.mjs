import { openSync, closeSync, writeSync } from 'node:fs';
import { match } from './match.mjs';
import { continuation } from './hand-replay.mjs';
import { choices } from '../src/ai/engine/features.ts';
import { rng } from '../src/ai/engine/rules.ts';
import { candidates, ACTION_WIDTH } from '../research/candidates.ts';
import { SCOUT_WIDTH } from '../research/scout.ts';
import { baseline } from '../research/gauntletPolicy.mjs';
import { styles } from '../research/gauntlet.ts';

import { mix, key } from './streams.mjs';
const [file, offset, count] = process.argv.slice(2);
const start = Number(offset),
  games = Number(count);
const fd = openSync(file, 'wx');
const stats = {
  start,
  games,
  decisions: 0,
  checked: 0,
  rows: 0,
  width: 6 + ACTION_WIDTH + SCOUT_WIDTH,
};
const neural = ['league-ppo', 'league-dqn', 'ppo'];
for (let i = 0; i < games; i++) {
  const id = start + i,
    focus = id % 4,
    order = rng(mix(id ^ 0x5173));
  const pick = (a) => a[Math.floor(order() * a.length)];
  const lineup = Array.from({ length: 4 }, (_, s) =>
    s === focus || order() < 0.45 ? pick(neural) : pick(styles) + ':' + (0.35 + 0.65 * order()),
  );
  const choose = (v) =>
    baseline(lineup[v.seat], v, rng(mix(id ^ 0x72ff ^ Math.imul(key(v), 0x9e3779b1))));
  const audit = [];
  const result = match(
    rng(mix(id)),
    choose,
    false,
    (v, hands) => {
      if (v.seat !== focus || choices(v).length === 1) return;
      const { moves, rows } = candidates(v, mix(id ^ 0x319a ^ Math.imul(key(v), 0x85ebca6b)));
      if (!rows.length) return;
      const original = choose(v);
      if (!moves.includes(original)) throw Error('Missing acting policy');
      const group = new Float32Array(stats.width * moves.length);
      for (let j = 0; j < moves.length; j++) {
        const [points, payoff] = continuation(v, hands, moves[j], choose);
        if (moves[j] === original) audit.push([v.round - 1, points]);
        group.set(
          [id - start, key(v), moves[j], points, payoff, Number(moves[j] === original), ...rows[j]],
          stats.width * j,
        );
      }
      writeSync(fd, Buffer.from(group.buffer));
      stats.rows += moves.length;
      stats.decisions++;
    },
    [],
  );
  for (const [round, points] of audit) {
    if (result.points[round][focus] !== points) throw Error('Continuation mismatch');
    stats.checked++;
  }
  if ((i + 1) % 128 === 0) console.log(i + 1, stats.rows);
}
closeSync(fd);
if (stats.checked !== stats.decisions) throw Error('Audit missing a decision');
console.log(JSON.stringify(stats));
