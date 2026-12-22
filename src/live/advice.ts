import { adviceRandom } from '../ai/advisor';
import { topHardModel } from '../ai/catalog';
import { decide } from '../ai/engine';
import { J, W, legal, rng, suit, type View } from '../ai/engine/rules';
import { table, type Match } from './game';

export interface Advice {
  phase: View['phase'];
  choice: number;
  assumptions: string[];
}

export function advise(m: Match, bestShot = false): Advice | null {
  const t = table(m);
  if (t.complete || (!t.remaining.length && (m.playing || m.up === null))) return null;
  const phase = m.playing
    ? 'play'
    : m.up === W && m.trump === null && t.dealer === 0
      ? 'trump'
      : 'bid';
  const assumptions: string[] = [];
  if (m.hand.length < t.size) assumptions.push('missing hand cards');
  if (m.up === null) assumptions.push('face-up card');
  else if (m.trump === null && phase !== 'trump') assumptions.push('dealer’s trump');
  if (m.playing) {
    if (t.missingBids) assumptions.push('unrecorded bids');
    if (t.turn !== 0) {
      // A player who has already acted must wait for the next trick.
      if (t.trick.length > (4 - t.leader) % 4) return null;
      assumptions.push('plays before your turn');
    }
  }
  if (assumptions.length && !bestShot) return null;

  // Sample plausible completions without changing any observations. Never pass
  // a negative up-card index or a partial trick out of turn to the model.
  const random = rng(0x15a61 + 32 * m.round + m.plays.length);
  const votes = new Map<number, number>();
  const approximate = assumptions.length > 0;
  for (let i = 0; i < (approximate ? 9 : 1); i++) {
    const pool = [...t.unseen];
    const draw = () => pool.splice(Math.floor(random() * pool.length), 1)[0];
    const hand = [...t.remaining];
    for (let n = m.hand.length; n < t.size; n++) hand.push(draw());
    const up = m.up ?? draw();
    const trump =
      m.trump ??
      (up === W ? (phase === 'trump' ? -1 : Math.floor(random() * 4)) : up === J ? -1 : suit(up));
    const cards = [...t.trick];
    if (m.playing) while ((t.leader + cards.length) % 4 !== 0) cards.push(draw());
    const view: View = {
      phase,
      seat: 0,
      round: m.round,
      scores: m.scores,
      results: m.results,
      hand: hand.sort((a, b) => a - b),
      up,
      trump,
      leader: t.leader,
      table: cards,
      bids: m.playing ? m.bids.map((b) => b ?? Math.floor(t.size / 4 + random())) : [],
      won: t.won,
      history: t.history,
    };
    const move = approximate
      ? decide(topHardModel, view, random, 12)
      : decide(topHardModel, view, adviceRandom(m.round, view.history.length, view.table.length));
    if (phase === 'play' && !legal(t.remaining, t.trick).includes(move)) continue;
    votes.set(move, (votes.get(move) ?? 0) + 1);
  }
  const [choice] = [...votes.keys()].sort((a, b) => votes.get(b)! - votes.get(a)!);
  return choice === undefined ? null : { phase, choice, assumptions };
}
