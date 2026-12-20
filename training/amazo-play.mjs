// Competitive self-play. One evolving seat explores. Opponents stay frozen for a generation.
import { openSync, closeSync, writeSync, readFileSync } from 'node:fs';
import { match } from './match.mjs';
import { mix, key } from './streams.mjs';
import { rng } from '../src/ai/engine/rules.ts';
import { choices } from '../src/ai/engine/features.ts';
import { baseline } from '../research/gauntletPolicy.mjs';
import { candidates } from '../research/candidates.ts';
import { fused, choose } from '../research/amazo.ts';
import { predictValue } from '../research/regression.ts';
import { matchCredit } from '../research/matchWin.ts';
import initial from '../research/weights/amazo.json' with { type: 'json' };

const [file, offset, count, generation, ...styles] = process.argv.slice(2);
const gen = Number(generation),
  start = Number(offset),
  games = Number(count);
if (![1, 2].includes(gen) || styles.length !== 3)
  throw Error('Expected generation and three weak styles');
const parent =
  gen === 1
    ? initial.amazo
    : JSON.parse(readFileSync(new URL('../research/weights/amazo-1.json', import.meta.url)));
const fd = openSync(file, 'wx');
const width = 6 + parent.mean.length;
const stats = {
  start,
  games,
  gen,
  styles,
  width,
  rows: 0,
  decisions: 0,
  first: 0,
  points: 0,
  temperature: 0.12,
};
for (let i = 0; i < games; i++) {
  const id = start + i,
    seat = id % 4,
    order = rng(mix(id ^ 0x67f)),
    explore = rng(mix(id ^ 0x1211));
  const rivals = [
    'parent',
    styles[Math.floor(order() * 3)] + ':' + (0.55 + order() * 0.45),
    ['ppo', 'league-dqn', 'move-selector', 'roles-tb', 'archive', 'ensemble'][
      Math.floor(order() * 6)
    ],
  ];
  // Half of tables contain a targeted personality, others play an additional generation.
  if (Math.floor(id / 4) % 2) rivals[1] = 'archive';
  const trace = [];
  const game = match(
    rng(mix(id)),
    (v) => {
      const seed = mix(id ^ 0x8d2 ^ Math.imul(key(v), 0x9e3779b1));
      const options = choices(v);
      if (options.length === 1) return options[0];
      if (v.seat !== seat) {
        const rival = rivals[(v.seat - seat + 3) % 4];
        if (rival === 'parent') return choose('amazo', v, seed, 16, parent);
        if (rival === 'archive')
          return gen === 1 ? choose('darwin-2', v, seed, 16) : choose('amazo', v, seed, 16);
        return baseline(rival, v, rng(seed), 16);
      }
      const { moves, rows } = candidates(v, seed, 16);
      if (moves.length === 1) return moves[0];
      const x = rows.map(fused);
      const logits = x.map((row) => predictValue(parent, row) / stats.temperature);
      const peak = Math.max(...logits);
      const masses = logits.map((r) => Math.exp(r - peak));
      let u = explore() * masses.reduce((a, b) => a + b, 0);
      let selected = 0;
      while (selected < masses.length - 1 && u >= masses[selected]) u -= masses[selected++];
      trace.push({ x, selected, logits, round: v.round, key: key(v), scores: v.scores.slice() });
      return moves[selected];
    },
    false,
    undefined,
    [],
  );
  const first = matchCredit(game.scores, seat, 13);
  stats.first += first;
  stats.points += game.scores[seat];
  for (const step of trace) {
    const after = step.scores.map((s, j) => s + game.points[step.round - 1][j]);
    const pre = matchCredit(step.scores, seat, Math.max(1, step.round - 1));
    const delta = matchCredit(after, seat, step.round) - pre;
    // Terminal first-place reward and a denser change in estimated first-place probability.
    const buffer = new Float32Array(width * step.x.length);
    step.x.forEach((row, j) =>
      buffer.set(
        [
          id - start,
          step.key,
          Number(j === step.selected),
          step.logits[j],
          first - pre,
          delta,
          ...row,
        ],
        width * j,
      ),
    );
    writeSync(fd, Buffer.from(buffer.buffer));
    stats.rows += step.x.length;
    stats.decisions++;
  }
}
closeSync(fd);
console.log(JSON.stringify(stats));
