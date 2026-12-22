// The simulator supplies counterfactual rewards. The model sees the normal
// observation truncated immediately before each choice, with bids masked.
import { readFileSync, openSync, writeSync, closeSync } from 'node:fs';
import { choices, encode, INPUT } from '../src/ai/engine/features.ts';
import { winner, score } from '../src/ai/engine/rules.ts';
import ppo from '../src/ai/engine/ppo-actor.json' with { type: 'json' };
import self from '../research/weights/ascent.json' with { type: 'json' };
import { mix } from './streams.mjs';

const [root, part] = process.argv.slice(2);
if (!root || !/^[0-3]$/.test(part)) throw Error('Expected output directory and shard 0–3');
const { instance } = await WebAssembly.instantiate(readFileSync('runs/challenge/practice.wasm'),
  { env: { exp: Math.exp, tanh: Math.tanh } });
const sim = instance.exports;
const packed = new Float32Array(sim.memory.buffer, sim.weights(), 6336);
[ppo.bid, ppo.play, self].forEach((x, i) => packed.set(x, 2112 * i));
sim.init();

const fd = openSync(root + '/' + part + '.bin', 'wx');
const row = new Float32Array(INPUT + 20);
const stride = 40 + 8 * 42;
const ids = [0, 1, 2, 3];
const count = 8192;
let examples = 0;
for (let id = count * Number(part); id < count * (1 + Number(part)); ++id) {
  const me = id % 4;
  const address = sim.practice(mix(71000000 + id), mix(71500000 + id), me);
  const game = new Int32Array(sim.memory.buffer, address, 13 * stride);
  const totals = [0, 0, 0, 0]; // final scores on the sampled trajectory
  for (let i = 0; i < 13; ++i)
    for (const s of ids) totals[s] += game[stride * i + 35 + s];
  const scores = [0, 0, 0, 0];
  for (let i = 0; i < 13; ++i) {
    const data = game.subarray(stride * i, stride * (i + 1));
    const size = 1 + Math.abs(i - 6);
    const [up, trump, opening, ...bids] = Array.from(data.subarray(0, 7));
    const history = [], hand = [], won = [0, 0, 0, 0];
    let leader = opening;
    for (let k = 0; k < size; ++k) {
      const cards = Array.from(data.subarray(7 + 4*k, 11 + 4*k));
      hand.push(cards[(4 + me - leader) % 4]);
      history.push({ leader, cards });
      leader = (leader + winner(cards, trump)) % 4;
      won[leader]++;
    }
    for (const s of ids)
      if (score(bids[s], won[s]) !== data[35+s]) throw Error('Incorrect practice score');
    for (let j = 0; j < data[39]; ++j) {
      const branch = data.subarray(40 + 42*j);
      const [start, n] = branch;
      const bidding = start === -1;
      const k = bidding ? 0 : start >> 2;
      const prior = history.slice(0, k);
      const taken = [0, 0, 0, 0];
      for (const trick of prior) taken[(trick.leader + winner(trick.cards, trump)) % 4]++;
      const view = {
        phase: bidding ? 'bid' : 'play', round: i+1, seat: me, scores,
        up, trump, hand: hand.slice(k).sort((a,b) => a-b), leader: history[k].leader,
        history: prior, table: bidding ? [] : history[k].cards.slice(0, start%4),
        bids: bidding ? [] : bids, won: taken,
      };
      const moves = choices(view);
      if (n !== moves.length || moves.some((m, a) => m !== branch[2+a]))
        throw Error('Inconsistent legal actions');
      row.fill(0);
      encode(view, moves, row);
      row.set([n, +bidding, id, i+1], INPUT);
      for (let a = 0; a < n; ++a) {
        const delta = branch.subarray(10 + 4*a, 14 + 4*a);
        const finish = ids.map(s => totals[s] - data[35+s] + delta[s]);
        const top = Math.max(...finish);
        row[INPUT+4+a] = (4 * delta[me] - delta[0]-delta[1]-delta[2]-delta[3]) / 3;
        row[INPUT+12+a] = finish[me] === top ? 1 / finish.filter(x => x === top).length : 0;
      }
      writeSync(fd, row);
      examples++;
    }
    for (const s of ids) scores[s] += data[35+s];
  }
  if ((id+1)%1024 === 0) console.log(id+1, examples);
}
closeSync(fd);
