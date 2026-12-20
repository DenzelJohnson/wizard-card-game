// Shared four-seat training environment. Only the optional offline label collector
// receives true holdings. Decision callbacks see a single seat's private view.
import { SEVEN_HANDS } from '../src/game/format.ts';
import { deck, W, J, suit, score, winner } from '../src/ai/engine/rules.ts';

export function match(deal, decide, audit = false, observe = undefined, results = undefined) {
  const scores = [0, 0, 0, 0],
    dealer = Math.floor(deal() * 4);
  const points = [],
    decks = [];
  let hits = 0;
  for (const [i, size] of SEVEN_HANDS.entries()) {
    const cards = deck.slice();
    for (let k = 59; k > 0; k--) {
      const j = Math.floor(deal() * (k + 1));
      [cards[k], cards[j]] = [cards[j], cards[k]];
    }
    if (audit) decks.push(cards);
    const button = (dealer + i) % 4,
      first = (button + 1) % 4;
    const hands = [[], [], [], []];
    for (let k = 0; k < 4 * size; k++) hands[(first + k) % 4].push(cards[k]);
    for (const h of hands) h.sort((a, b) => a - b);
    const up = cards[4 * size];
    const v = {
      ...(results ? { results: results.slice() } : {}),
      round: i + 1,
      scores,
      up,
      leader: first,
      table: [],
      bids: [],
      won: [0, 0, 0, 0],
      history: [],
      trump: up < J ? suit(up) : -1,
    };
    const act = (seat, phase) => {
      const view = { ...v, phase, seat, hand: hands[seat] };
      if (observe) observe(view, hands);
      return decide(view);
    };
    if (up === W) v.trump = act(button, 'trump');
    // Construct the array before assigning it so no bidder sees earlier bids.
    v.bids = hands.map((_, seat) => act(seat, 'bid'));
    for (let k = 0; k < size; k++) {
      for (let p = 0; p < 4; p++) {
        const seat = (v.leader + p) % 4,
          card = act(seat, 'play');
        hands[seat].splice(hands[seat].indexOf(card), 1);
        v.table.push(card);
      }
      v.history.push({ leader: v.leader, cards: v.table });
      v.leader = (v.leader + winner(v.table, v.trump)) % 4;
      v.won[v.leader]++;
      v.table = [];
    }
    if (results)
      results.push({
        scores: scores.slice(),
        bids: v.bids,
        won: v.won,
        trump: v.trump,
        plays: v.history,
      });
    points.push(
      v.bids.map((bid, s) => {
        const delta = score(bid, v.won[s]);
        scores[s] += delta;
        if (bid === v.won[s]) hits++;
        return delta;
      }),
    );
  }
  return { dealer, decks, points, scores, hits };
}
