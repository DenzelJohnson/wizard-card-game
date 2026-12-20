import leagueDqn from './league-dqn.json' with { type: 'json' };
import leaguePpo from './league-ppo.json' with { type: 'json' };
import network from './dqn-network.json' with { type: 'json' };
import { chooseDqn, qValues } from './dqn.ts';
import actor from './ppo-actor.json' with { type: 'json' };
import { greedy, logits } from './ppo.ts';
import { choices, encode, INPUT } from './features.ts';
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
  'hybrid-ppo',
  'hybrid-dqn',
  'league-ppo',
  'league-dqn',
  'league-hybrid-ppo',
  'league-hybrid-dqn',
] as const;
export type Model = (typeof models)[number];

// Pair trump selection and search guidance with the same frozen checkpoint.
export type Guide = { kind: 'ppo'; weights: typeof actor } | { kind: 'dqn'; weights: typeof network };
const guides: Partial<Record<Model, Guide>> = {
  'hybrid-ppo': { kind: 'ppo', weights: actor },
  'hybrid-dqn': { kind: 'dqn', weights: network },
  'league-hybrid-ppo': { kind: 'ppo', weights: leaguePpo },
  'league-hybrid-dqn': { kind: 'dqn', weights: leagueDqn },
};

// Score only the legal root actions. Never encode a sampled opponent hand.
// Temperatures put typical PPO logit gaps and DQN value gaps on similar
// scales. The maximum adjustment is one trick bonus in hand points.
export function preferences(guide: Guide, v: View, options: number[]) {
  const x = new Float32Array(INPUT);
  encode(v, options, x);
  const ppo = guide.kind === 'ppo';
  const scores = ppo
    ? logits(guide.weights[v.phase], x, options.length)
    : qValues(guide.weights[v.phase], x, options.length);
  const top = Math.max(...scores);
  const temperature = ppo ? 6 : 0.1;
  return new Map(options.map((a, i) => [a, 10 * Math.expm1((scores[i] - top) / temperature)]));
}

export function decide(
  model: Model,
  v: View,
  random: Random,
  samples = model === 'statistical' ? 16 : 64,
): number {
  if (model === 'league-dqn') return chooseDqn(leagueDqn, v);
  if (model === 'league-ppo') return greedy(leaguePpo, v);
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
  const guide = guides[model];
  if (v.phase === 'trump') {
    if (guide?.kind === 'ppo') return greedy(guide.weights, v);
    if (guide?.kind === 'dqn') return chooseDqn(guide.weights, v);
    return model === 'random' ? Math.floor(random() * 4) : chooseSuit(v.hand);
  }
  const bidding = v.phase === 'bid';
  const options = choices(v);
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
  const prior = guide ? preferences(guide, v, options) : undefined;
  const mode = model === 'flat' ? 'flat' : 'math';
  const tree = mode === 'math' && !bidding && n >= 4;
  return search(
    v,
    options,
    fallback,
    random,
    tree ? samples * options.length : samples,
    mode,
    prior,
  );
}
