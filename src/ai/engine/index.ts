import network from './dqn-network.json' with { type: 'json' };
import { chooseDqn } from './dqn.ts';
import actor from './ppo-actor.json' with { type: 'json' };
import { greedy } from './ppo.ts';
import { classicMedium } from './classic.ts';
import { best, legal, type Random, type View } from './rules.ts';
import { advanced, advancedBid, basic, chooseSuit, estimate, tactic } from './baselines.ts';
import { exactOne, exactLastTwo } from './exact.ts';
import { search } from './search.ts';

export const models = [
  'random',
  'classic-easy',
  'classic-medium',
  'basic',
  'intermediate',
  'advanced',
  'statistical',
  'stat-4',
  'stat-64',
  'stat-256',
  'flat',
  'math',
  'ppo',
  'dqn',
] as const;
export type Model = (typeof models)[number];

export function decide(
  model: Model,
  v: View,
  random: Random,
  samples = model === 'statistical' ? 16 : 64,
): number {
  if (model === 'dqn') return chooseDqn(network, v);
  if (model === 'ppo') return greedy(actor, v);
  if (model === 'stat-4' || model === 'stat-64' || model === 'stat-256') {
    return decide('statistical', v, random, Number(model.slice(5)));
  }
  if (model === 'classic-medium') return classicMedium(v);
  if (model === 'classic-easy') {
    // Classic Easy gives each physical card a chance, including duplicate specials.
    if (v.phase === 'play') {
      const moves = legal(v.hand, v.table);
      return moves[Math.floor(random() * moves.length)];
    }
    return decide('random', v, random);
  }
  const n = v.hand.length;
  if (v.phase === 'trump')
    return model === 'random' ? Math.floor(random() * 4) : chooseSuit(v.hand);
  const bidding = v.phase === 'bid';
  const options = bidding
    ? Array.from({ length: n + 1 }, (_, i) => i)
    : [...new Set(legal(v.hand, v.table))];
  if (options.length === 1) return options[0];
  if (model === 'random') return options[Math.floor(random() * options.length)];
  if (model === 'basic') return basic(v, options);
  if (model === 'intermediate')
    return bidding
      ? estimate(v.hand, v.trump, v.seat === v.leader)
      : tactic(options, v.table, v.trump, v.bids[v.seat] - v.won[v.seat]);
  const fallback = bidding ? advancedBid(v) : advanced(v, options);
  if (model === 'advanced') return fallback;
  if (model === 'statistical') {
    if (n === 1 || (!bidding && n > 3)) return fallback;
    return search(
      v,
      bidding ? options.filter((b) => Math.abs(b - fallback) <= 1) : options,
      fallback,
      random,
      samples,
      model,
    );
  }
  if (n === 1) return Number(exactOne(v, 'match') > 3 / 7);
  if (!bidding && n === 2 && v.table.length === 3) return best(options, (c) => exactLastTwo(v, c));
  const tree = model === 'math' && !bidding && n >= 4;
  return search(v, options, fallback, random, tree ? samples * options.length : samples, model);
}
