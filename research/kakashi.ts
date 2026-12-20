import type { View } from '../src/ai/engine/rules.ts';
import { proposals, type KakashiModel } from './kakashiInput.ts';
import { predictValue } from './regression.ts';
import selectors from './weights/kakashi.json' with { type: 'json' };

export function preference(model: KakashiModel, features: number[]) {
  return predictValue(selectors[model], features);
}

export function kakashi(model: KakashiModel, view: View, seed: number, samples = 64) {
  const { a, b, features } = proposals(model, view, seed, samples);
  return features && preference(model, features) > 0 ? b : a;
}
