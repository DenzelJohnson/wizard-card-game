import { decide } from '../src/ai/engine/base.ts';
import { ACTION, CONTEXT, INPUT, choices, encode } from '../src/ai/engine/features.ts';
import { qValues } from '../src/ai/engine/dqn.ts';
import { logits } from '../src/ai/engine/ppo.ts';
import dqn from '../src/ai/engine/league-dqn.json' with { type: 'json' };
import ppo from '../src/ai/engine/ppo-actor.json' with { type: 'json' };
import league from '../src/ai/engine/league-ppo.json' with { type: 'json' };
import type { Random, View } from '../src/ai/engine/rules.ts';

export const ROLE_WIDTH = CONTEXT + ACTION + 7;

// Score every legal option, including moves none of the advisers preferred.
export function roleInput(raw: View, random: Random, samples = 64, proposal?: number) {
  const v = raw.phase === 'play' || !raw.bids.length ? raw : { ...raw, bids: [] };
  const moves = choices(v);
  const x = new Float32Array(INPUT);
  encode(v, moves, x);
  const guide =
    proposal ?? decide(v.phase === 'play' ? 'ensemble' : 'league-hybrid-dqn', v, random, samples);
  const votes = [
    qValues(dqn[v.phase], x, moves.length),
    logits(ppo[v.phase], x, moves.length),
    logits(league[v.phase], x, moves.length),
  ];
  const peaks = votes.map((scores) => Math.max(...scores));
  const rows = moves.map((a, i) => {
    const start = CONTEXT + i * ACTION;
    return [
      ...x.subarray(0, CONTEXT),
      ...x.subarray(start, start + ACTION),
      ...votes.flatMap((scores, k) => [
        Number(scores[i] === peaks[k]),
        Math.exp((scores[i] - peaks[k]) / (k ? 6 : 0.1)),
      ]),
      Number(a === guide),
    ].map(Math.fround);
  });
  return { moves, rows };
}
