// Single-observer PUCT. Each simulation samples a new possible deal. Only public
// actions and our choices identify a node. Opponents use their simulated cards.
import league from '../src/ai/engine/league-dqn.json' with { type: 'json' };
import { qValues } from '../src/ai/engine/dqn.ts';
import { choices, encode, ACTION, CONTEXT, INPUT, MAX_OPTIONS } from '../src/ai/engine/features.ts';
import { estimate, tactic } from '../src/ai/engine/baselines.ts';
import { legal, score, winner, type Random, type View } from '../src/ai/engine/rules.ts';
import { draw, type World } from '../src/ai/engine/search.ts';
import { matchCredit } from './matchWin.ts';
import { belief } from './belief.ts';

type Layer = { w: number[][]; b: number[] };
export type Network = { state: Layer; action: Layer; policy: Layer; value: Layer };
function forward(layer: Layer, x: ArrayLike<number>, activate = true) {
  return layer.w.map((row, i) => {
    let y = layer.b[i];
    for (let k = 0; k < row.length; k++) y += row[k] * x[k];
    return activate ? Math.tanh(y) : y;
  });
}

// The trainable network learns residuals to a fixed policy and scoreboard value.
// The export contains no private cards beyond the observer's own hand.
export function evaluate(v: View, net?: Network) {
  const moves = choices(v),
    features = new Float32Array(INPUT);
  encode(v, moves, features);
  const q = qValues(league[v.phase], features, moves.length);
  const max = Math.max(...q);
  const base = Array.from(q, (y) => Math.max(-5, (y - max) / 0.1));
  const p = matchCredit(v.scores!, v.seat, Math.max(1, v.round! - 1));
  const offset = Math.max(-6, Math.min(6, Math.log(p / (1 - p))));
  const state = [
    ...features.subarray(0, CONTEXT),
    Number(v.phase === 'trump'),
    Number(v.phase === 'bid'),
    Number(v.phase === 'play'),
    offset,
  ];
  const hidden = net ? forward(net.state, state) : [];
  const value = 1 / (1 + Math.exp(-offset - (net ? forward(net.value, hidden, false)[0] : 0)));
  const logits = base.map((b, i) => {
    if (!net) return b;
    const start = CONTEXT + i * ACTION;
    const x = hidden.concat([...features.subarray(start, start + ACTION)], b);
    return b + forward(net.policy, forward(net.action, x), false)[0];
  });
  const top = Math.max(...logits),
    exp = logits.map((l) => Math.exp(l - top));
  const sum = exp.reduce((a, b) => a + b, 0);
  const prior = exp.map((y) => (0.96 * y) / sum + 0.04 / moves.length);
  return { moves, base, state, features, value, prior, logits };
}
type Evaluation = ReturnType<typeof evaluate>;
function expand(e: Evaluation) {
  return {
    moves: e.moves,
    value: e.value,
    prior: e.prior,
    visits: 0,
    n: e.moves.map(() => 0),
    sums: e.moves.map(() => 0),
  };
}
type Node = ReturnType<typeof expand>;
function select(node: Node) {
  let index = 0,
    high = -Infinity;
  for (let i = 0; i < node.n.length; i++) {
    const q = node.n[i] ? node.sums[i] / node.n[i] : node.value;
    const u = (0.58 * node.prior[i] * Math.sqrt(node.visits + 1)) / (1 + node.n[i]);
    if (q + u > high) {
      high = q + u;
      index = i;
    }
  }
  return index;
}

// Resample a legal particle pool in proportion to learned belief. No sampled
// private fact is included in the policy input, search key or PUCT prior.
function particles(v: View, random: Random, budget: number) {
  const sampler = draw(v, random, true, belief(v)),
    pool: World[] = [];
  let total = 0;
  const cumulative: number[] = [];
  for (let i = 0; i < budget * 16 && pool.length < budget; i++) {
    const w = sampler();
    if (!w) continue;
    total += w.weight;
    cumulative.push(total);
    pool.push(w);
  }
  if (!pool.length) return [];
  const selected: World[] = [];
  let k = 0;
  const shift = random();
  for (let i = 0; i < budget; i++) {
    const target = ((i + shift) * total) / budget;
    while (k + 1 < pool.length && cumulative[k] < target) k++;
    selected.push(pool[k]);
    const j = Math.floor(random() * (i + 1));
    [selected[i], selected[j]] = [selected[j], selected[i]];
  }
  return selected;
}

