import { advanced, advancedBid, basic, chooseSuit, tactic } from '../src/ai/engine/baselines.ts';
import { choices } from '../src/ai/engine/features.ts';
import { W, suit, winner, type Random, type View } from '../src/ai/engine/rules.ts';

export const styles = [
  'gambler',
  'coward',
  'bully',
  'saboteur',
  'hoarder',
  'sprinter',
  'accountant',
  'wildcard',
  'chameleon',
  'beginner',
  'opportunist',
] as const;
export type Style = (typeof styles)[number];

function disguise(round: number): Style {
  if (round <= 3) return 'gambler';
  if (round <= 6) return 'hoarder';
  if (round <= 9) return 'coward';
  return 'saboteur';
}

// Intensity is the probability of applying the style at each decision.
// The bid and trump branches never inspect any seat's submitted bid.
export function personality(style: Style, v: View, random: Random, intensity = 1): number {
  const active = intensity >= 1 || (intensity > 0 && random() < intensity);
  const mode = !active ? undefined : style === 'chameleon' ? disguise(v.round ?? 1) : style;
  const moves = choices(v);
  if (moves.length === 1) return moves[0];
  if (mode === 'wildcard' && random() < 0.25) return moves[Math.floor(random() * moves.length)];
  if (v.phase === 'trump') return chooseSuit(v.hand);
  if (mode === 'beginner') return basic(v, moves);
  if (v.phase === 'bid') {
    const bid = advancedBid(v);
    if (mode === 'gambler') return Math.min(v.hand.length, bid + 1);
    if (mode === 'coward') return Math.max(0, bid - 1);
    if (mode === 'accountant') return Math.min(bid, basic(v, moves));
    return bid;
  }

  const { seat, table, trump, hand, bids, won } = v;
  const need = bids[seat] - won[seat];
  if (mode === 'bully' || (mode === 'sprinter' && need > 0)) {
    return tactic(moves, table, trump, 1);
  }
  if (mode === 'hoarder' && hand.length > 2) {
    const ordinary = moves.filter((c) => c !== W && suit(c) !== trump);
    const expendable = ordinary.length ? ordinary : moves.filter((c) => c !== W);
    if (expendable.length) return tactic(expendable, table, trump, need);
  }
  if ((mode === 'saboteur' || mode === 'opportunist') && table.length) {
    const target = (v.leader + winner(table, trump)) % 4;
    const remaining = bids[target] - won[target];
    const leading = v.scores && v.scores[target] === Math.max(...v.scores);
    // Try to deny a needed trick or leave an unwanted one with the target.
    if ((mode === 'saboteur' || leading) && remaining >= 0 && remaining <= hand.length) {
      return tactic(moves, table, trump, remaining);
    }
  }
  return advanced(v, moves);
}
