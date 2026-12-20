import { qValues, type QNetwork } from './dqn.ts';
import { logits } from './ppo.ts';
import type actor from './ppo-actor.json';
import { encode, INPUT } from './features.ts';
import type { View } from './rules.ts';

export type Guide = { kind: 'ppo'; weights: typeof actor } | { kind: 'dqn'; weights: QNetwork };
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
