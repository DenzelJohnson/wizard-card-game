// Evaluate the frozen public features before anyone has revealed a current bid.
import { writeFileSync } from 'node:fs';
import { decide } from '../src/ai/engine/base.ts';
import { rng } from '../src/ai/engine/rules.ts';
import { personality } from '../research/gauntlet.ts';
import { SCOUT_NAMES, SCOUT_WIDTH, scout } from '../research/scout.ts';
import { match } from './match.mjs';

const games = 1536;
const prefixes = [0, 1, 3, 6, 9, 12];
const pairs = [
  [1, 2],
  [1, 3],
  [2, 1],
  [2, 3],
  [3, 1],
  [3, 2],
];
const bidding = ['bidShare', 'overbidMinusUnderbid', 'overbid', 'underbid'];
const timing = ['earlyWizard', 'earlyTrump', 'earlyMinusLatePower'];
const groups = [
  ['gambler', 'coward', 1, bidding],
  ['gambler', 'coward', 0.5, bidding],
  ['bully', 'advanced', 1, ['overtakeMet', 'powerLead']],
  ['sprinter', 'hoarder', 1, timing],
  ['chameleon', 'advanced', 1, ['bidShare', 'bidChange']],
  ['advanced', 'advanced', 1, [...bidding.slice(0, 2), 'overtakeMet', ...timing]],
];

// Individual decisions use a fixed threshold. Pairwise comparisons directly
// compare two seats at the same table. All ties receive half credit.
const thresholds = { bidShare: 0.25, overbidMinusUnderbid: 0 };
const compare = (a, b) => (Math.abs(a - b) < 1e-12 ? 0.5 : Number(a > b));
const rounded = (n) => Number(n.toFixed(6));
function metric(x, offset, name) {
  const read = (feature) => x[SCOUT_NAMES.indexOf(`+${offset}.${feature}`)];
  if (name === 'overbidMinusUnderbid') return read('overbid') - read('underbid');
  if (name === 'earlyMinusLatePower') {
    return read('earlyWizard') + read('earlyTrump') - read('lateWizard') - read('lateTrump');
  }
  return read(name);
}

function evaluate([a, b, intensity, signals], index) {
  const firstSeed = 17_000_000 + index * 10_000;
  const rows = prefixes.map(() =>
    signals.map(() => ({
      sumA: 0,
      sumB: 0,
      higher: 0,
      ties: 0,
      aboveA: 0,
      belowB: 0,
    })),
  );
  for (let game = 0; game < games; game++) {
    const seed = firstSeed + game;
    const observer = game % 4;
    const [left, right] = pairs[Math.floor(game / 4) % pairs.length];
    const seats = Array(4).fill('advanced');
    seats[(observer + left) % 4] = a;
    seats[(observer + right) % 4] = b;
    const random = seats.map((_, i) => rng(seed ^ Math.imul(i + 1, 0x9e3779b1)));
    let seen = 0;
    match(
      rng(seed),
      (v) => {
        if (v.seat === observer && v.phase === 'bid' && v.round - 1 === prefixes[seen]) {
          if (
            v.bids.length ||
            v.table.length ||
            v.history.length ||
            v.results.length !== v.round - 1
          ) {
            throw Error('Invalid observation point');
          }
          const features = scout(v);
          if (features.length !== SCOUT_WIDTH || !features.every((x) => Math.abs(x) <= 1)) {
            throw Error('Invalid profile');
          }
          for (const [i, signal] of signals.entries()) {
            const x = metric(features, left, signal),
              y = metric(features, right, signal);
            if (!Number.isFinite(x + y)) throw Error('Missing signal ' + signal);
            const stats = rows[seen][i],
              cmp = compare(x, y);
            stats.sumA += x;
            stats.sumB += y;
            stats.higher += Number(cmp === 1);
            stats.ties += Number(cmp === 0.5);
            if (signal in thresholds) {
              stats.aboveA += compare(x, thresholds[signal]);
              stats.belowB += compare(thresholds[signal], y);
            }
          }
          seen++;
        }
        const style = seats[v.seat];
        if (style === 'advanced') return decide(style, v, random[v.seat]);
        return personality(style, v, random[v.seat], intensity);
      },
      false,
      undefined,
      [],
    );
    if (seen !== prefixes.length) throw Error('Missing observation');
  }
  const metrics = {};
  for (const [i, signal] of signals.entries()) {
    const series = (f) => rows.map((row) => rounded(f(row[i])));
    metrics[signal] = {
      meanA: series((x) => x.sumA / games),
      meanB: series((x) => x.sumB / games),
      higherA: series((x) => x.higher),
      ties: series((x) => x.ties),
      paired: series((x) => (x.higher + x.ties / 2) / games),
    };
    if (signal in thresholds) {
      Object.assign(metrics[signal], {
        aboveA: series((x) => x.aboveA / games),
        belowB: series((x) => x.belowB / games),
        individual: series((x) => (x.aboveA + x.belowB) / (2 * games)),
      });
    }
  }
  return { a, b, intensity, firstSeed, lastSeed: firstSeed + games - 1, metrics };
}

const report = {
  gamesPerGroup: games,
  games: groups.length * games,
  completedHands: prefixes,
  thresholds,
  width: SCOUT_WIDTH,
  groups: groups.map(evaluate),
};
const json = JSON.stringify(report, null, 2) + '\n';
if (process.argv[2]) writeFileSync(process.argv[2], json, { flag: 'wx' });
else process.stdout.write(json);
