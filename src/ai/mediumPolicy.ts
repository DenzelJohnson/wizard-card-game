import { winningPlay } from '../game/rules.ts';
import { SUITS, type Card, type Suit } from '../game/types.ts';

const SUIT_TIE_BREAK: readonly Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'];

export function strongestSuit(hand: readonly Card[]): Suit {
  return [...SUIT_TIE_BREAK].sort(
    (left, right) => suitScore(hand, right) - suitScore(hand, left),
  )[0] as Suit;
}

function suitScore(hand: readonly Card[], suit: Suit): number {
  return hand.reduce((score, card) => {
    if (card.kind !== 'suited' || card.suit !== suit) {
      return score;
    }
    return score + 0.35 + Math.max(0, card.rank - 8) * 0.18;
  }, 0);
}

export function estimateMediumBid(
  hand: readonly Card[],
  trump: Suit | null,
  round: number,
): number {
  const suitLengths = new Map<Suit, number>(SUITS.map((suit) => [suit, 0]));
  for (const card of hand) {
    if (card.kind === 'suited') {
      suitLengths.set(card.suit, (suitLengths.get(card.suit) ?? 0) + 1);
    }
  }

  const strength = hand.reduce((total, card) => {
    if (card.kind === 'wizard') {
      return total + 1;
    }
    if (card.kind === 'jester') {
      return total;
    }
    if (card.suit === trump) {
      if (card.rank === 14) return total + 1;
      if (card.rank === 13) return total + 0.85;
      if (card.rank >= 11) return total + 0.65;
      if (card.rank >= 9) return total + 0.38;
      return total + 0.12;
    }
    if (card.rank === 14) return total + 0.75;
    if (card.rank === 13 && (suitLengths.get(card.suit) ?? 0) <= 2) return total + 0.45;
    if (card.rank === 12 && (suitLengths.get(card.suit) ?? 0) === 1) return total + 0.2;
    return total;
  }, 0);

  return Math.max(0, Math.min(round, Math.round(strength)));
}

export function pickMediumCard(
  legal: readonly Card[],
  table: readonly Card[],
  trump: Suit | null,
  needsTrick: boolean,
): Card {
  if (table.length === 0) {
    return [...legal].sort(
      (a, b) =>
        (needsTrick ? -1 : 1) * (cardStrength(a, trump) - cardStrength(b, trump)) ||
        a.id.localeCompare(b.id),
    )[0];
  }

  const plays = table.map((card, i) => ({ card, playerId: String(i) }));
  const candidates = legal.map((card) => ({
    card,
    wins: winningPlay([...plays, { playerId: 'self', card }], trump).playerId === 'self',
  }));
  const preferred = candidates.filter((c) => c.wins === needsTrick);
  const pool = preferred.length ? preferred : candidates;
  return pool.sort((a, b) => {
    const shedHigh = !needsTrick && !a.wins && !b.wins;
    return (
      (shedHigh ? -1 : 1) * (cardStrength(a.card, trump) - cardStrength(b.card, trump)) ||
      a.card.id.localeCompare(b.card.id)
    );
  })[0].card;
}

function cardStrength(card: Card, trump: Suit | null): number {
  if (card.kind === 'wizard') return 100;
  if (card.kind === 'jester') return 0;
  return card.rank + (card.suit === trump ? 30 : 0);
}
