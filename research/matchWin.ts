// The guide and rollout policy are held fixed when comparing scoring objectives.
import { choices } from '../src/ai/engine/features.ts';
import { preferences, type Guide } from '../src/ai/engine/index.ts';
import { advanced, advancedBid } from '../src/ai/engine/baselines.ts';
import { best, score, type Random, type View } from '../src/ai/engine/rules.ts';
import { search, type SearchOptions } from '../src/ai/engine/search.ts';
import continuation from './weights/continuation.json' with { type: 'json' };

export function matchCredit(totals: number[], seat: number, round: number): number {
  if (round === 13) {
    const max = Math.max(...totals);
    return totals[seat] === max ? 1 / totals.filter((x) => x === max).length : 0;
  }
  const scale = continuation.fits[round - 1].scale;
  let sum = 0;
  for (const total of totals) sum += Math.exp((total - totals[seat]) / scale);
  return 1 / sum;
}

// Express changes in estimated first-place credit in approximately hand-point
// units near an even scoreboard. This constant scaling is shared by all moves.
export function outcome(v: View) {
  const { round, scores, seat } = v;
  if (!round || !scores || round > 13 || scores.length !== 4) throw Error('Missing match context');
  const base = matchCredit(scores, seat, round);
  const factor = round === 13 ? 100 : (continuation.fits[round - 1].scale * 16) / 3;
  const totals = [0, 0, 0, 0];
  return (target: number, bids: number[], won: number[]) => {
    for (let s = 0; s < 4; s++)
      totals[s] = scores[s] + score(s === seat ? target : bids[s], won[s]);
    return (matchCredit(totals, seat, round) - base) * factor;
  };
}

export function matchWin(
  guide: Guide,
  v: View,
  random: Random,
  samples = 64,
  likelihood?: SearchOptions['likelihood'],
  control = false,
) {
  const moves = choices(v);
  if (moves.length === 1) return moves[0];
  const prior = preferences(guide, v, moves);
  if (v.phase === 'trump') return best(moves, (x) => prior.get(x)!);
  const fallback = v.phase === 'bid' ? advancedBid(v) : advanced(v, moves);
  const budget = v.phase === 'play' && v.hand.length >= 4 ? samples * moves.length : samples;
  return search(v, moves, fallback, random, budget, 'math', prior, {
    payoff: control ? undefined : outcome(v),
    likelihood,
    terminal: !control && v.round === 13,
  });
}
