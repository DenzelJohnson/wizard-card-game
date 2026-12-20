// A worker owns its own random streams. Use the shipped rules and actor for
// every action, keeping private hands and the deal stream outside the policy.
import { createInterface } from 'node:readline';
import { SEVEN_HANDS } from '../src/game/format.ts';
import { deck, W, J, rng, suit, score, winner } from '../src/ai/engine/rules.ts';
import {
  choices,
  encode,
  logits,
  INPUT,
  HIDDEN,
  ACTION,
  MAX_OPTIONS,
  CONTEXT,
} from '../src/ai/engine/ppo.ts';

const phases = ['trump', 'bid', 'play'];
// Per row: phase, legal count, sampled index, old log probability, hand
// points, and final win credit, followed by padded observation features.
const stride = INPUT + 6;
const maxActions = SEVEN_HANDS.reduce((total, size) => total + 1 + 4 + 4 * size, 0);

function match(deal, decide, audit) {
  const scores = [0, 0, 0, 0],
    dealer = Math.floor(deal() * 4);
  const points = [],
    decks = [];
  let hits = 0;
  for (const [i, size] of SEVEN_HANDS.entries()) {
    const cards = deck.slice();
    for (let k = 59; k > 0; k--) {
      const j = Math.floor(deal() * (k + 1));
      [cards[k], cards[j]] = [cards[j], cards[k]];
    }
    if (audit) decks.push(cards);
    const button = (dealer + i) % 4,
      first = (button + 1) % 4;
    const hands = [[], [], [], []];
    for (let k = 0; k < 4 * size; k++) hands[(first + k) % 4].push(cards[k]);
    for (const h of hands) h.sort((a, b) => a - b);
    const up = cards[4 * size];
    const v = {
      round: i + 1,
      scores,
      up,
      leader: first,
      table: [],
      bids: [],
      won: [0, 0, 0, 0],
      history: [],
      trump: up < J ? suit(up) : -1,
    };
    const act = (seat, phase) => decide({ ...v, phase, seat, hand: hands[seat] });
    if (up === W) v.trump = act(button, 'trump');
    // Construct the array before assigning it so no bidder sees earlier bids.
    v.bids = hands.map((_, seat) => act(seat, 'bid'));
    for (let k = 0; k < size; k++) {
      for (let p = 0; p < 4; p++) {
        const seat = (v.leader + p) % 4,
          card = act(seat, 'play');
        hands[seat].splice(hands[seat].indexOf(card), 1);
        v.table.push(card);
      }
      v.history.push({ leader: v.leader, cards: v.table });
      v.leader = (v.leader + winner(v.table, v.trump)) % 4;
      v.won[v.leader]++;
      v.table = [];
    }
    points.push(
      v.bids.map((bid, s) => {
        const delta = score(bid, v.won[s]);
        scores[s] += delta;
        if (bid === v.won[s]) hits++;
        return delta;
      }),
    );
  }
  return { dealer, decks, points, scores, hits };
}

function rollout({ games, seed, actor }) {
  const data = new Float32Array(games * maxActions * stride);
  let total = 0,
    hits = 0,
    rows = 0;
  const deal = rng(seed),
    sample = rng(seed ^ 0x92e49125);
  for (let g = 0; g < games; g++) {
    const begin = rows;
    const result = match(
      deal,
      (view) => {
        const actions = choices(view);
        if (actions.length === 1) return actions[0];
        const base = stride * rows++;
        const x = data.subarray(base + 6, base + stride);
        encode(view, actions, x);
        const y = logits(actor[view.phase], x, actions.length);
        const peak = Math.max(...y);
        let sum = 0;
        for (let i = 0; i < y.length; i++) sum += y[i] = Math.exp(y[i] - peak);
        let index = 0,
          r = sample() * sum;
        while (index + 1 < actions.length && r >= y[index]) r -= y[index++];
        data.set(
          [
            phases.indexOf(view.phase),
            actions.length,
            index,
            Math.log(y[index] / sum),
            view.round - 1,
            view.seat,
          ],
          base,
        );
        return actions[index];
      },
      false,
    );
    const best = Math.max(...result.scores);
    const tied = result.scores.filter((s) => s === best).length;
    for (let k = begin; k < rows; k++) {
      const b = k * stride,
        round = data[b + 4],
        seat = data[b + 5];
      data[b + 4] = result.points[round][seat];
      data[b + 5] = result.scores[seat] === best ? 1 / tied : 0;
    }
    total += result.scores.reduce((a, b) => a + b);
    hits += result.hits;
  }
  process.stdout.write(JSON.stringify({ rows, total, hits }) + '\n');
  process.stdout.write(Buffer.from(data.buffer, 0, rows * stride * 4));
}

if (process.argv.includes('--audit')) {
  const random = rng(1257);
  for (let seed = 1; seed <= 16; seed++) {
    const actions = [];
    const result = match(
      rng(seed),
      (v) => {
        const legal = choices(v),
          choice = legal[Math.floor(random() * legal.length)];
        actions.push([v.seat, v.phase, legal, choice, v.scores.slice(), v.bids.slice()]);
        return choice;
      },
      true,
    );
    console.log(JSON.stringify({ ...result, actions }));
  }
} else {
  process.stdout.write(
    JSON.stringify({
      phases,
      stride,
      hidden: HIDDEN,
      context: CONTEXT,
      action: ACTION,
      options: MAX_OPTIONS,
    }) + '\n',
  );
  for await (const line of createInterface({ input: process.stdin })) rollout(JSON.parse(line));
}
