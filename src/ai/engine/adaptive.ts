import { profile, type PublicResult } from './profile.ts';
import coefficients from './opponent-weights.json' with { type: 'json' };
import type { View } from './rules.ts';

// Evidence is specific to the observed seat, never to a player ID or model.
// Rebuilding the estimate from completed hands also works after a saved game resumes.
export function opponentStrength(results: PublicResult[], seat: number) {
  const features = profile(results, seat);
  const logit = coefficients.reduce((sum, w, i) => sum + w * features[i], 0);
  return 1 / (1 + Math.exp(-logit));
}

export function strategy(
  v: Pick<View, 'seat' | 'round' | 'results'>,
): 'ensemble' | 'league-hybrid-dqn' {
  const prior = v.results?.slice(0, Math.max(0, (v.round ?? 1) - 1)) ?? [];
  if (!prior.length) return 'ensemble';
  let total = 0;
  for (let s = 0; s < 4; s++) {
    if (s !== v.seat) total += opponentStrength(prior, s);
  }
  return total >= 1.5 ? 'ensemble' : 'league-hybrid-dqn';
}
