import { choices } from '../src/ai/engine/features.ts';
import { rng, type View } from '../src/ai/engine/rules.ts';
import { choose } from './amazo.ts';
import { specialist } from './roles.ts';
import { advantage } from './selector.ts';
import { alternatives, comparisonFeatures } from './selectorInput.ts';

export type KakashiModel = 'kakashi' | 'kakashi-2';

// Hiruzen uses the ensemble for bidding and play. Darwin already evaluates that
// proposal first, so the first model can reuse both proposals and their features.
export function proposals(model: KakashiModel, input: View, seed: number, samples = 64) {
  const v = input.phase === 'play' || !input.bids.length ? input : { ...input, bids: [] };
  const moves = choices(v);
  if (moves.length === 1) return { a: moves[0], b: moves[0] };
  if (v.phase === 'trump') {
    const a = specialist('council-t', v, rng(seed), samples);
    return { a, b: a };
  }
  if (model === 'kakashi') {
    const { a, b, features } = alternatives(v, seed, samples);
    if (!features || advantage(features) <= 0) return { a, b: a };
    return { a, b, features };
  }
  if (model !== 'kakashi-2') throw Error('Unknown Kakashi model');
  const a = specialist('council-t', v, rng(seed), samples);
  const b = choose('darwin-2', v, seed, samples);
  return a === b ? { a, b } : { a, b, features: comparisonFeatures(v, moves, a, b) };
}
