// Fit a single score scale per round using first-place credit from past games.
// Only score differences and remaining rounds feed the search evaluator.
import { writeFileSync } from 'node:fs';
import { match } from './match.mjs';
import { decide } from '../src/ai/engine/index.ts';
import { rng } from '../src/ai/engine/rules.ts';

const seed = 4100000,
  train = 20000,
  validation = 4000;
const players = ['ppo', 'dqn', 'league-ppo', 'league-dqn'];
const rows = Array.from({ length: 12 }, () => []);
const deal = rng(seed),
  order = rng(seed + 1),
  moves = rng(seed + 2);
for (let g = 0; g < train + validation; g++) {
  const lineup = players.map(() => players[Math.floor(order() * 4)]);
  const { points, scores } = match(deal, (v) => decide(lineup[v.seat], v, moves));
  const top = Math.max(...scores);
  const winners = scores.filter((s) => s === top).length;
  const share = scores.map((s) => Number(s === top) / winners);
  const now = [0, 0, 0, 0];
  for (let r = 0; r < 12; r++) {
    for (let i = 0; i < 4; i++) now[i] += points[r][i];
    rows[r].push({ scores: now.slice(), share });
  }
}

function loss(rows, t) {
  let nll = 0;
  for (const { scores, share } of rows) {
    let z = 0;
    for (let i = 0; i < 4; i++) {
      z += Math.exp(scores[i] / t);
      nll -= (share[i] * scores[i]) / t;
    }
    nll += Math.log(z);
  }
  return nll / rows.length;
}
const fits = rows.map((row, i) => {
  const fit = row.slice(0, train);
  let a = 1,
    b = 200;
  for (let j = 0; j < 24; j++) {
    const step = (b - a) / 3;
    if (loss(fit, a + step) < loss(fit, b - step)) b -= step;
    else a += step;
  }
  const scale = Number(((a + b) / 2).toFixed(4));
  return { afterRound: i + 1, scale, validationNLL: loss(row.slice(train), scale) };
});
const path = process.argv[2];
writeFileSync(
  path,
  JSON.stringify({ seed, train, validation, players, uniformNLL: Math.log(4), fits }, null, 2) +
    '\n',
  { flag: 'wx' },
);
console.table(fits);
