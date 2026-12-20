// One-step counterfactual data. The gate sees an ordinary View before the
// true deal is used to label each proposed move in the offline simulator.
import { openSync, writeSync, closeSync } from 'node:fs';
import { match } from './match.mjs';
import { decide } from '../src/ai/engine/index.ts';
import { rng, winner, score } from '../src/ai/engine/rules.ts';
import { experts, proposals, CHANNELS } from '../research/ensembleInput.ts';
import { outcome } from '../research/matchWin.ts';

const panel = ['league-dqn', 'ppo', 'league-ppo', 'dqn', 'advanced'];
function stream(id, key) {
  let seed = Math.imul(id ^ key, 0x9e3779b1);
  seed = Math.imul(seed ^ (seed >>> 16), 0x85ebca6b);
  return rng(seed ^ (seed >>> 13));
}

function continuation(v, hands, action, choose) {
  const holding = hands.map((h) => h.slice());
  const state = { ...v, history: v.history.slice(), table: v.table.slice(), won: v.won.slice() };
  const act = (seat, phase) => choose({ ...state, phase, seat, hand: holding[seat] });
  if (v.phase === 'trump') state.trump = action;
  if (v.phase !== 'play') {
    state.bids = holding.map((_, s) =>
      v.phase === 'bid' && s === v.seat ? action : act(s, 'bid'),
    );
  }
  let first = v.phase === 'play';
  while (holding[v.seat].length || state.table.length) {
    const s = (state.leader + state.table.length) % 4,
      hand = holding[s];
    const card = first ? action : hand.length === 1 ? hand[0] : act(s, 'play');
    first = false;
    const i = hand.indexOf(card);
    if (i < 0) throw new Error('Counterfactual card missing');
    hand.splice(i, 1);
    state.table.push(card);
    if (state.table.length === 4) {
      state.history.push({ leader: state.leader, cards: state.table });
      state.leader = (state.leader + winner(state.table, state.trump)) % 4;
      state.won[state.leader]++;
      state.table = [];
    }
  }
  const bid = state.bids[v.seat];
  return [score(bid, state.won[v.seat]), outcome(v)(bid, state.bids, state.won)];
}

const [path, firstId, games, samples] = process.argv.slice(2);
if (![firstId, games, samples].every((s) => Number.isInteger(+s) && +s > 0))
  throw new Error('Expected OUTPUT START_ID GAMES SEARCH_BUDGET');
const fd = openSync(path, 'wx');
let count = 0;
try {
  for (let game = 0; game < +games; game++) {
    const id = +firstId + game;
    const seat = stream(id, 0x412fa);
    const styles = Array.from({ length: 4 }, () => panel[Math.floor(seat() * panel.length)]);
    const search = stream(id, 0x2ad716);
    const choose = (v) =>
      decide(styles[v.seat], v, () => {
        throw new Error('Stochastic continuation');
      });
    const checks = [];
    const result = match(stream(id, 0), choose, false, (v, hands) => {
      const row = proposals(v, search, +samples);
      if (!row.actions) return;
      if (!count)
        writeSync(
          fd,
          JSON.stringify({
            experts,
            panel,
            firstId: +firstId,
            games: +games,
            samples: +samples,
            width: row.context.length,
            channels: CHANNELS,
          }) + '\n',
        );
      const targets = new Map();
      for (const a of new Set(row.actions)) targets.set(a, continuation(v, hands, a, choose));
      const results = row.actions.flatMap((a) => targets.get(a));
      // If the acting policy is also an expert, the proposed continuation
      // must reproduce that player's actual result in this hand.
      const expert = experts.indexOf(styles[v.seat]);
      if (expert >= 0) checks.push([v.round - 1, v.seat, results[2 * expert]]);
      const packed = new Float32Array([
        game,
        v.round,
        ...row.context,
        ...row.support.flat(),
        ...results,
      ]);
      writeSync(fd, Buffer.from(packed.buffer));
      count++;
    });
    for (const [round, player, points] of checks) {
      if (result.points[round][player] !== points) throw new Error('Continuation replay mismatch');
    }
    if ((game + 1) % 128 === 0) console.error(game + 1, '/', games, count, 'disagreements');
  }
} finally {
  closeSync(fd);
}
console.error(count, 'disagreements in', games, 'games');
