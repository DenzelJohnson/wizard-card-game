import { match } from '../../training/match.mjs';
import { rng, lead, winner, voids } from '../../src/ai/engine/rules.ts';
import { choices, encode, INPUT } from '../../src/ai/engine/features.ts';
import { logits } from '../../src/ai/engine/ppo.ts';
import net from '../../src/ai/engine/ppo-actor.json' with { type: 'json' };
import fs from 'node:fs';
import assert from 'node:assert/strict';
const { exports: e } = new WebAssembly.Instance(
  new WebAssembly.Module(fs.readFileSync(process.argv[2])),
  { env: Math },
);
const x = new Float32Array(e.memory.buffer, e.weights(), 6336),
  io = new Int32Array(e.memory.buffer, e.frame(), 1024);
x.set(net.bid);
x.set(net.play, 2112);
e.init();
let err = 0,
  n = 0;
const r = rng(997);
for (let game = 0; game < 50; game++) {
  const counts = Array.from({ length: 13 }, () => [0, 0]);
  match(r, (v) => {
    const a = choices(v);
    if (v.phase !== 'trump') {
      io.fill(0);
      const cards = v.history.flatMap((t) => t.cards).concat(v.table);
      io.set([+(v.phase === 'play'), v.seat], 0);
      io.set(
        [
          v.history.length + v.hand.length,
          v.trump,
          v.up,
          v.round,
          v.history[0]?.leader ?? v.leader,
          cards.length,
          ...v.scores,
          ...v.bids,
        ],
        8,
      );
      io.set(cards, 22);
      io.set([v.hand.length, ...v.hand], 50);
      e.probe();
      assert.deepEqual(
        [...io.slice(100, 112)],
        [
          a.length,
          v.leader,
          lead(v.table),
          v.table[winner(v.table, v.trump)] ?? -1,
          ...v.won,
          ...voids(v),
        ],
      );
      assert.deepEqual([...io.slice(112, 112 + a.length)], a);
      const encoded = new Float32Array(INPUT);
      encode(v, a, encoded);
      const y = logits(net[v.phase], encoded, a.length);
      for (let k = 0; k < a.length; k++) err = Math.max(err, Math.abs(y[k] - x[k]));
      counts[v.round - 1][+(v.phase === 'play')]++;
      n++;
    }
    return a[Math.floor(r() * a.length)];
  });
  const expected = [7, 6, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6, 7].map((size) => [4, size * 4]);
  assert.deepEqual(counts, expected);
  assert.equal(n, (game + 1) * expected.flat().reduce((a, b) => a + b, 0));
}
console.log('Checked 50 full games and per-round action counts, max error', err);
assert(err < 0.001);
