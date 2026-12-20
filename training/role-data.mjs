import { openSync, writeSync, closeSync } from 'node:fs';
import { match } from './match.mjs';
import { continuation } from './hand-replay.mjs';
import { roleInput, ROLE_WIDTH } from '../research/roleInput.ts';
import { decide } from '../src/ai/engine/base.ts';
import { rng, W, deck } from '../src/ai/engine/rules.ts';

const [path, offset, count] = process.argv.slice(2);
const start = Number(offset),
  games = Number(count);
if (![games, start].every((n) => Number.isSafeInteger(n) && n > 0))
  throw Error('Expected path, start and games');
const phases = ['trump', 'bid', 'play'];
const styles = ['league-dqn', 'league-ppo', 'ppo', 'advanced', 'intermediate'];
function stream(id, salt) {
  let n = Math.imul(id ^ salt, 0x9e3779b1);
  n = Math.imul(n ^ (n >>> 16), 0x85ebca6b);
  return rng(n ^ (n >>> 13));
}
const fd = openSync(path, 'wx');
const stats = { start, games, width: ROLE_WIDTH, decisions: [0, 0, 0], rows: 0, verified: 0 };
try {
  for (let i = 0; i < games; i++) {
    const id = start + i,
      seat = id % 4;
    const schedule = stream(id, 0x354d),
      search = stream(id, 0x811c);
    const players = Array.from({ length: 4 }, () => styles[Math.floor(schedule() * styles.length)]);
    players[seat] = styles[Math.floor(schedule() * 3)];
    const choose = (v) =>
      decide(players[v.seat], v, () => {
        throw Error('Stochastic continuation');
      });
    const audit = [];
    let group = 0;
    function record(v, hands, original) {
      const { moves, rows } = roleInput(v, search);
      if (moves.length < 2) return;
      const phase = phases.indexOf(v.phase);
      const actual = original && choose(v);
      stats.decisions[phase]++;
      for (let j = 0; j < moves.length; j++) {
        const [points, value] = continuation(v, hands, moves[j], choose);
        if (original && actual === moves[j]) audit.push([v.round - 1, v.seat, points]);
        const row = new Float32Array([id, group, phase, moves[j], points, value, ...rows[j]]);
        writeSync(fd, Buffer.from(row.buffer));
        stats.rows++;
      }
      group++;
    }
    const result = match(stream(id, 0x4b5c), choose, false, (v, hands) => {
      if (v.phase === 'trump' || (v.seat === seat && (v.phase === 'bid' || v.hand.length > 1))) {
        record(v, hands, true);
      }
    });
    for (const [round, player, points] of audit) {
      if (result.points[round][player] !== points) throw Error('Incorrect replay');
      stats.verified++;
    }
    // Draw extra independent hands conditional on a Wizard upcard. Each takes
    // its scoreboard from the start of a real round in this same data split.
    const deal = stream(id, 0xc127);
    for (let k = 0; k < 4; k++) {
      const round = 1 + Math.floor(deal() * 13),
        size = 1 + Math.abs(round - 7);
      const dealer = (result.dealer + round - 1) % 4;
      const cards = deck.slice(0, -1);
      if (deck.at(-1) !== W) throw Error('Expected Wizard');
      const hands = [[], [], [], []];
      for (let j = 0; j < 4 * size; j++) {
        const r = j + Math.floor(deal() * (cards.length - j));
        [cards[j], cards[r]] = [cards[r], cards[j]];
        hands[(dealer + 1 + j) % 4].push(cards[j]);
      }
      for (const h of hands) h.sort((a, b) => a - b);
      const scores = hands.map((_, s) =>
        result.points.slice(0, round - 1).reduce((acc, p) => acc + p[s], 0),
      );
      record(
        {
          phase: 'trump',
          seat: dealer,
          hand: hands[dealer],
          round,
          scores,
          up: W,
          trump: -1,
          leader: (dealer + 1) % 4,
          table: [],
          bids: [],
          won: [0, 0, 0, 0],
          history: [],
        },
        hands,
        false,
      );
    }
    if ((i + 1) % 128 === 0) console.log(i + 1, stats.decisions, stats.verified);
  }
} finally {
  closeSync(fd);
}
if (stats.verified + 4 * games !== stats.decisions.reduce((a, b) => a + b))
  throw Error('Incomplete audit');
console.log(JSON.stringify(stats));
