// Each worker runs whole matches in-process. Only the audit receives the decks.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { choices } from '../src/ai/engine/features.ts';
import { rng } from '../src/ai/engine/rules.ts';
import { key, mix } from '../training/streams.mjs';
import { match } from '../training/match.mjs';
import { move } from './policy.mjs';
import { personality } from './gauntlet.ts';
import { choose } from './amazo.ts';
import s1 from './weights/amazo-1.json' with { type: 'json' };
import s2 from './weights/amazo-2.json' with { type: 'json' };

function policy(model, view, seed, samples) {
  if (model.includes(':')) {
    const [style, intensity] = model.split(':');
    return personality(style, view, rng(seed), Number(intensity));
  }
  switch (model) {
    case 'amazo-1':
    case 'amazo-2':
      return choose('amazo', view, seed, samples, model === 'amazo-1' ? s1 : s2);
    case 'amazo':
    case 'amazo-blind':
    case 'darwin-2':
    case 'doomsday-2':
      return choose(model, view, seed, samples);
    default:
      return move({ model, view, seed, samples });
  }
}

// Independently check every seat, winner, hand and total against the shuffled deck.
export function audit(game, history) {
  const totals = [0, 0, 0, 0];
  if (history.length !== 13) throw Error('Incomplete game');
  for (const [r, h] of history.entries()) {
    const n = 1 + Math.abs(r - 6);
    const deck = game.decks[r];
    let leader = (game.dealer + r + 1) % 4;
    const hands = [[], [], [], []];
    for (let i = 0; i < n * 4; i++) hands[(leader + i) % 4].push(deck[i]);
    const up = deck[n * 4];
    if (up !== 53 && h.trump !== (up === 52 ? -1 : Math.floor(up / 13))) throw Error('Trump');
    if (up === 53 && ![0, 1, 2, 3].includes(h.trump)) throw Error('Wizard');
    if (h.plays.length !== n) throw Error('Trick count');
    const won = [0, 0, 0, 0];
    for (const trick of h.plays) {
      if (trick.leader !== leader || trick.cards.length !== 4) throw Error('Bad trick');
      let led,
        best = -1,
        taker = leader;
      for (const [j, c] of trick.cards.entries()) {
        const seat = (leader + j) % 4,
          hand = hands[seat],
          pos = hand.indexOf(c);
        if (pos < 0) throw Error('Unheld card');
        const suit = Math.floor(c / 13);
        if (c < 52 && led >= 0 && suit !== led && hand.some((x) => Math.floor(x / 13) === led))
          throw Error('Revoke');
        hand.splice(pos, 1);
        if (led === undefined && c !== 52) led = c === 53 ? -1 : suit;
        const rank =
          c === 53 ? 50 : c === 52 ? 0 : (suit === h.trump ? 30 : suit === led ? 15 : 1) + (c % 13);
        if (rank > best) {
          best = rank;
          taker = seat;
        }
      }
      leader = taker;
      won[taker]++;
    }
    for (let s = 0; s < 4; s++) {
      if (h.scores[s] !== totals[s] || won[s] !== h.won[s]) throw Error('State mismatch');
      const diff = Math.abs(won[s] - h.bids[s]);
      totals[s] += diff ? -10 * diff : 20 + won[s] * 10;
    }
  }
  if (game.scores.some((x, s) => x !== totals[s])) throw Error('Scoring');
}

// xoshiro128** with a separate initial state for each full set of 13 hands.
function deckStream(seed) {
  let a = mix(seed),
    b = mix(seed ^ 0x8963e10a),
    c = mix(seed ^ 0x75e421f0),
    d = mix(seed ^ 0xc7935167);
  return () => {
    const x = Math.imul(b, 5),
      result = Math.imul((x << 7) | (x >>> 25), 9);
    const t = b << 9;
    c ^= a;
    d ^= b;
    b ^= c;
    a ^= d;
    c ^= t;
    d = (d << 11) | (d >>> 21);
    return (result >>> 0) / 4294967296;
  };
}

export function block([seed, names, order, decisionSeed = seed], budgets) {
  const scores = [];
  for (let rot = 0; rot < 4; rot++) {
    const seats = order.slice(rot).concat(order.slice(0, rot));
    const history = [];
    const stream = mix(decisionSeed ^ Math.imul(rot + 1, 0x9e3779b1));
    const game = match(
      deckStream(seed),
      (v) => {
        if (v.phase !== 'play' && v.bids.length) throw Error('Early reveal');
        const legal = choices(v);
        if (legal.length === 1) return legal[0];
        const model = names[seats[v.seat]];
        const action = policy(
          model,
          v,
          mix(stream ^ Math.imul(key(v), 0x85ebca6b)),
          budgets[model] ?? 64,
        );
        if (!legal.includes(action)) throw Error('Illegal action by ' + model);
        return action;
      },
      true,
      undefined,
      history,
    );
    audit(game, history);
    for (let j = 0; j < 4; j++) scores.push(game.scores[seats.indexOf(j)] / 10);
  }
  return scores;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [input, out] = process.argv.slice(2);
  const { tasks, budgets } = JSON.parse(readFileSync(input));
  const scores = new Int8Array(16 * tasks.length);
  for (const [i, task] of tasks.entries()) {
    scores.set(block(task, budgets), i * 16);
    if ((i + 1) % 500 === 0) console.log(out, (i + 1) * 4, 'audited matches');
  }
  writeFileSync(out, scores, { flag: 'wx' });
}
