import { decide } from '../src/ai/engine/base.ts';
import { choices } from '../src/ai/engine/features.ts';
import type { Random, View } from '../src/ai/engine/rules.ts';
import { roleInput } from './roleInput.ts';
import { predictValue } from './regression.ts';
import weights from './weights/roles.json' with { type: 'json' };

export const combinations = [
  'roles-t',
  'roles-b',
  'roles-p',
  'roles-tb',
  'roles-tp',
  'roles-bp',
  'roles-tbp',
  'roles-th',
] as const;
// Keep the original eight Phase 9 combinations separate for historical replays.
export type Combination = (typeof combinations)[number] | 'council-t' | 'council-b';

export function value(phase: View['phase'], inputs: number[]) {
  return predictValue(weights[phase], inputs);
}

export function route(model: Combination, phase: View['phase']) {
  if (model === 'council-t') return phase === 'trump' ? 'specialist' : 'ensemble';
  if (model === 'council-b') return phase === 'bid' ? 'specialist' : 'ensemble';
  if (!combinations.includes(model)) throw Error('Unknown combination');
  const flags = model.slice('roles-'.length);
  if (flags.includes(phase[0])) return 'specialist';
  return phase === 'play' && flags !== 'th' ? 'ensemble' : 'league-hybrid-dqn';
}

export function specialist(model: Combination, v: View, random: Random, samples = 64) {
  const view = v.phase === 'play' || !v.bids.length ? v : { ...v, bids: [] };
  const player = route(model, view.phase);
  if (player !== 'specialist') return decide(player, view, random, samples);
  const options = choices(view);
  if (options.length === 1) return options[0];
  const { moves, rows } = roleInput(view, random, samples);
  const scores = rows.map((row) => value(view.phase, row));
  return moves[scores.indexOf(Math.max(...scores))];
}
