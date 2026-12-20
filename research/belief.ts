import { suit, type View } from '../src/ai/engine/rules.ts';
import { evidence, WIDTH } from './beliefFeatures.ts';
import weights from './weights/belief.json' with { type: 'json' };

type Evidence = ReturnType<typeof evidence>;

function linear(w: number[], bias: number, x: Float32Array, start = 0) {
  let z = bias;
  for (let k = 0; k < w.length; k++) z += w[k] * x[start + k];
  return z;
}

// Unnormalized log odds against leaving a card in stock. A single network
// evaluates all owners and suits. Special-card scores average over suits.
function potentials({ x, active }: Evidence) {
  const h = new Float32Array(weights['0.bias'].length);
  return active.map((use, i) => {
    const out = new Float64Array(54);
    if (!use) return out;
    for (let t = 0; t < 4; t++) {
      const offset = (4 * i + t) * WIDTH;
      for (let j = 0; j < h.length; j++) {
        h[j] = Math.max(0, linear(weights['0.weight'][j], weights['0.bias'][j], x, offset));
      }
      for (let j = 0; j < 15; j++) {
        const z = linear(weights['2.weight'][j], weights['2.bias'][j], h);
        if (j < 13) out[13 * t + j] = z;
        else out[39 + j] += z / 4;
      }
    }
    return out.map((z) => Math.max(-6, Math.min(6, z)));
  });
}

// The caller samples uniformly from legal deals, enforcing voids and hand
// sizes. Score just the proposed opponents' hands. A common centering term
// (independent draws approximation) keeps the clip useful across hand sizes.
export function belief(v: View): (hands: number[][]) => number {
  const e = evidence(v);
  if (!e.active.some(Boolean)) return () => 1;
  const values = potentials(e);
  let center = 0;
  for (let i = 0; i < 3; i++) {
    if (!e.active[i] || e.capacity[i] === 0) continue;
    let sum = 0,
      count = 0;
    for (let c = 0; c < 54; c++) {
      if (e.masks[e.seats[i]] & (1 << suit(c))) continue;
      values[i][c] *= 0.65;
      sum += e.copies[c] * Math.exp(values[i][c]);
      count += e.copies[c];
    }
    center += e.capacity[i] * Math.log(sum / count);
  }
  return (hands) => {
    let logWeight = -center;
    for (let i = 0; i < 3; i++) {
      for (const c of hands[e.seats[i]]) logWeight += values[i][c];
    }
    return Math.exp(Math.max(-2.5, Math.min(2.5, logWeight)));
  };
}

// Exact marginals of the *untempered* model over all legal allocations.
// Result[owner][card] is the chance for one unseen physical copy. Owners
// 0..3 are absolute seats, 4 is stock. Fully visible card types get zeros.
// This diagnostic stays off the search path.
export function marginals(v: View, model: 'learned' | 'uniform' = 'learned'): Float64Array[] {
  const e = evidence(v);
  const { seats, capacity, masks, copies } = e;
  const scores = model === 'learned' ? potentials(e) : null;
  const cards: number[] = [];
  copies.forEach((n, c) => {
    for (let j = 0; j < n; j++) cards.push(c);
  });
  const factors = seats.map((s, i) =>
    cards.map((c) => (masks[s] & (1 << suit(c)) ? 0 : Math.exp(scores?.[i][c] ?? 0))),
  );

  // Mixed-radix state = number of cards assigned to each of three players.
  // Leaving a card in stock is the unit-weight self-loop. The final state
  // fills all players and therefore also fixes the exact number in stock.
  const radix = capacity.map((n) => n + 1);
  const step = [1, radix[0], radix[0] * radix[1]];
  const size = step[2] * radix[2];
  const sources = step.map((d, i) => {
    const list = [];
    for (let k = 0; k < size; k++) {
      if (Math.floor(k / d) % radix[i] < capacity[i]) list.push(k);
    }
    return list;
  });
  const forward = [new Float64Array(size)];
  forward[0][0] = 1;
  for (let j = 0; j < cards.length; j++) {
    const a = forward[j],
      b = a.slice();
    for (let i = 0; i < 3; i++) {
      const w = factors[i][j];
      if (w) for (const k of sources[i]) b[k + step[i]] += w * a[k];
    }
    forward.push(b);
  }
  const total = forward[cards.length][size - 1];
  if (!total) throw new Error('Inconsistent hand sizes or public voids');
  const out = Array.from({ length: 5 }, () => new Float64Array(54));
  let after = new Float64Array(size);
  after[size - 1] = 1;
  for (let j = cards.length - 1; j >= 0; j--) {
    const c = cards[j],
      before = after.slice();
    const denominator = total * copies[c];
    let stock = 0;
    for (let k = 0; k < size; k++) stock += forward[j][k] * after[k];
    out[4][c] += stock / denominator;
    for (let i = 0; i < 3; i++) {
      const w = factors[i][j];
      if (!w) continue;
      let mass = 0;
      for (const k of sources[i]) {
        const tail = w * after[k + step[i]];
        before[k] += tail;
        mass += forward[j][k] * tail;
      }
      out[seats[i]][c] += mass / denominator;
    }
    after = before;
  }
  return out;
}
