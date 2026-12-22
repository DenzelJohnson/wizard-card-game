import type { Card } from '../game/types';

const HAND_SUIT_ORDER = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 } as const;

export function sortHandForDisplay(hand: readonly Card[]): Card[] {
  return [...hand].sort((left, right) => {
    const leftGroup =
      left.kind === 'suited' ? HAND_SUIT_ORDER[left.suit] : left.kind === 'wizard' ? 4 : 5;
    const rightGroup =
      right.kind === 'suited' ? HAND_SUIT_ORDER[right.suit] : right.kind === 'wizard' ? 4 : 5;
    if (leftGroup !== rightGroup) return leftGroup - rightGroup;
    if (left.kind === 'suited' && right.kind === 'suited' && left.rank !== right.rank) {
      return right.rank - left.rank;
    }
    return left.id.localeCompare(right.id);
  });
}
