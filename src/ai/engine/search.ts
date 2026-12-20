import {
  best,
  legal,
  pool,
  score,
  suit,
  voids,
  winner,
  W,
  J,
  type Random,
  type View,
} from './rules.ts';
import { estimate, tactic, chooseSuit } from './baselines.ts';

export interface World {
  hands: number[][];
  bids: number[];
  styles: number[];
  weight: number;
}

// Rebuild remaining holdings from public facts only. The unused stock matters:
// especially in short hands, most unseen cards belong to nobody at the table.
export interface SearchOptions {
  // The observer sees only public outcomes and their own candidate bid.
  payoff?: (target: number, bids: number[], won: number[]) => number;
  likelihood?: (sample: number[][]) => number;
  // A terminal match outcome may override a heuristic preference completely.
  terminal?: boolean;
}

export function draw(
  v: View,
  random: Random,
  rich: boolean,
  likelihood?: SearchOptions['likelihood'],
) {
  const masks = voids(v),
    unseen = pool(v);
  const shown: number[][] = [[], [], [], []];
  for (const trick of [...v.history, { leader: v.leader, cards: v.table }])
    trick.cards.forEach((c, i) => shown[(trick.leader + i) % 4].push(c));
  const opening = v.history[0]?.leader ?? v.leader;
  const dealer = (opening + 3) % 4;
  return (): World | null => {
    const cards = unseen.slice(),
      hands: number[][] = [[], [], [], []];
    let weight = 1;
    hands[v.seat] = v.hand;
    for (let d = 1; d <= 3; d++) {
      const s = (v.seat + d) % 4;
      const size = v.hand.length - Number(d >= 4 - v.table.length);
      for (let i = 0; i < size; i++) {
        const j = Math.floor(random() * cards.length),
          c = cards[j];
        if (masks[s] & (1 << suit(c))) return null;
        hands[s].push(c);
        cards[j] = cards[cards.length - 1];
        cards.pop();
      }
    }
    const bids = v.bids.slice(),
      styles = [0, 0, 0, 0];
    for (let s = 0; s < 4; s++) {
      if (s === v.seat) continue;
      const openingHand = hands[s].concat(shown[s]);
      const expected = estimate(openingHand, v.trump, s === opening);
      if (rich) {
        // Bids and a dealer's trump choice are soft evidence, never hard constraints.
        if (!likelihood && v.bids.length) weight /= 1 + 1.4 * (v.bids[s] - expected) ** 2;
        if (!likelihood && s === dealer && v.up === W && chooseSuit(openingHand) !== v.trump)
          weight *= 0.38;
        styles[s] = random();
      }
      if (!v.bids.length) bids[s] = expected;
    }
    if (likelihood) weight = likelihood(hands);
    return { hands, bids, styles, weight };
  };
}

interface Edge {
  visits: number;
  sum: number;
  mass: number;
}
type Node = Map<number, Edge>;
type Tree = Map<string, Node>;

function uct(node: Node, actions: number[], fallback: number, prior?: ReadonlyMap<number, number>) {
  let visits = 0;
  for (const edge of node.values()) visits += edge.visits;
  if (!node.has(fallback)) return fallback;
  return best(actions, (c) => {
    const stat = node.get(c);
    return stat
      ? stat.sum / stat.mass +
          (prior?.get(c) ?? 0) +
          44 * Math.sqrt(Math.log(visits + 1) / stat.visits)
      : Infinity;
  });
}

