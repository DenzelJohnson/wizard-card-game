// Project Cell. No table identifier, opponent names, persistent profiles, or
// saved state. Reconstruct every belief from this player's current observation.
import { choices, encode, INPUT } from '../src/ai/engine/features.ts';
import { logits } from '../src/ai/engine/ppo.ts';
import ppo from '../src/ai/engine/ppo-actor.json' with { type: 'json' };
import { exactOne } from '../src/ai/engine/exact.ts';
import {
  J,
  W,
  lead,
  pool,
  rng,
  score,
  suit,
  voids,
  winner,
  type View,
  type Random,
} from '../src/ai/engine/rules.ts';
import { bidRow, playRow, beats, BID_WIDTH, PLAY_WIDTH, type Row } from './cellFeatures.ts';
import trees from './weights/cell.json' with { type: 'json' };

export function predict(nodes: number[], x: Row) {
  let i = 0;
  while (nodes[i] >= 0) i = nodes[i + (x[nodes[i]] <= nodes[i + 1] ? 2 : 3)];
  return nodes[i + 1];
}

function bid(x: Row, hand: number[], trump: number, pos: number) {
  bidRow(x, hand, trump, pos);
  return Math.min(hand.length, predict(trees.bid, x));
}

// Duel the available actions in rank order, retaining the preferred card.
function play(
  x: Row,
  hand: number[],
  trump: number,
  leader: number,
  pos: number,
  led: number,
  top: number,
  bids: number[],
  won: number[],
) {
  if (hand.length === 1) return hand[0];
  let follow = false;
  if (led >= 0) for (const c of hand) if (suit(c) === led) follow = true;
  const seat = (leader + pos) % 4;
  let chasing = 0,
    remaining = 0;
  for (let i = 1; i <= 3; i++) {
    const s = (seat + i) % 4,
      d = bids[s] - won[s];
    remaining += d;
    if (i + pos < 4 && d > 0) chasing++;
  }
  let best = -1;
  for (const c of hand) {
    if (follow && c < J && suit(c) !== led) continue;
    if (best < 0) best = c;
    else if (c !== best) {
      playRow(x, hand, trump, pos, top, bids[seat] - won[seat], chasing, remaining, best, c);
      if (predict(trees.play, x)) best = c;
    }
  }
  return best;
}

export function currentMatch(v: View) {
  // A fresh seat starts at a neutral prior. Ignore metadata beyond the
  // completed score sheet, even if a caller supplies extra fields.
  const prior = v.results?.slice(0, Math.max(0, (v.round ?? 1) - 1)) ?? [];
  return [0, 1, 2, 3].map((s) => {
    let bias = 0,
      miss = 0;
    for (const h of prior) {
      const off = h.bids[s] - h.won[s];
      bias += Math.max(-2, Math.min(2, off));
      miss += Math.abs(off);
    }
    return {
      bias: Math.max(-0.8, Math.min(0.8, bias / (5 + prior.length))),
      noise: Math.min(1, (miss + 2) / (prior.length + 5)),
    };
  });
}

interface Particle {
  hands: number[][];
  bids: number[];
  weight: number;
}
const ascending = (a: number, b: number) => a - b;

// Build a record of what each opponent could see just before their actions.
// In a hypothesized deal, the original hand is the remaining cards plus the
// cards already played by that seat. All observed off-suit plays constrain it.
function sampler(v: View, random: Random) {
  const masks = voids(v),
    unseen = pool(v),
    profiles = currentMatch(v);
  const open = v.history[0]?.leader ?? v.leader,
    dealer = (open + 3) % 4;
  const known: number[][] = [[], [], [], []],
    won = [0, 0, 0, 0];
  const past: {
    s: number;
    leader: number;
    pos: number;
    c: number;
    led: number;
    top: number;
    won: number[];
  }[] = [];
  for (const { leader, cards } of [...v.history, { leader: v.leader, cards: v.table }]) {
    let led = -1,
      top = -1;
    for (let pos = 0; pos < cards.length; pos++) {
      const s = (leader + pos) % 4,
        c = cards[pos];
      if (s !== v.seat) {
        known[s].push(c);
        past.push({ s, leader, pos, c, led, top, won: won.slice() });
      }
      if (led < 0 && top !== W && c < J) led = suit(c);
      if (beats(c, top, v.trump)) top = c;
    }
    if (cards.length === 4) won[(leader + winner(cards, v.trump)) % 4]++;
  }
  const bx = new Int16Array(BID_WIDTH),
    px = new Int16Array(PLAY_WIDTH);
  return (): Particle | null => {
    const hands: number[][] = [[], [], [], []],
      cards = unseen.slice(),
      bids = v.bids.slice();
    hands[v.seat] = v.hand;
    let weight = 1;
    for (let d = 1; d <= 3; d++) {
      const s = (v.seat + d) % 4,
        n = v.hand.length - Number(d >= 4 - v.table.length);
      for (let i = 0; i < n; i++) {
        const j = Math.floor(random() * cards.length),
          c = cards[j];
        if (masks[s] & (1 << suit(c))) return null;
        hands[s].push(c);
        cards[j] = cards[cards.length - 1];
        cards.pop();
      }
      hands[s].sort(ascending);
      const initial = hands[s].concat(known[s]);
      const expected = bid(bx, initial, v.trump, (s - open + 4) % 4);
      if (v.up === W && s === dealer && !initial.some((c) => suit(c) === v.trump)) weight *= 0.35;
      const { bias, noise } = profiles[s];
      if (v.phase === 'bid') {
        // Secret opponent bids are sampled independently of our proposed bid.
        const r = random(),
          drift = bias + (r < 0.12 ? -1 : r > 0.88 ? 1 : 0);
        bids[s] = Math.max(0, Math.min(initial.length, expected + Math.floor(drift + random())));
      } else {
        const error = v.bids[s] - expected - bias;
        weight /= 1 + (5 - 3 * noise) * error * error;
      }
    }
    if (past.length) {
      const replay = hands.map((h, s) => h.concat(known[s]).sort(ascending));
      for (const step of past) {
        const { s, leader, pos, c, led, top, won } = step;
        const expected = play(px, replay[s], v.trump, leader, pos, led, top, bids, won);
        if (expected !== c) weight *= 0.38 + 0.34 * profiles[s].noise;
        replay[s].splice(replay[s].indexOf(c), 1);
      }
    }
    return { hands, bids, weight };
  };
}

