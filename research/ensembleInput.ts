import { choices, encode, INPUT } from '../src/ai/engine/features.ts';
import { qValues } from '../src/ai/engine/dqn.ts';
import { logits } from '../src/ai/engine/ppo.ts';
import { J, W, type Random, type View } from '../src/ai/engine/rules.ts';
import dqn from '../src/ai/engine/league-dqn.json' with { type: 'json' };
import ppo from '../src/ai/engine/ppo-actor.json' with { type: 'json' };
import leaguePpo from '../src/ai/engine/league-ppo.json' with { type: 'json' };
import { belief } from './belief.ts';
import { matchWin } from './matchWin.ts';

// Four experts propose legal actions. Score each proposal by its support
// from each expert, including the three neural networks' preference gaps.
export const experts = ['league-dqn', 'ppo', 'league-ppo', 'belief-dqn'];
export const CHANNELS = 7;

export function proposals(v: View, random: Random, samples: number) {
  if (v.phase !== 'play' && v.bids.length) v = { ...v, bids: [] };
  const legal = choices(v);
  if (legal.length === 1) return { forced: legal[0] };
  const x = new Float32Array(INPUT);
  encode(v, legal, x);
  const values = [
    qValues(dqn[v.phase], x, legal.length),
    logits(ppo[v.phase], x, legal.length),
    logits(leaguePpo[v.phase], x, legal.length),
  ];
  const peaks = values.map((y) => Math.max(...y));
  const actions = values.map((y, i) => legal[y.indexOf(peaks[i])]);
  // Save the search budget on unanimous choices until the final two
  // rounds, when a win could depend on departing from hand-point play.
  if (actions.every((c) => c === actions[0]) && ((v.round ?? 1) < 12 || v.phase === 'trump')) {
    return { forced: actions[0] };
  }
  const useSearch = v.phase !== 'trump' && v.round && v.scores;
  actions.push(
    useSearch ? matchWin({ kind: 'dqn', weights: dqn }, v, random, samples, belief(v)) : actions[0],
  );
  if (actions.every((c) => c === actions[0])) return { forced: actions[0] };

  const support = actions.map((a) => {
    const i = legal.indexOf(a);
    return [
      ...actions.map((b) => Number(b === a)),
      ...values.map((y, j) => Math.exp((y[i] - peaks[j]) / (j === 0 ? 0.1 : 6))),
    ];
  });
  const n = v.hand.length,
    round = v.round ?? 1;
  const playing = v.phase === 'play';
  const need = playing ? v.bids[v.seat] - v.won[v.seat] : 0;
  const scores = v.scores ?? [0, 0, 0, 0];
  const deficit = Math.max(...scores.filter((_, i) => i !== v.seat)) - scores[v.seat];
  const context = [
    1,
    Number(v.phase === 'bid'),
    Number(v.phase === 'trump'),
    n / 7,
    Number(n <= 2),
    Number(n === 1),
    Number(v.leader === v.seat),
    v.table.length / 3,
    Number(v.table.length === 3),
    Number(need > 0),
    Number(playing && need >= n),
    Number(v.trump < 0),
    Number(v.hand.includes(W)),
    Number(v.hand.includes(J)),
    Number(v.up === W),
    Number(round >= 12),
    Number(round === 13),
    Math.tanh(deficit / 60),
    Number(round >= 12 && deficit > 0),
    Number(round === 13 && Math.abs(deficit) <= 40),
  ];
  return { actions, support, context };
}