function simulate(root: View, start: Node, world: World, tree: Map<string, Node>, net?: Network) {
  const hands = world.hands.map((h) => h.slice());
  const v: View = {
    ...root,
    hand: hands[root.seat],
    bids: root.bids.slice(),
    table: root.table.slice(),
    won: root.won.slice(),
    history: root.history.slice(),
  };
  const edges: [Node, number][] = [];
  let path = '',
    leaf: number | undefined;
  function choose(fallback: () => number) {
    if (leaf !== undefined) return fallback();
    let node = path ? tree.get(path) : start;
    if (!node) {
      node = expand(evaluate(v, net));
      tree.set(path, node);
      leaf = node.value;
    }
    const i = select(node);
    edges.push([node, i]);
    return node.moves[i];
  }
  if (v.phase === 'trump') {
    v.trump = choose(() => {
      throw Error('no trump fallback');
    });
    path += 't' + v.trump;
    v.phase = 'bid';
  }
  if (v.phase === 'bid') {
    // Opponents are unable to condition their secret bids on the chosen bid.
    const bid = choose(() => estimate(v.hand, v.trump, v.leader === v.seat));
    v.bids = hands.map((h, s) => (s === v.seat ? bid : estimate(h, v.trump, v.leader === s)));
    path += 'b' + v.bids.join(',') + '/';
    v.phase = 'play';
  }
  while (v.hand.length || v.table.length) {
    const s = (v.leader + v.table.length) % 4,
      hand = hands[s];
    const moves = legal(hand, v.table);
    const fallback = () => tactic(moves, v.table, v.trump, v.bids[s] - v.won[s]);
    const action = moves.length === 1 ? moves[0] : s === v.seat ? choose(fallback) : fallback();
    hand.splice(hand.indexOf(action), 1);
    v.table.push(action);
    path += String.fromCharCode(65 + action);
    if (v.table.length === 4) {
      v.history.push({ leader: v.leader, cards: v.table });
      v.leader = (v.leader + winner(v.table, v.trump)) % 4;
      v.won[v.leader]++;
      v.table = [];
    }
  }
  const totals = v.scores!.map((x, s) => x + score(v.bids[s], v.won[s]));
  const forecast = matchCredit(totals, v.seat, v.round!);
  const reward = leaf === undefined ? forecast : 0.4 * leaf + 0.6 * forecast;
  for (const [node, i] of edges) {
    node.n[i]++;
    node.sums[i] += reward;
    node.visits++;
  }
}

export function analyze(v: View, random: Random, budget: number, net?: Network, training = false) {
  if (!Number.isInteger(budget) || budget < 1) throw Error('Invalid PUCT budget');
  const e = evaluate(v, net),
    root = expand(e),
    tree = new Map<string, Node>();
  if (training) {
    const noise = e.prior.map(() => -Math.log(1 - random())),
      sum = noise.reduce((a, b) => a + b, 0);
    root.prior = e.prior.map((p, i) => 0.88 * p + (0.12 * noise[i]) / (sum || 1));
  }
  for (const w of particles(v, random, budget)) simulate(v, root, w, tree, net);
  const dist = root.visits ? root.n.map((n) => n / root.visits) : e.prior;
  let idx = dist.indexOf(Math.max(...dist));
  if (training) {
    const probs = dist.map((p) => p * p);
    let t = random() * probs.reduce((a, b) => a + b, 0);
    for (let i = 0; i < probs.length; i++) {
      t -= probs[i];
      if (t < 0) {
        idx = i;
        break;
      }
    }
  }
  return { e, dist, action: e.moves[idx], visits: root.visits, expanded: tree.size };
}

export function trainingRow(e: Evaluation, dist: number[]) {
  const row = new Float32Array(CONTEXT + 4 + MAX_OPTIONS * (ACTION + 2) + 1);
  row.set(e.state);
  row.set(e.features.subarray(CONTEXT), e.state.length);
  const base = e.state.length + MAX_OPTIONS * ACTION;
  row.fill(-100, base, base + MAX_OPTIONS);
  row.set(e.base, base);
  row.set(dist, base + MAX_OPTIONS);
  return row;
}