// Point differences matter through their effect on the chance of finishing
// first. In the last round use the exact split credit, even in a multiway tie.
export function utility(v: View) {
  const round = v.round ?? 1,
    scores = v.scores ?? [0, 0, 0, 0],
    me = v.seat;
  const scale = 14 * Math.sqrt(Math.max(1, 13 - round));
  const totals = [0, 0, 0, 0];
  function share(t: number[]) {
    if (round === 13) {
      const max = Math.max(...t);
      return t[me] === max ? 1 / t.filter((x) => x === max).length : 0;
    }
    let denom = 0;
    for (let s = 0; s < 4; s++) denom += Math.exp((t[s] - t[me]) / scale);
    return 1 / denom;
  }
  const p = share(scores),
    factor = round === 13 ? 100 : scale / Math.max(0.04, p * (1 - p));
  return (bids: number[], won: number[]) => {
    for (let s = 0; s < 4; s++) totals[s] = scores[s] + score(bids[s], won[s]);
    return (share(totals) - p) * factor;
  };
}

function rollout(v: View, w: Particle, action: number, x: Row, payoff: ReturnType<typeof utility>) {
  const hands = w.hands.map((h) => h.slice()),
    won = v.won.slice(),
    bids = w.bids.slice();
  let leader = v.leader,
    pos = v.table.length,
    led = lead(v.table);
  let first = v.phase === 'play';
  if (!first) bids[v.seat] = action;
  let taker = pos ? (leader + winner(v.table, v.trump)) % 4 : leader;
  let top = pos ? v.table[(taker - leader + 4) % 4] : -1;
  while (hands[v.seat].length) {
    for (; pos < 4; pos++) {
      const seat = (leader + pos) % 4,
        hand = hands[seat];
      const c = first ? action : play(x, hand, v.trump, leader, pos, led, top, bids, won);
      first = false;
      if (led < 0 && top !== W && c < J) led = suit(c);
      if (beats(c, top, v.trump)) {
        top = c;
        taker = seat;
      }
      hand.splice(hand.indexOf(c), 1);
    }
    won[taker]++;
    leader = taker;
    pos = 0;
    led = -1;
    top = -1;
  }
  return payoff(bids, won);
}

export function cell(input: View, seed: number, samples = 64) {
  const v = input.phase === 'play' || !input.bids.length ? input : { ...input, bids: [] };
  const moves = choices(v);
  if (moves.length === 1) return moves[0];
  if (v.phase === 'bid' && v.hand.length === 1) return Number(exactOne(v) > 3 / 7);
  const x = new Float32Array(INPUT);
  encode(v, moves, x);
  const prior = logits(ppo[v.phase], x, moves.length),
    peak = Math.max(...prior);
  const fallback = moves[prior.indexOf(peak)];
  if (v.phase === 'trump') return fallback;
  const random = rng(seed),
    draw = sampler(v, random);
  const count = samples * (v.phase === 'bid' || v.round === 13 ? 3 : 2);
  const target = v.phase === 'bid' ? count : 3 * count;
  const worlds: Particle[] = [];
  let total = 0;
  for (let i = 0; i < target * 12 && worlds.length < target; i++) {
    const w = draw();
    if (!w) continue;
    total += w.weight;
    w.weight = total;
    worlds.push(w);
  }
  if (!worlds.length) return fallback;
  // Systematic resampling. Every candidate gets the same plausible worlds.
  const payoff = utility(v),
    sum = new Float64Array(moves.length),
    px = new Int16Array(PLAY_WIDTH);
  let k = 0;
  const shift = random();
  for (let i = 0; i < count; i++) {
    const edge = ((i + shift) * total) / count;
    while (k + 1 < worlds.length && worlds[k].weight < edge) k++;
    for (let a = 0; a < moves.length; a++) sum[a] += rollout(v, worlds[k], moves[a], px, payoff);
  }
  let best = fallback,
    high = -Infinity;
  for (let a = 0; a < moves.length; a++) {
    const bonus = v.round === 13 ? 0 : v.phase === 'bid' ? 2.2 : 1.25;
    const value = sum[a] / count + bonus * Math.expm1((prior[a] - peak) / 6);
    if (value > high || (value === high && moves[a] === fallback)) {
      high = value;
      best = moves[a];
    }
  }
  return best;
}
