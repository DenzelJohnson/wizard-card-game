import type { PublicResult } from './profile.ts';

// Compact observations shared by the browser and the tournament. No deal seed,
// stock, hidden bids, opponent hands or physical IDs for duplicate specials.
export interface Trick {
  leader: number;
  cards: number[];
}
export interface View {
  seat: number;
  round?: number;
  scores?: number[];
  results?: PublicResult[]; // Completed hands only, in score sheet order.
  phase: 'trump' | 'bid' | 'play';
  hand: number[];
  up: number;
  trump: number;
  leader: number;
  table: number[];
  bids: number[];
  won: number[];
  history: Trick[];
}
export type Random = () => number;
export function rng(seed: number): Random {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// The last hand of 1 → 15 uses all 60 cards, leaving no face-up card.
export const NO_UP_CARD = -1;
export const J = 52,
  W = 53;
export const deck = Array.from({ length: 52 }, (_, i) => i).concat(J, J, J, J, W, W, W, W);
export const suit = (card: number) => Math.floor(card / 13);
export const score = (bid: number, won: number) =>
  bid === won ? 20 + 10 * bid : -10 * Math.abs(bid - won);

export function lead(cards: number[]): number {
  for (const c of cards) if (c !== J) return c === W ? -1 : suit(c);
  return -1;
}
export function legal(hand: number[], cards: number[]): number[] {
  const s = lead(cards);
  if (s < 0 || !hand.some((c) => suit(c) === s)) return hand;
  return hand.filter((c) => c >= J || suit(c) === s);
}
export function winner(cards: number[], trump: number): number {
  let best = 0;
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i],
      b = cards[best];
    if (c === W) return i;
    if (c !== J && (b === J || (suit(c) === suit(b) ? c > b : suit(c) === trump))) best = i;
  }
  return best;
}
export function pool(v: View): number[] {
  const unseen = deck.slice();
  for (const c of [v.up, ...v.hand, ...v.table, ...v.history.flatMap((t) => t.cards)]) {
    if (c === NO_UP_CARD) continue;
    const index = unseen.indexOf(c);
    if (index < 0) throw new Error('Inconsistent visible cards');
    unseen.splice(index, 1);
  }
  return unseen;
}
export function voids(v: View): number[] {
  const masks = [0, 0, 0, 0];
  for (const { leader, cards } of [...v.history, { leader: v.leader, cards: v.table }]) {
    const led = lead(cards);
    if (led < 0) continue;
    cards.forEach((c, i) => {
      if (c < J && suit(c) !== led) masks[(leader + i) % 4] |= 1 << led;
    });
  }
  return masks;
}
export function best(options: number[], value: (c: number) => number, maximize = true): number {
  let choice = options[0],
    top = value(choice);
  for (let i = 1; i < options.length; i++) {
    const val = value(options[i]);
    if (maximize ? val > top : val < top) {
      top = val;
      choice = options[i];
    }
  }
  return choice;
}
