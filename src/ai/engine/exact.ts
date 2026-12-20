import { J, W, pool, score, suit, voids, winner, type View } from './rules.ts';

// Only the focal seat's win matters in the forced final trick. Preserve suits,
// special types and whether a card outranks ours. Count physical copies as
// draws without replacement. All seats are clockwise relative to the leader.
function forcedChance(v: View, own: number, leader: number, masks: number[], condition: boolean) {
  const buckets = new Map<number, number>();
  for (const c of pool(v)) {
    const key = c >= J ? c : 13 * suit(c) + Number(suit(c) === suit(own) && c > own);
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  const groups = [...buckets].map(([key, count]) => ({ card: key, count }));
  const cards = [0, 0, 0, 0];
  const position = (v.seat - leader + 4) % 4;
  // In the focal suit use 0,1,2 to represent lower, own, higher.
  const focal = own >= J ? own : 13 * suit(own) + 1;
  cards[position] = focal;
  let wins = 0,
    total = 0;
  function visit(i: number, weight: number) {
    if (i === 4) {
      total += weight;
      if (winner(cards, v.trump) === position) wins += weight;
      return;
    }
    if (i === position) {
      visit(i + 1, weight);
      return;
    }
    for (const g of groups) {
      if (!g.count || masks[(leader + i) % 4] & (1 << suit(g.card))) continue;
      // In a one-card deal the dealer plays fourth. Our deterministic
      // benchmarks call the held suit, or clubs holding a special.
      if (condition && i === 3 && (g.card >= J ? 0 : suit(g.card)) !== v.trump) continue;
      cards[i] = g.card < J && g.card === focal ? g.card + 1 : g.card;
      const copies = g.count--;
      visit(i + 1, weight * copies);
      g.count++;
    }
  }
  visit(0, 1);
  if (!total) throw new Error('No compatible hidden deal');
  return wins / total;
}

export function exactOne(v: View, dealer: 'uniform' | 'match' = 'uniform'): number {
  return forcedChance(v, v.hand[0], v.leader, [0, 0, 0, 0], v.up === W && dealer === 'match');
}

// Last to act with two cards: three opponents each have one unplayed card.
// Evaluate both lines exactly under uniform feasible holdings, including voids.
export function exactLastTwo(v: View, card: number): number {
  const leader = (v.leader + winner([...v.table, card], v.trump)) % 4;
  const own = v.hand[0] === card ? v.hand[1] : v.hand[0];
  const p = forcedChance(v, own, leader, voids(v), false);
  const won = v.won[v.seat] + Number(leader === v.seat);
  return p * score(v.bids[v.seat], won + 1) + (1 - p) * score(v.bids[v.seat], won);
}
