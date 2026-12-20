// Offline only. Private holdings label proposals after the model has finished
// choosing them. Each continuation policy receives just its own observation.
import { winner, score } from '../src/ai/engine/rules.ts';
import { outcome } from '../research/matchWin.ts';

export function continuation(v, hands, action, choose) {
  const holding = hands.map((h) => h.slice());
  const state = { ...v, history: v.history.slice(), table: v.table.slice(), won: v.won.slice() };
  const act = (seat, phase) => choose({ ...state, phase, seat, hand: holding[seat] });
  if (v.phase === 'trump') state.trump = action;
  if (v.phase !== 'play') {
    state.bids = holding.map((_, s) =>
      v.phase === 'bid' && s === v.seat ? action : act(s, 'bid'),
    );
  }
  let first = v.phase === 'play';
  while (holding[v.seat].length || state.table.length) {
    const s = (state.leader + state.table.length) % 4,
      hand = holding[s];
    const card = first ? action : hand.length === 1 ? hand[0] : act(s, 'play');
    first = false;
    const i = hand.indexOf(card);
    if (i < 0) throw new Error('Counterfactual card missing');
    hand.splice(i, 1);
    state.table.push(card);
    if (state.table.length === 4) {
      state.history.push({ leader: state.leader, cards: state.table });
      state.leader = (state.leader + winner(state.table, state.trump)) % 4;
      state.won[state.leader]++;
      state.table = [];
    }
  }
  const bid = state.bids[v.seat];
  return [score(bid, state.won[v.seat]), outcome(v)(bid, state.bids, state.won)];
}
