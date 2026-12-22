import { catalog, topHardModel } from './catalog';
import { rng } from './engine/rules';

export const advisorName = catalog[topHardModel].name;

// Replay the same search in the hint, the analysis worker and round review.
// Never use the deal seed or consume the computer players' decision streams.
export function adviceRandom(round: number, completedTricks: number, cardsOnTable: number) {
  return rng(0x6e41531 + 256 * round + 8 * completedTricks + cardsOnTable);
}
