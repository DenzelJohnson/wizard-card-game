// Ports of the Phase 2 policies in wizard_ai/opponents.py.
import { best, J, W, pool, suit, voids, winner, type View } from './rules.ts';

export function chooseSuit(hand: number[]) {
  const weights = [0, 0, 0, 0];
  for (const c of hand) if (c < J) weights[suit(c)] += 13 + (c % 13);
  return best([0, 1, 2, 3], (s) => weights[s]);
}
const power = (c: number, t: number) =>
  c === W ? 26 : c === J ? -1 : (c % 13) + (suit(c) === t ? 13 : 0);

export function basic(v: View, moves: number[]) {
  const value = (c: number) => power(c, v.trump);
  if (v.phase === 'bid') return v.hand.filter((c) => value(c) >= 23 || value(c) === 12).length;
  return best(moves, value, v.bids[v.seat] > v.won[v.seat]);
}

export function estimate(hand: number[], trump: number, leads: boolean) {
  let sum = 0;
  for (const c of hand) {
    const p = power(c, trump);
    sum +=
      p === 26
        ? 1
        : p === -1
          ? 0
          : p >= 13
            ? 0.22 + (p - 13) * 0.05
            : (trump < 0 ? 0.63 : 0.36) * (p / 12) ** 4;
  }
  return Math.floor(sum + (leads ? 0.67 : 0.46));
}
export function advancedBid(v: View) {
  const { hand, trump, up } = v,
    leads = v.seat === v.leader;
  if (hand.length === 1) {
    const c = hand[0];
    if (c >= J) return Number(c === W);
    if (trump < 0 ? !leads : suit(c) !== trump) return 0;
    return Number(
      12 - (c % 13) - Number(suit(up) === suit(c) && up > c) + 4 - Number(up === W) <= 14,
    );
  }
  if (trump < 0) return estimate(hand, -1, leads);
  const trumps = hand.filter((c) => suit(c) === trump);
  const bonus =
    trumps.length === 1 && hand.length >= 4 ? -0.17 : Math.min(0.18, 0.1 * (trumps.length - 1));
  let val = trumps.reduce((a, c) => a + Math.min(1, 0.27 + (c % 13) * 0.05 + bonus), 0);
  val += hand.filter((c) => c === W).length;
  val += hand.reduce(
    (a, c) => (c < J && suit(c) !== trump ? a + 0.27 * ((c % 13) / 12) ** 4 : a),
    0,
  );
  return Math.floor(val + (leads ? 0.58 : 0.46));
}

export function tactic(moves: number[], table: number[], trump: number, need: number) {
  if (moves.length === 1) return moves[0];
  const value = (c: number) => power(c, trump);
  if (!table.length) return best(moves, value, need > 0);
  const wins = moves.filter((c) => winner([...table, c], trump) === table.length);
  if (need > 0)
    return wins.length ? best(wins, value, table.length !== 3) : best(moves, value, false);
  const losses = moves.filter((c) => !wins.includes(c));
  return losses.length ? best(losses, value) : best(moves, value, false);
}

export function advanced(v: View, moves: number[]) {
  const { seat, leader, table, trump, hand } = v;
  const need = v.bids[seat] - v.won[seat];
  if (table.length === 3 || table.includes(W)) return tactic(moves, table, trump, need);
  const chase: number[] = [];
  for (let i = table.length + 1; i < 4; i++) {
    const s = (leader + i) % 4;
    if (v.bids[s] > v.won[s]) chase.push(s);
  }
  const masks = voids(v),
    unseen = new Set(pool(v));
  const danger = (c: number) => {
    if (c >= J) return c === W ? 100 : -100;
    const s = suit(c);
    let higher = 0;
    for (let x = c + 1; x < 13 * (s + 1); x++) if (unseen.has(x)) higher++;
    if (s === trump) return 22 - higher;
    const exposed = chase.filter((i) => masks[i] & (1 << s) && !(masks[i] & (1 << trump))).length;
    return 12 - higher - (trump >= 0 ? 5 * exposed : 0);
  };
  if (!table.length) {
    if (need <= 0) return best(moves, danger, false);
    if (need <= hand.filter((c) => c === W).length) return W;
    return best(
      moves.filter((c) => c !== W),
      danger,
    );
  }
  const wins = moves.filter((c) => winner([...table, c], trump) === table.length);
  const losses = moves.filter((c) => !wins.includes(c));
  if (need <= 0) return losses.length ? best(losses, danger) : best(wins, danger, !chase.length);
  return wins.length ? best(wins, danger, chase.length > 0) : best(losses, danger, false);
}
