// Cold-start, observations, and legal play on deals outside every tournament.
import assert from 'node:assert/strict';
import { match } from '../../training/match.mjs';
import { choices } from '../../src/ai/engine/features.ts';
import { rng } from '../../src/ai/engine/rules.ts';
import { move } from '../policy.mjs';

const model = process.argv[2] ?? 'cell-2';
const decide = (view, seed) => move({ model, view, seed, samples: 2 });
const start = {
  round: 1,
  seat: 0,
  phase: 'bid',
  leader: 1,
  scores: [0, 0, 0, 0],
  hand: [0, 1, 5, 14, 39, 52, 53],
  bids: [],
  table: [],
  history: [],
  results: [],
  trump: 2,
  up: 28,
  won: [0, 0, 0, 0],
};
const seed = 19470;
const answer = decide(start, seed);
const hidden = {
  results: [{ bids: [1, 3, 2, 1], won: [2, 2, 2, 1] }],
  bids: [0, 1, 4, 5],
  names: ['a', 'b', 'c', 'd'],
  field: 'gauntlet',
  stock: [40],
  hands: [[25], [53], [52], [34]],
};
let calls = 0;
const phases = new Set();
for (let i = 0; i < 6; i++) {
  const draws = rng(238 + i);
  match(
    rng(37_090_000 + i),
    (v) => {
      const moves = choices(v),
        before = JSON.stringify(v);
      const key = (draws() * 4294967296) >>> 0;
      const a = decide(v, key);
      phases.add(v.phase);
      assert(moves.includes(a));
      assert.equal(JSON.stringify(v), before);
      assert.equal(
        decide(
          {
            ...v,
            ...hidden,
            bids: v.phase === 'play' ? v.bids : hidden.bids,
            results: v.results.concat(hidden.results),
          },
          key,
        ),
        a,
      );
      calls++;
      return a;
    },
    false,
    undefined,
    [],
  );
  assert.equal(decide({ ...start, ...hidden }, seed), answer);
  assert.equal(decide(start, seed), answer);
}
assert.deepEqual([...phases].sort(), ['bid', 'play', 'trump']);
console.log(model, calls, 'decisions checked');
