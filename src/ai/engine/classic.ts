import { SUITS, type Card, type Rank } from '../../game/types.ts';
import { strongestSuit, estimateMediumBid, pickMediumCard } from '../mediumPolicy.ts';
import { J, W, legal, suit, type View } from './rules.ts';

// Use the same classic policy with the current hand size as its bid limit.
function card(c: number): Card {
  if (c === J) return { id: 'jester', kind: 'jester' };
  if (c === W) return { id: 'wizard', kind: 'wizard' };
  const s = SUITS[suit(c)];
  const rank = (2 + (c % 13)) as Rank;
  return { id: s + '-' + rank, kind: 'suited', suit: s, rank };
}

export function classicMedium(v: View): number {
  const trump = SUITS[v.trump] ?? null;
  if (v.phase === 'trump') return SUITS.indexOf(strongestSuit(v.hand.map(card)));
  if (v.phase === 'bid') return estimateMediumBid(v.hand.map(card), trump, v.hand.length);
  const moves = legal(v.hand, v.table);
  const options = moves.map(card);
  const selected = pickMediumCard(
    options,
    v.table.map(card),
    trump,
    v.won[v.seat] < v.bids[v.seat],
  );
  return moves[options.indexOf(selected)];
}
