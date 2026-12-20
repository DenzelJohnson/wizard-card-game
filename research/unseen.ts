import { chooseDqn } from '../src/ai/engine/dqn.ts';
import { exactLastTwo } from '../src/ai/engine/exact.ts';
import { choices } from '../src/ai/engine/features.ts';
import { preferences } from '../src/ai/engine/guide.ts';
import dqn from '../src/ai/engine/league-dqn.json' with { type: 'json' };
import league from '../src/ai/engine/league-ppo.json' with { type: 'json' };
import actor from '../src/ai/engine/ppo-actor.json' with { type: 'json' };
import { greedy } from '../src/ai/engine/ppo.ts';
import { best, J, W, score, suit, winner, type Random, type View } from '../src/ai/engine/rules.ts';
import { search } from '../src/ai/engine/search.ts';
import { matchWin } from './matchWin.ts';

// Evaluation only. These rules are kept separate from the training roster.
export const hiddenStyles = ['closer', 'mimic', 'reversal', 'pressure'] as const;
export type HiddenStyle = (typeof hiddenStyles)[number];

function strength(c: number, trump: number) {
  if (c === W) return 27;
  if (c === J) return 0;
  return 1 + (c % 13) + (suit(c) === trump ? 13 : 0);
}

// Copy the leading rival only when two networks disagree. Resolve ties in
// clockwise order so a seat rotation does not change the chosen rival.
function mimic(v: View, rivals: number[]) {
  const a = greedy(league, v);
  if (v.phase === 'trump') return a;
  const b = chooseDqn(dqn, v);
  if (a === b) return a;
  const rival = best(rivals, (s) => v.scores?.[s] ?? 0);
  if (v.phase === 'bid') {
    const past = v.results?.slice(0, (v.round ?? 1) - 1).slice(-3) ?? [];
    let bids = 0,
      tricks = 0;
    for (const hand of past) {
      bids += hand.bids[rival];
      tricks += hand.won.reduce((sum, n) => sum + n, 0);
    }
    if (!tricks) return a;
    return best([a, b], (bid) => Math.abs(bid / v.hand.length - bids / tricks), false);
  }
  const last = v.history.at(-1);
  const card =
    v.table[(rival - v.leader + 4) % 4] ?? (last && last.cards[(rival - last.leader + 4) % 4]);
  if (card === undefined) return a;
  return best([a, b], (c) => Math.abs(strength(c, v.trump) - strength(card, v.trump)), false);
}

// Recalculate demand after every trick. Taking an unwanted trick can turn an
// underbid table into a contest for the last few tricks.
function reversal(v: View, moves: number[]) {
  const need = v.bids[v.seat] - v.won[v.seat];
  const demand = v.bids.reduce((sum, bid, s) => sum + Math.max(0, bid - v.won[s]), 0);
  const direction = Math.sign(demand - v.hand.length);
  if (!direction || need <= 0 || need >= v.hand.length) return greedy(league, v);
  const prior = preferences(
    direction > 0 ? { kind: 'ppo', weights: actor } : { kind: 'dqn', weights: dqn },
    v,
    moves,
  );
  return best(moves, (c) => {
    const takes = winner([...v.table, c], v.trump) === v.table.length;
    const power = strength(c, v.trump) / 27;
    // When ducks are scarce, spend the most dangerous card that still loses.
    const urgency = takes ? direction * (3 + 3 * power) : -direction * 3 * power;
    return prior.get(c)! + urgency;
  });
}

export function unseen(style: HiddenStyle, v: View, random: Random): number {
  const moves = choices(v);
  if (moves.length === 1) return moves[0];
  const rivals = [1, 2, 3].map((i) => (v.seat + i) % 4);
  if (style === 'mimic') return mimic(v, rivals);
  if (style === 'closer') {
    if (v.phase !== 'play') return greedy(actor, v);
    if (v.scores && v.round && v.round >= 11 && v.round <= 13) {
      return matchWin({ kind: 'ppo', weights: actor }, v, random, 16);
    }
    if (v.hand.length === 2 && v.table.length === 3) return best(moves, (c) => exactLastTwo(v, c));
    return greedy(actor, v);
  }
  if (style === 'reversal') return v.phase === 'play' ? reversal(v, moves) : greedy(league, v);

  // Pressure values both our score and the projected score of the strongest
  // rival after this hand. That rival can differ across simulated outcomes.
  if (v.phase !== 'play') return chooseDqn(dqn, v);
  const prior = preferences({ kind: 'dqn', weights: dqn }, v, moves);
  const anchor = best(moves, (c) => prior.get(c)!);
  const scores = v.scores ?? [0, 0, 0, 0];
  const top = Math.max(...rivals.map((s) => scores[s]));
  return search(v, moves, anchor, random, 16, 'flat', prior, {
    payoff(target, bids, won) {
      let next = -Infinity;
      for (const s of rivals) next = Math.max(next, scores[s] + score(bids[s], won[s]));
      return score(target, won[v.seat]) - 0.75 * (next - top);
    },
  });
}
