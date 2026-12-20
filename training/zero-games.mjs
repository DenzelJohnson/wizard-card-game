import { openSync, writeSync, readFileSync, closeSync } from 'node:fs';
import { match } from './match.mjs';
import { choices } from '../src/ai/engine/features.ts';
import { rng } from '../src/ai/engine/rules.ts';
import { analyze, trainingRow } from '../research/zero.ts';
const [path, weights, seedText, gamesText, budgetText] = process.argv.slice(2);
const net = weights === 'initial' ? undefined : JSON.parse(readFileSync(weights, 'utf8'));
const seed = Number(seedText),
  games = Number(gamesText),
  budget = Number(budgetText);
const deal = rng(seed),
  random = rng(seed ^ 0xa7c11a5);
const out = openSync(path, 'wx');
const stats = {
  seed,
  games,
  budget,
  rows: 0,
  simulations: 0,
  expanded: 0,
  forced: 0,
  empty: 0,
  hits: 0,
  samples: [],
};
for (let i = 0; i < games; i++) {
  const rows = [];
  const { scores, hits } = match(deal, (v) => {
    const moves = choices(v);
    if (moves.length === 1) {
      stats.forced++;
      return moves[0];
    }
    const { action, e, dist, visits, expanded } = analyze(v, random, budget, net, true);
    if (!moves.includes(action)) throw Error('illegal search move');
    if (!visits) stats.empty++;
    stats.simulations += visits;
    stats.expanded += expanded;
    if ((i === 0 && !stats.samples.length) || !stats.samples.some((s) => s.phase === v.phase)) {
      stats.samples.push({ phase: v.phase, row: stats.rows, value: e.value, logits: e.logits });
    }
    rows.push([v.seat, trainingRow(e, dist)]);
    stats.rows++;
    return action;
  });
  const best = Math.max(...scores),
    split = scores.filter((x) => x === best).length;
  stats.hits += hits;
  for (const [s, row] of rows) {
    row[row.length - 1] = Number(scores[s] === best) / split;
    writeSync(out, row);
  }
}
closeSync(out);
console.log(JSON.stringify(stats));
