// Distill the original self-play actor into fast simulation rules.
// There are no evaluation players or scripted styles in this dataset.
import { closeSync, openSync, writeSync } from 'node:fs';
import { match } from './match.mjs';
import { mix } from './streams.mjs';
import { greedy } from '../src/ai/engine/ppo.ts';
import actor from '../src/ai/engine/ppo-actor.json' with { type: 'json' };
import { choices } from '../src/ai/engine/features.ts';
import { rng, winner } from '../src/ai/engine/rules.ts';
import { bidRow, playRow, BID_WIDTH, PLAY_WIDTH } from '../research/cellFeatures.ts';

const [prefix, offset] = process.argv.slice(2);
if (!prefix || !Number.isSafeInteger(Number(offset)))
  throw Error('Pass a file prefix and start seed');
function writer(name, width) {
  const fd = openSync(prefix + '-' + name + '.bin', 'wx');
  const buffer = new Int16Array(4096 * (width + 1));
  let n = 0;
  function flush() {
    if (n) writeSync(fd, Buffer.from(buffer.buffer, 0, n * 2));
    n = 0;
  }
  return {
    add(x, y) {
      buffer.set(x, n);
      n += width;
      buffer[n++] = y;
      if (n === buffer.length) flush();
    },
    close() {
      flush();
      closeSync(fd);
    },
  };
}
const bid = writer('bid', BID_WIDTH),
  play = writer('play', PLAY_WIDTH);
const x = new Int16Array(BID_WIDTH),
  y = new Int16Array(PLAY_WIDTH);
for (let k = 0; k < 2048; k++) {
  const seed = Number(offset) + k,
    random = rng(mix(seed ^ 0xab531));
  match(rng(mix(seed)), (v) => {
    const moves = choices(v);
    if (moves.length === 1) return moves[0];
    const best = greedy(actor, v),
      pos = (v.seat - v.leader + 4) % 4;
    if (v.phase === 'bid') {
      bidRow(x, v.hand, v.trump, pos);
      bid.add(x, best);
    } else if (v.phase === 'play') {
      const top = pos ? v.table[winner(v.table, v.trump)] : -1;
      let chasing = 0,
        remaining = 0;
      for (let i = 1; i <= 3; i++) {
        const s = (v.seat + i) % 4;
        const d = v.bids[s] - v.won[s];
        remaining += d;
        if (i + pos < 4 && d > 0) chasing++;
      }
      for (const alt of moves)
        if (alt !== best) {
          playRow(
            y,
            v.hand,
            v.trump,
            pos,
            top,
            v.bids[v.seat] - v.won[v.seat],
            chasing,
            remaining,
            Math.min(alt, best),
            Math.max(alt, best),
          );
          play.add(y, +(best > alt));
        }
    }
    return random() < 0.1 ? moves[Math.floor(random() * moves.length)] : best;
  });
}
bid.close();
play.close();
