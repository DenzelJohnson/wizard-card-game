import { deck, J, W, legal, suit, winner, type Trick } from '../ai/engine/rules';
import { SEVEN_HANDS } from '../game/format';
import { scoreRound } from '../game/scoring';
import { createDeck } from '../game/deck';
import { SUITS, type Card } from '../game/types';

// Use the model's card codes. The four copies of each special are interchangeable.
const cards = createDeck();
export function face(code: number): Card {
  return cards[code === W ? 52 : code === J ? 56 : code];
}
export const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

export interface Result {
  round: number;
  bids: number[];
  won: number[];
  scores: number[];
  plays: Trick[];
  trump: number;
}

export interface Match {
  names: string[];
  firstDealer: number;
  round: number;
  scores: number[];
  results: Result[];
  hand: number[];
  up: number | null;
  trump: number | null;
  bids: (number | null)[];
  playing: boolean;
  plays: number[];
}

const emptyDeal = () => ({
  up: null,
  trump: null,
  hand: [],
  bids: [null, null, null, null],
  playing: false,
  plays: [],
});

export function newMatch(names: string[], firstDealer: number): Match {
  return {
    names: names.map((n) => n.trim()),
    firstDealer,
    round: 1,
    scores: [0, 0, 0, 0],
    results: [],
    ...emptyDeal(),
  };
}

export function editMatch(m: Match, round: number, scores: number[]): Match {
  if (round === m.round) return { ...m, scores };
  return { ...m, ...emptyDeal(), round, scores, results: m.results.filter((r) => r.round < round) };
}

export function setUpCard(m: Match, up: number | null): Match {
  return { ...m, up, trump: up === null || up === W ? null : up === J ? -1 : suit(up) };
}

// Replaying the observed sequence makes undo and score corrections independent
// of the camera, with no hidden hands or simulated deal to keep in sync.
export function table(m: Match) {
  const size = SEVEN_HANDS[m.round - 1];
  const dealer = (m.firstDealer + m.round - 1) % 4;
  let leader = (dealer + 1) % 4;
  const history: Trick[] = [];
  const won = [0, 0, 0, 0];
  const remaining = [...m.hand];
  const unseen = [...deck];
  function remove(list: number[], card: number) {
    const i = list.indexOf(card);
    if (i === -1) throw Error('Card already accounted for');
    list.splice(i, 1);
  }
  for (const c of m.hand) remove(unseen, c);
  if (m.up !== null) remove(unseen, m.up);
  let trick: number[] = [];
  for (const c of m.plays) {
    if ((leader + trick.length) % 4 === 0) {
      if (!legal(remaining, trick).includes(c)) throw Error('Illegal play');
      remove(remaining, c);
    } else remove(unseen, c);
    trick.push(c);
    if (trick.length === 4) {
      history.push({ leader, cards: trick });
      leader = (leader + winner(trick, m.trump!)) % 4;
      won[leader]++;
      trick = [];
    }
  }
  const turn = (leader + trick.length) % 4;
  const complete = history.length === size;
  const missingBids = m.bids.some((b) => b === null);
  const ready = m.hand.length === size && m.up !== null && m.trump !== null;
  const options = m.playing && turn === 0 ? legal(remaining, trick) : unseen;
  const totals = m.scores.map((s, i) =>
    complete && m.bids[i] !== null ? s + scoreRound(m.bids[i], won[i]) : s,
  );
  return {
    size,
    dealer,
    leader,
    turn,
    won,
    remaining,
    history,
    trick,
    unseen,
    options,
    ready,
    complete,
    missingBids,
    totals,
  };
}

export function finishRound(m: Match): Match {
  const t = table(m);
  if (!t.complete || t.missingBids || m.round >= SEVEN_HANDS.length) return m;
  const result = {
    round: m.round,
    scores: m.scores,
    bids: m.bids as number[],
    won: t.won,
    plays: t.history,
    trump: m.trump!,
  };
  return {
    ...m,
    ...emptyDeal(),
    results: [...m.results, result],
    scores: t.totals,
    round: m.round + 1,
  };
}

export function validMatch(m: Match) {
  try {
    return checkRecord(m);
  } catch {
    // A locally stored deal can be incomplete or contain a duplicate card.
    return false;
  }
}

function checkRecord(m: Match) {
  const inRange = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n < max;
  if (
    !Number.isInteger(m.round) ||
    !inRange(m.round - 1, SEVEN_HANDS.length) ||
    !inRange(m.firstDealer, 4) ||
    !Array.isArray(m.names) ||
    m.names.length !== 4 ||
    !m.names.every((n) => n.trim()) ||
    !Array.isArray(m.scores) ||
    m.scores.length !== 4 ||
    !m.scores.every(Number.isSafeInteger) ||
    !Array.isArray(m.bids) ||
    m.bids.length !== 4 ||
    !Array.isArray(m.results) ||
    !Array.isArray(m.plays) ||
    !Array.isArray(m.hand) ||
    typeof m.playing !== 'boolean'
  )
    return false;
  // The advisor replays prior rounds in fixed-size buffers. Only pass complete,
  // ordered four-seat records whose trick winners agree with the trace.
  let previous = 0;
  for (const r of m.results) {
    if (!Number.isInteger(r.round) || r.round <= previous || r.round >= m.round) return false;
    previous = r.round;
    const size = SEVEN_HANDS[r.round - 1];
    if (
      ![r.bids, r.won, r.scores].every((a) => Array.isArray(a) && a.length === 4) ||
      !r.scores.every(Number.isSafeInteger) ||
      !r.bids.every((b) => inRange(b, size + 1)) ||
      !Number.isInteger(r.trump) ||
      !inRange(r.trump + 1, 5) ||
      !Array.isArray(r.plays) ||
      r.plays.length !== size
    )
      return false;
    let leader = (m.firstDealer + r.round) % 4;
    const won = [0, 0, 0, 0];
    const available = [...deck];
    for (const trick of r.plays) {
      if (trick.leader !== leader || !Array.isArray(trick.cards) || trick.cards.length !== 4)
        return false;
      for (const c of trick.cards) {
        const index = available.indexOf(c);
        if (index < 0) return false;
        available.splice(index, 1);
      }
      leader = (leader + winner(trick.cards, r.trump)) % 4;
      won[leader]++;
    }
    if (!won.every((n, i) => n === r.won[i])) return false;
  }
  const t = table(m);
  return (
    m.hand.length <= t.size &&
    m.plays.length <= t.size * 4 &&
    (m.playing ? t.ready : !m.plays.length) &&
    (m.up === W
      ? m.trump === null || inRange(m.trump, SUITS.length)
      : m.trump === setUpCard(m, m.up).trump) &&
    m.bids.every((b) => b === null || inRange(b, t.size + 1))
  );
}

export type Target = 'hand' | 'up' | 'play';

export function addCard(m: Match, target: Target, card: number): Match | null {
  const t = table(m);
  if (!t.options.includes(card) || t.complete || (target === 'play') !== m.playing) return null;
  if (target === 'play') return { ...m, plays: [...m.plays, card] };
  if (target === 'up') return m.up === null ? setUpCard(m, card) : null;
  return m.hand.length < t.size ? { ...m, hand: [...m.hand, card] } : null;
}
