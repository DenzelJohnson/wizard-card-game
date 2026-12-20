import { ACTION, CONTEXT, choices, encode } from '../src/ai/engine/features.ts';
import { J, W, suit, type View } from '../src/ai/engine/rules.ts';

// One token per held card and per public trick, including the table if nonempty.
// Trick cards are in play order. Leadership is relative to the acting seat.
export const STATE = CONTEXT + 3 + 3 + 3 + 4 + 8;
export const OPTION = ACTION + 4;
export const EVENT = 40;

function card(dst: Float32Array, offset: number, c: number) {
  if (c < 0) return;
  if (c === J || c === W) {
    dst[offset + (c === J ? 5 : 6)] = 1;
  } else {
    dst[offset + suit(c)] = 1;
    dst[offset + 4] = ((c % 13) + 1) / 13;
    dst[offset + 7] = Number(c % 13 === 12);
  }
}

export function transformerInput(v: View, moves = choices(v)) {
  const shared = new Float32Array(CONTEXT + ACTION * moves.length);
  encode(v, moves, shared);
  const state = new Float32Array(STATE);
  state.set(shared.subarray(0, CONTEXT));
  const phase = v.phase === 'trump' ? 0 : v.phase === 'bid' ? 1 : 2;
  state[CONTEXT + phase] = 1;
  const scores = v.scores ?? [0, 0, 0, 0];
  const remaining = Math.max(1, 14 - (v.round ?? 1));
  for (let i = 0; i < 4; i++) {
    const seat = (v.seat + i) % 4;
    if (i > 0) {
      const gap = scores[v.seat] - scores[seat];
      state[CONTEXT + 2 + i] = Math.tanh(gap / 80);
      state[CONTEXT + 5 + i] = Math.tanh(gap / (30 * Math.sqrt(remaining)));
    }
    // Bids are revealed together, after all bids have been chosen.
    if (v.phase === 'play') state[CONTEXT + 9 + i] = v.bids[seat] / 4;
  }
  card(state, CONTEXT + 13, v.up);
  const options = new Float32Array(moves.length * OPTION);
  moves.forEach((a, i) => {
    const start = CONTEXT + ACTION * i;
    options.set(shared.subarray(start, start + ACTION), i * OPTION);
    if (v.phase === 'trump') options[i * OPTION + ACTION + a] = 1;
    if (v.phase === 'play' && a < J) options[i * OPTION + ACTION + suit(a)] = 1;
  });

  const count = v.hand.length + v.history.length + Number(v.table.length > 0);
  const events = new Float32Array(count * EVENT);
  let offset = 0;
  for (const c of v.hand) {
    card(events, offset, c);
    events[offset + 37] = 1;
    offset += EVENT;
  }
  function trick(cards: number[], leader: number, age: number) {
    cards.forEach((c, i) => card(events, offset + i * 8, c));
    events[offset + 32 + ((leader - v.seat + 4) % 4)] = 1;
    events[offset + 36] = age / 6;
    events[offset + (age ? 38 : 39)] = 1;
    offset += EVENT;
  }
  v.history.forEach((t, i) => trick(t.cards, t.leader, v.history.length - i));
  if (v.table.length) trick(v.table, v.leader, 0);
  return { state, options, events, phase };
}
