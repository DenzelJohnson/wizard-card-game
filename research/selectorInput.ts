// Paired proposals see the same private observation and the same initial search
// stream. They cannot inspect the actual deal or another player's current bid.
import { decide } from '../src/ai/engine/base.ts';
import { opponentStrength } from '../src/ai/engine/adaptive.ts';
import { choices, encode, CONTEXT, ACTION, INPUT } from '../src/ai/engine/features.ts';
import { qValues } from '../src/ai/engine/dqn.ts';
import { logits } from '../src/ai/engine/ppo.ts';
import dqn from '../src/ai/engine/league-dqn.json' with { type: 'json' };
import ppo from '../src/ai/engine/ppo-actor.json' with { type: 'json' };
import leaguePpo from '../src/ai/engine/league-ppo.json' with { type: 'json' };
import { rng, type Random, type View } from '../src/ai/engine/rules.ts';

export function alternatives(v: View, seed: number | Random, samples = 64) {
  const view = v.phase === 'play' || !v.bids.length ? v : { ...v, bids: [] };
  const moves = choices(view);
  if (moves.length === 1) return { a: moves[0], b: moves[0] };
  // Browsers pass a stream rather than the numeric tournament seed.
  // Save only the draws needed to replay that stream for the second expert.
  const draws: number[] = [];
  let cursor = 0;
  const first =
    typeof seed === 'number'
      ? rng(seed)
      : () => {
          const draw = seed();
          draws.push(draw);
          return draw;
        };
  const second =
    typeof seed === 'number' ? rng(seed) : () => (cursor < draws.length ? draws[cursor++] : seed());
  const a = decide('ensemble', view, first, samples);
  const b = decide('league-hybrid-dqn', view, second, samples);
  if (a === b) return { a, b };
  return { a, b, features: comparisonFeatures(view, moves, a, b) };
}

// Share the same ordered pair representation across the learned move selectors.
export function comparisonFeatures(view: View, moves: number[], a: number, b: number) {
  const i = moves.indexOf(a),
    j = moves.indexOf(b);
  if (i < 0 || j < 0) throw Error('Invalid proposal');
  const x = new Float32Array(INPUT);
  encode(view, moves, x);
  const features = [
    Number(view.phase === 'trump'),
    Number(view.phase === 'bid'),
    Number(view.phase === 'play'),
    ...x.subarray(0, CONTEXT),
  ];
  for (const idx of [i, j]) {
    const start = CONTEXT + ACTION * idx;
    features.push(...x.subarray(start, start + ACTION));
  }
  const panel = [
    qValues(dqn[view.phase], x, moves.length),
    logits(ppo[view.phase], x, moves.length),
    logits(leaguePpo[view.phase], x, moves.length),
  ];
  for (const [k, values] of panel.entries()) {
    const peak = Math.max(...values),
      scale = k === 0 ? 0.1 : 6;
    features.push(
      Math.exp((values[i] - peak) / scale),
      Math.exp((values[j] - peak) / scale),
      Math.tanh((values[j] - values[i]) / scale),
    );
  }
  const history = view.results?.slice(0, Math.max(0, (view.round ?? 1) - 1)) ?? [];
  const ratings = [1, 2, 3].map((d) => opponentStrength(history, (view.seat + d) % 4));
  features.push(...ratings, Math.min(...ratings), Math.max(...ratings));
  return features;
}
