import { J, W, pool, suit, voids, type View } from '../src/ai/engine/rules.ts';

export const WIDTH = 24;

// Each row describes a possible owner and a suit, clockwise from the observer.
// All quantities, including each player's remaining capacity, come from View.
export function evidence(v: View) {
  const masks = voids(v);
  const copies = new Uint8Array(54);
  for (const card of pool(v)) copies[card]++;
  const playing = v.phase === 'play';
  const opening = v.history[0]?.leader ?? v.leader;
  const dealer = (opening + 3) % 4;
  const chosen = v.up === W && v.trump >= 0 && v.phase !== 'trump';
  const size = v.history.length + v.hand.length;
  const shown: number[][] = [[], [], [], []];
  const leads = new Uint8Array(4);
  for (const t of [...v.history, { leader: v.leader, cards: v.table }]) {
    t.cards.forEach((card, i) => shown[(t.leader + i) % 4].push(card));
    if (t.cards.length) leads[t.leader]++;
  }
  const seats = [1, 2, 3].map((d) => (v.seat + d) % 4);
  const capacity = seats.map((s) => size - shown[s].length);
  const x = new Float32Array(3 * 4 * WIDTH);
  const active = seats.map((s) => size <= 7 && (playing || (chosen && s === dealer)));
  seats.forEach((s, i) => {
    if (!active[i]) return;
    const cards = shown[s];
    const bid = playing ? v.bids[s] : 0;
    const won = playing ? v.won[s] : 0;
    const wizards = cards.filter((c) => c === W).length;
    const jesters = cards.filter((c) => c === J).length;
    const trumps = cards.filter((c) => suit(c) === v.trump);
    const context = [
      Number(playing),
      size / 7,
      capacity[i] / 7,
      Number(s === opening),
      Number(v.trump < 0),
      Number(chosen && s === dealer),
      bid / 3,
      Number(!bid),
      won / 3,
      (bid - won) / 2,
      Number(bid > won),
      wizards,
      jesters,
      trumps.length / 2,
      trumps.reduce((sum, c) => sum + (c % 13) / 12, 0),
      cards.filter((c) => c < J && c % 13 >= 10).length / 2,
      leads[s] / 3,
      Number(size === 1),
    ];
    for (let suitId = 0; suitId < 4; suitId++) {
      const ranks = cards.filter((c) => suit(c) === suitId).map((c) => (c % 13) / 12);
      x.set(
        [
          ...context,
          Number(suitId === v.trump),
          Number(Boolean(masks[s] & (1 << suitId))),
          ranks.length / 2,
          ranks.length ? Math.min(...ranks) : 0,
          ranks.length ? Math.max(...ranks) : 0,
          Number(cards.length > 0 && suit(cards[0]) === suitId),
        ],
        (i * 4 + suitId) * WIDTH,
      );
    }
  });
  return { x, seats, active, masks, capacity, copies };
}
