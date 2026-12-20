// Generate observations with a fresh deal stream for each complete game.
// Sample one observer per trick independently of the deal and strategy.
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';
import { rng, W } from '../src/ai/engine/rules.ts';
import { decide } from '../src/ai/engine/index.ts';
import { evidence, WIDTH } from '../research/beliefFeatures.ts';
import { match } from './match.mjs';

export const panel = [
  'random',
  'classic-medium',
  'basic',
  'intermediate',
  'advanced',
  'ppo',
  'dqn',
  'league-ppo',
  'league-dqn',
  'math',
];
export const unseen = [
  'flat',
  'hybrid-ppo',
  'hybrid-dqn',
  'league-hybrid-ppo',
  'league-hybrid-dqn',
];

export function examples(seed, styles, observe) {
  const lineup = rng(seed ^ 0x7480137c);
  const sample = rng(seed ^ 0x198cc175);
  const players = Array.from({ length: 4 }, () => styles[Math.floor(lineup() * styles.length)]);
  const random = [0x355638, 0x27020, 0xa506b, 0x997ac].map((k) => rng(seed ^ k));
  let position;
  match(
    rng(seed),
    (v) => decide(players[v.seat], v, random[v.seat], 8),
    false,
    (v, hands) => {
      if (v.phase === 'trump') return;
      if (v.phase === 'bid') {
        if (v.up !== W || v.seat === (v.leader + 3) % 4) return;
      } else {
        if (v.table.length === 0) position = Math.floor(sample() * 4);
        if (position !== v.table.length) return;
      }
      observe(v, hands);
    },
  );
}

// Training row = observable inputs, active owners, legal suit masks, unseen
// multiplicities, public capacities, then the separate count targets.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [seed, count] = process.argv.slice(2).map(Number);
  const stride = WIDTH * 12 + 3 + 12 + 54 + 3 + 3 * 54;
  process.stdout.write(JSON.stringify({ width: WIDTH, stride, panel }) + '\n');
  for (let game = 0; game < count; game++) {
    const rows = [];
    examples(seed + game, panel, (v, hands) => {
      const { x, seats, active, masks, capacity, copies } = evidence(v);
      if (!capacity.some(Boolean)) return;
      const allowed = seats.flatMap((s) => [0, 1, 2, 3].map((t) => Number(!(masks[s] & (1 << t)))));
      const row = new Float32Array(stride);
      row.set([...x, ...active.map(Number), ...allowed, ...copies, ...capacity]);
      seats.forEach((s, i) => {
        for (const c of hands[s]) row[stride - 162 + i * 54 + c]++;
      });
      rows.push(Buffer.from(row.buffer));
    });
    if (!process.stdout.write(Buffer.concat(rows))) await once(process.stdout, 'drain');
  }
}
