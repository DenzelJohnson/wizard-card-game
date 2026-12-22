// Keep the archived players for saved matches. Only the new league finalists
// need to add their research code and checkpoints to the browser bundle.
import { decide as baseline, models as archived } from './base.ts';
import type { Random, View } from './rules.ts';
import { ascent } from '../../../research/ascent/runtime.ts';
import { cell } from '../../../research/cell.ts';
import { choose } from '../../../research/amazo.ts';
import amazoS2 from '../../../research/weights/amazo-2.json' with { type: 'json' };
import { specialist } from '../../../research/roles.ts';
import { selectMove } from '../../../research/selector.ts';
import { analyze } from '../../../research/zero.ts';
import generation2 from '../../../research/weights/zero-2.json' with { type: 'json' };
export { preferences, type Guide } from './base.ts';

export const models = [
  ...archived,
  'cell-8',
  'cell-3',
  'cell-2',
  'cell-1',
  'darwin-2',
  'amazo-2',
  'council-t',
  'council-b',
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
    case 'cell-8':
      return ascent(view, Math.floor(random() * 2 ** 32), samples, 8);
    case 'cell-2':
    case 'cell-3':
      return ascent(view, Math.floor(random() * 2 ** 32), samples, model === 'cell-3' ? 3 : 2);
    case 'cell-1':
      return cell(view, Math.floor(random() * 2 ** 32), samples);
    case 'darwin-2':
      return choose(model, view, Math.floor(random() * 2 ** 32), samples);
    case 'amazo-2':
      return choose('amazo', view, Math.floor(random() * 2 ** 32), samples, amazoS2);
    case 'zero-2':
      return analyze(view, random, samples, generation2).action;
    case 'council-t':
    case 'council-b':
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
