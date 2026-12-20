// Run the exported TypeScript network on independent full games. Neither
// a policy ID nor a hidden label is part of the input to an estimator.
import { examples, panel, unseen } from './belief_data.mjs';
import { pool, rng, W } from '../src/ai/engine/rules.ts';
import { estimate, chooseSuit } from '../src/ai/engine/baselines.ts';
import { draw } from '../src/ai/engine/search.ts';
import { belief, marginals } from '../research/belief.ts';

const bins = [0.01, 0.025, 0.05, 0.075, 0.1, 0.15, 0.2, 0.3, 0.5, 1];
function calibration() {
  return bins.map((upper) => ({ upper, count: 0, predicted: 0, observed: 0 }));
}

function score(v, truth, model, table) {
  const p = marginals(v, model);
  let nll = 0,
    brier = 0,
    n = 0;
  for (let c = 0; c < 54; c++) {
    const count = truth.reduce((sum, row) => sum + row[c], 0);
    if (!count) continue;
    brier += count;
    n += count;
    for (let s = 0; s < 5; s++) {
      const q = p[s][c],
        y = truth[s][c];
      if (y) nll -= y * Math.log(q);
      brier += count * q * q - 2 * y * q;
      if (s === 4 || !q) continue;
      const bin = table.find((b) => q <= b.upper + 1e-12);
      bin.count += count;
      bin.predicted += count * q;
      bin.observed += y;
    }
  }
  return { nll: nll / n, brier: brier / n };
}

// Same soft evidence as rich draw(), now evaluated on the true candidate.
function prior(v, hands) {
  const first = v.history[0]?.leader ?? v.leader;
  let w = 1;
  for (let s = 0; s < 4; s++) {
    if (s === v.seat) continue;
    const original = hands[s].slice();
    for (const t of [...v.history, { leader: v.leader, cards: v.table }]) {
      const i = (s + 4 - t.leader) % 4;
      if (i < t.cards.length) original.push(t.cards[i]);
    }
    if (v.bids.length) w /= 1 + 1.4 * (v.bids[s] - estimate(original, v.trump, s === first)) ** 2;
    if (s === (first + 3) % 4 && v.up === W && chooseSuit(original) !== v.trump) w *= 0.38;
  }
  return w;
}

// Identify the actual holding among 15 legal uniform draws. Compare the
// normalized probability assigned to the true candidate by each weighting.
function retrieval(v, hands, random) {
  const sample = draw(v, random, true);
  const weight = belief(v);
  const learned = weight(hands),
    heuristic = prior(v, hands);
  let a = learned,
    b = heuristic;
  for (let j = 0, tries = 0; j < 15; tries++) {
    if (tries === 100000) throw new Error('Too few legal proposals');
    const candidate = sample();
    if (!candidate) continue;
    if (j === 0 && Math.abs(prior(v, candidate.hands) - candidate.weight) > 1e-8)
      throw new Error('Heuristic no longer matches draw()');
    a += weight(candidate.hands);
    b += candidate.weight;
    j++;
  }
  return { learned: Math.log(a / learned), heuristic: Math.log(b / heuristic) };
}

const mean = (values) => values.reduce((a, b) => a + b) / values.length;
function interval(values) {
  const delta = mean(values);
  const se = Math.sqrt(mean(values.map((x) => (x - delta) ** 2)) / (values.length - 1));
  return { delta, low: delta - 1.96 * se, high: delta + 1.96 * se };
}

function evaluate(styles, start, games) {
  const tables = { uniform: calibration(), learned: calibration() };
  const counts = { bid: 0, play: 0 };
  const perGame = [];
  for (let i = 0; i < games; i++) {
    // Adjacent LCG seeds cluster on the first draw (dealer and seat zero).
    const seed = start + ((421 * i) % 10000);
    const random = rng(seed ^ 0x47abf38);
    const game = [];
    examples(seed, styles, (v, hands) => {
      if (v.hand.length === 1 && v.table.length === 3) return; // No opponent cards remain.
      counts[v.phase]++;
      const truth = Array.from({ length: 5 }, () => new Uint8Array(54));
      for (const c of pool(v)) truth[4][c]++;
      for (let s = 0; s < 4; s++) {
        if (s === v.seat) continue;
        for (const c of hands[s]) {
          truth[s][c]++;
          truth[4][c]--;
        }
      }
      const a = score(v, truth, 'uniform', tables.uniform);
      const b = score(v, truth, 'learned', tables.learned);
      const r = retrieval(v, hands, random);
      game.push({
        nllUniform: a.nll,
        nllLearned: b.nll,
        brierUniform: a.brier,
        brierLearned: b.brier,
        retrievalUniform: Math.log(16),
        retrievalHeuristic: r.heuristic,
        retrievalLearned: r.learned,
      });
    });
    perGame.push(
      Object.fromEntries(Object.keys(game[0]).map((k) => [k, mean(game.map((g) => g[k]))])),
    );
  }
  const scores = Object.fromEntries(
    Object.keys(perGame[0]).map((k) => [k, mean(perGame.map((g) => g[k]))]),
  );
  const gaps = {};
  for (const [name, a, b] of [
    ['nll', 'nllLearned', 'nllUniform'],
    ['brier', 'brierLearned', 'brierUniform'],
    ['retrieval', 'retrievalLearned', 'retrievalHeuristic'],
  ])
    gaps[name] = interval(perGame.map((g) => g[a] - g[b]));
  for (const [model, table] of Object.entries(tables)) {
    const error = table.reduce((acc, b) => acc + Math.abs(b.predicted - b.observed), 0);
    scores['ece_' + model] = error / table.reduce((acc, b) => acc + b.count, 0);
    for (const bin of table) {
      if (!bin.count) continue;
      bin.predicted /= bin.count;
      bin.observed /= bin.count;
    }
  }
  if (!Object.values(scores).every(Number.isFinite)) throw new Error('Nonfinite result');
  return { styles, start, games, counts, scores, gaps, tables };
}

const [games = 256, start = 4280000] = process.argv.slice(2).map(Number);
if (games < 2 || games > 10000) throw new Error('Expected 2–10000 games');
const result = {
  samePanel: evaluate(panel, start, games),
  newPolicies: evaluate(unseen, start + 10000, games),
};
console.log(JSON.stringify(result, null, 2));
