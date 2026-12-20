// Shared by the self-play worker, the tournament and Hard mode. The actor
// scores legal options with one shared network per phase. No search or teachers.
import { J, W, lead, legal, suit, voids, winner, type View } from './rules.ts';

export const CONTEXT = 48,
  ACTION = 16,
  MAX_OPTIONS = 8,
  HIDDEN = 32;
export const INPUT = CONTEXT + MAX_OPTIONS * ACTION;
export type Actor = Record<View['phase'], number[]>;

export function choices(v: View): number[] {
  if (v.phase === 'trump') return [0, 1, 2, 3];
  if (v.phase === 'bid') return Array.from({ length: v.hand.length + 1 }, (_, i) => i);
  return [...new Set(legal(v.hand, v.table))];
}

// Suit- and seat-relative features. All ranks are zero based. Count summaries
// are deliberately unweighted. The networks learn which facts matter.
export function encode(v: View, moves: number[], out: Float32Array) {
  const { seat, hand, trump, table, history } = v;
  const play = v.phase === 'play';
  const n = hand.length,
    pos = (seat + 4 - v.leader) % 4;
  const size = n + history.length;
  const lengths = [0, 0, 0, 0],
    totals = [0, 0, 0, 0],
    highs = [-1, -1, -1, -1];
  const known = new Uint8Array(54);
  known[v.up]++;
  for (const t of history) for (const c of t.cards) known[c]++;
  for (const c of table) known[c]++;
  let w = 0,
    j = 0,
    aces = 0,
    kings = 0,
    high = 0,
    ranks = 0,
    peak = -1,
    lowTrump = 13;
  for (const c of hand) {
    known[c]++;
    if (c === W) {
      w++;
      continue;
    }
    if (c === J) {
      j++;
      continue;
    }
    const s = suit(c),
      r = c % 13;
    lengths[s]++;
    totals[s] += r;
    highs[s] = Math.max(highs[s], r);
    if (s === trump) lowTrump = Math.min(lowTrump, r);
    else {
      ranks += r;
      peak = Math.max(peak, r);
      if (r === 12) aces++;
      if (r === 11) kings++;
      if (r >= 9) high++;
    }
  }
  const trumps = lengths[trump] ?? 0;
  const led = lead(table);
  const need = play ? v.bids[seat] - v.won[seat] : 0;
  const current = table.length ? winner(table, trump) : -1;
  const top = table[current];
  const scores = v.scores ?? [0, 0, 0, 0];
  const ahead = scores[seat] - Math.max(...[1, 2, 3].map((i) => scores[(seat + i) % 4]));
  const round = v.round ?? 1;
  const masks = play ? voids(v) : [];
  let chasing = 0,
    remaining = 0;
  const deficits = [0, 0, 0];
  if (play)
    for (let i = 1; i <= 3; i++) {
      const other = (seat + i) % 4;
      const d = v.bids[other] - v.won[other];
      deficits[i - 1] = d;
      remaining += d;
      if (i + pos < 4 && d > 0) chasing++;
    }
  out.set([
    n / 4,
    size / 4,
    Number(n === 1),
    Number(n === 2),
    Number(pos === 0),
    pos / 3,
    Number(pos === 3),
    Number(trump < 0),
    w,
    j,
    trumps / 2,
    (totals[trump] ?? 0) / 12,
    ((highs[trump] ?? -1) + 1) / 13,
    lowTrump === 13 ? 0 : (lowTrump + 1) / 13,
    Number(trumps === 1),
    Number(trumps === 0),
    aces,
    kings,
    high / 2,
    ranks / 36,
    (peak + 1) / 13,
    Math.max(...lengths) / 4,
    lengths.filter((x) => x === 0).length / 3,
    Number(v.up === W),
    need / 2,
    Number(need === 0),
    Number(need > 0),
    Number(need >= n),
    Number(need === 1),
    remaining / 4,
    chasing / 3,
    Number(chasing === 0),
    Number(led < 0),
    Number(led === trump && trump >= 0),
    Number(top === W),
    Number(top < J && suit(top) === trump),
    top < J ? (top % 13) / 12 : 0,
    known[W] / 4,
    trump >= 0 && v.up < J ? (v.up % 13) / 12 : 0,
    history.length / 6,
    deficits[0] / 3,
    deficits[1] / 3,
    deficits[2] / 3,
    Math.tanh(ahead / 80),
    round / 13,
    Number(round === 13),
    Number(ahead >= 0),
    Number(need < 0),
  ]);
  for (let i = 0; i < moves.length; i++) {
    const a = moves[i],
      base = CONTEXT + ACTION * i;
    if (v.phase === 'bid') {
      out.set(
        [a / 2, a / n, Number(a === 0), Number(a === n), Number(a === 1), (a * a) / 16],
        base,
      );
    } else if (v.phase === 'trump') {
      out.set(
        [
          lengths[a],
          totals[a] / 12,
          (highs[a] + 1) / 13,
          Number(!lengths[a]),
          Number(lengths[a] === 1),
        ],
        base,
      );
    } else {
      const s = suit(a),
        r = a < J ? a % 13 : 0;
      let above = 0,
        shownVoid = 0;
      if (a < J) {
        for (let k = a + 1; k < 13 * (s + 1); k++) above += 1 - known[k];
        for (let k = 1; k + pos < 4; k++) if (masks[(seat + k) % 4] & (1 << s)) shownVoid++;
      }
      out.set(
        [
          Number(a === W),
          Number(a === J),
          Number(s === trump),
          Number(s === led),
          r / 12,
          Number(r === 12),
          above / 12,
          Number(above === 0 && a < J),
          (lengths[s] ?? 0) / 3,
          Number(lengths[s] === 1),
          Number(highs[s] === r),
          shownVoid / 3,
          Number(winner([...table, a], trump) === table.length),
          Number(a < J && a % 13 === lowTrump && s === trump),
          Number(a < J && s !== trump),
          Number(above <= 2 && a < J),
        ],
        base,
      );
    }
  }
}

// Packed row-major [hidden, context + action], hidden bias and readout.
// Compute the shared context only once per decision.
export function logits(weights: number[], x: Float32Array, count: number) {
  const stride = CONTEXT + ACTION,
    offset = HIDDEN * stride;
  const y = new Float64Array(count);
  for (let h = 0; h < HIDDEN; h++) {
    const start = h * stride;
    let z = weights[offset + h];
    for (let i = 0; i < CONTEXT; i++) z += weights[start + i] * x[i];
    for (let a = 0; a < count; a++) {
      let t = z;
      for (let i = 0; i < ACTION; i++)
        t += weights[start + CONTEXT + i] * x[CONTEXT + a * ACTION + i];
      if (t > 0) y[a] += t * weights[offset + HIDDEN + h];
    }
  }
  return y;
}

export function greedy(actor: Actor, view: View): number {
  const moves = choices(view);
  if (moves.length === 1) return moves[0];
  const x = new Float32Array(INPUT);
  encode(view, moves, x);
  const y = logits(actor[view.phase], x, moves.length);
  let best = 0;
  for (let i = 1; i < y.length; i++) if (y[i] > y[best]) best = i;
  return moves[best];
}