// Single-observer information-set MCTS. Nodes represent our future decisions
// after a public play sequence. Opponents are stochastic environment steps.
// Neither the tree key nor the selection rule sees the sampled hidden hands.
function finish(
  v: View,
  world: World,
  action: number,
  tree?: Tree,
  payoff?: SearchOptions['payoff'],
): number {
  const hands = world.hands.map((h) => h.slice()),
    won = v.won.slice();
  const bidding = v.phase === 'bid',
    target = bidding ? action : v.bids[v.seat];
  let table = v.table.slice(),
    leader = v.leader,
    first = !bidding,
    path = '',
    expand = !!tree;
  const edges: Edge[] = [];
  while (hands[v.seat].length || table.length) {
    const s = (leader + table.length) % 4,
      hand = hands[s];
    let c: number;
    if (first) {
      c = action;
      first = false;
    } else if (hand.length === 1) c = hand[0];
    else {
      const options = legal(hand, table);
      const need = (s === v.seat ? target : world.bids[s]) - won[s];
      const style = world.styles[s];
      c = tactic(options, table, v.trump, need);
      if (style > 0.72) {
        // Some players spend high cards early. Others conserve winners.
        if (style > 0.86) {
          const power = (x: number) =>
            x === W ? 26 : x === J ? -1 : (x % 13) + (suit(x) === v.trump ? 13 : 0);
          c = best(options, power, need > 0);
        } else if (need > 0 && table.length) {
          const winners = options.filter((x) => winner([...table, x], v.trump) === table.length);
          if (winners.length)
            c = best(
              winners,
              (x) => (x === W ? 26 : (x % 13) + (suit(x) === v.trump ? 13 : 0)),
              false,
            );
        }
      }
      if (tree && expand && s === v.seat && options.length > 1) {
        const node = tree.get(path) ?? new Map<number, Edge>();
        tree.set(path, node);
        c = uct(node, options, c);
        if (!node.has(c)) {
          node.set(c, { visits: 0, mass: 0, sum: 0 });
          expand = false;
        }
        edges.push(node.get(c)!);
      }
    }
    if (expand) path += String.fromCharCode(65 + c);
    hand.splice(hand.indexOf(c), 1);
    table.push(c);
    if (table.length === 4) {
      leader = (leader + winner(table, v.trump)) % 4;
      won[leader]++;
      table = [];
    }
  }
  const points = payoff ? payoff(target, world.bids, won) : score(target, won[v.seat]);
  for (const e of edges) update(e, points, world.weight);
  return points;
}

function update(edge: Edge, points: number, weight: number) {
  edge.visits++;
  edge.sum += points * weight;
  edge.mass += weight;
}

export function search(
  v: View,
  choices: number[],
  fallback: number,
  random: Random,
  samples: number,
  mode: 'statistical' | 'flat' | 'math',
  prior?: ReadonlyMap<number, number>,
  options?: SearchOptions,
): number {
  const rich = mode !== 'statistical';
  const tree: Tree | undefined =
    mode === 'math' && v.phase === 'play' && v.hand.length >= 4 ? new Map() : undefined;
  // Use the same bounded preference to allocate root visits and rank the
  // finished estimates. The prior does not change the rollout payoff.
  const first = prior ? best(choices, (a) => prior.get(a)!) : fallback;
  const root: Node = new Map();
  const sample = draw(v, random, rich, options?.likelihood);
  let count = 0,
    mass = 0;
  for (let tries = 0; tries < 12 * samples && count < samples; tries++) {
    const world = sample();
    if (!world) continue;
    count++;
    mass += world.weight;
    // Flat search compares all choices on common worlds. In the tree version
    // we allocate one trajectory per draw and revisit promising branches.
    for (const action of tree ? [uct(root, choices, first, prior)] : choices) {
      const edge = root.get(action) ?? { visits: 0, sum: 0, mass: 0 };
      root.set(action, edge);
      update(edge, finish(v, world, action, tree, options?.payoff), world.weight);
    }
  }
  if (!count) return first;
  return best(choices, (c) => {
    const edge = root.get(c);
    if (!edge) return -Infinity;
    if (options?.terminal) return edge.sum / edge.mass;
    const estimate = (edge.sum + (c === fallback ? (20 * mass) / count : 0)) / edge.mass;
    return estimate + (prior?.get(c) ?? 0);
  });
}
