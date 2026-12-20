// The roster supplies training labels. Classifier inputs are built independently
// from the same public score sheets available to the browser after each hand.
import { writeFileSync } from 'node:fs';
import { decide } from '../src/ai/engine/index.ts';
import { rng } from '../src/ai/engine/rules.ts';
import { profile } from '../src/ai/engine/profile.ts';
import { match } from './match.mjs';

const [out, offsetText, countText, mode = 'train'] = process.argv.slice(2);
const groups =
  mode === 'unseen'
    ? [
        ['classic-medium', 'stat-64', 'stat-256'],
        ['hybrid-dqn', 'league-hybrid-ppo', 'flat', 'math'],
      ]
    : [
        [
          'intermediate',
          'advanced',
          'statistical',
          'intermediate',
          'advanced',
          'statistical',
          'basic',
          'stat-4',
        ],
        ['league-dqn', 'ppo', 'league-ppo', 'dqn', 'hybrid-ppo', 'league-hybrid-dqn'],
      ];
const seed = Number(offsetText),
  count = Number(countText);
const records = [];
for (let i = 0; i < count; i++) {
  const id = seed + i;
  const series = (salt) => rng(Math.imul((id ^ salt) >>> 0, 0x9e3779b1) >>> 0);
  const order = series(9931),
    deal = series(710037),
    policy = [0, 1, 2, 3].map((s) => series(317081 + s * 9239));
  // Exactly 0, 1, 2 or 3 competitive opponents with a neutral observer seat.
  const observer = i % 4,
    strong = Math.floor(i / 4) % 4;
  const others = [1, 2, 3].map((d) => (d + observer) % 4);
  for (let j = others.length - 1; j > 0; j--) {
    const k = Math.floor(order() * (j + 1));
    [others[k], others[j]] = [others[j], others[k]];
  }
  const roster = [];
  roster[observer] = order() < 0.5 ? 'league-dqn' : 'league-hybrid-dqn';
  const targets = [];
  for (const [j, s] of others.entries()) {
    const label = Number(j < strong),
      group = groups[label];
    targets[s] = label;
    roster[s] = group[Math.floor(order() * group.length)];
  }
  const results = [];
  match(deal, (v) => {
    // The engine finishes updating these arrays before profile() is called.
    if (v.phase === 'play' && !v.history.length && !v.table.length)
      results.push({ bids: v.bids, won: v.won });
    return decide(roster[v.seat], v, policy[v.seat], 16);
  });
  if (results.length !== 13) throw Error('incomplete training match');
  for (let n = 1; n <= 12; n++) {
    for (const s of others) {
      records.push([id, n, targets[s], ...profile(results.slice(0, n), s)]);
    }
  }
}
writeFileSync(out, JSON.stringify({ seed, count, mode, groups, records }) + '\n', { flag: 'wx' });
