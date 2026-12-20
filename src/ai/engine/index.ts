// Keep the archived players for saved matches. Only the new league finalists
// need to add their research code and checkpoints to the browser bundle.
import { decide as baseline, models as archived } from './base.ts';
import type { Random, View } from './rules.ts';
import { specialist } from '../../../research/roles.ts';
import { selectMove } from '../../../research/selector.ts';
import { analyze } from '../../../research/zero.ts';
import generation2 from '../../../research/weights/zero-2.json' with { type: 'json' };
export { preferences, type Guide } from './base.ts';

export const models = [
  ...archived,
  'zero-2',
  'roles-b',
  'roles-t',
  'roles-tb',
  'move-selector',
] as const;
export type Model = (typeof models)[number];

export function decide(
  model: Model,
  view: View,
  random: Random,
  samples = model === 'statistical' ? 16 : 64,
): number {
  switch (model) {
    case 'zero-2':
      return analyze(view, random, samples, generation2).action;
    case 'roles-b':
    case 'roles-t':
    case 'roles-tb':
      return specialist(model, view, random, samples);
    case 'move-selector':
      return selectMove(view, random, samples);
    default:
      return baseline(model, view, random, samples);
  }
}
