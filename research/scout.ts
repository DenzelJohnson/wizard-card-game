import type { PublicResult } from '../src/ai/engine/profile.ts';
import {
  J,
  W,
  lead,
  score,
  suit,
  voids,
  winner,
  type Trick,
  type View,
} from '../src/ai/engine/rules.ts';

export type ScoutResult = PublicResult & {
  scores?: number[]; // Before this hand.
  plays?: Trick[];
  trump?: number; // -1 is an observed no-trump hand.
};

// Four prior opportunities for conditional rates. Timing uses more cards
// because each special accounts for only four of the sixty cards.
const rate = (total: number, n: number, prior: number, weight = 4) =>
  (total + prior * weight) / (n + weight);

function margin(scores: number[], s: number) {
  return scores[s] - Math.max(scores[(s + 1) % 4], scores[(s + 2) % 4], scores[(s + 3) % 4]);
}

class Timing {
  cards = 0;
  wizards = 0;
  jesters = 0;
  cardsWithTrump = 0;
  trumps = 0;

  add(card: number, trump: number) {
    this.cards++;
    this.wizards += Number(card === W);
    this.jesters += Number(card === J);
    if (trump >= 0) {
      this.cardsWithTrump++;
      this.trumps += Number(suit(card) === trump);
    }
  }
}

class Rival {
  hands = 0;
  exact = 0;
  overbid = 0;
  underbid = 0;
  missSize = 0;
  zeros = 0;
  zeroHits = 0;
  large = 0;
  largeHits = 0;
  bidShare = 0;
  half = 0;
  ahead = 0;
  aheadShare = 0;
  behind = 0;
  behindShare = 0;
  recent = 0;
  recentShare = 0;
  recentHits = 0;
  early = new Timing();
  late = new Timing();
  chasing = 0;
  chasingTakes = 0;
  met = 0;
  metTakes = 0;
  offSuit = 0;
  cuts = 0;
  leads = 0;
  powerLeads = 0;

  result(bid: number, won: number, size: number, gap: number, recent: boolean) {
    const share = bid / size;
    const hit = Number(bid === won);
    this.hands++;
    this.exact += hit;
    this.overbid += Number(bid > won);
    this.underbid += Number(bid < won);
    this.missSize += Math.abs(bid - won) / size;
    this.bidShare += share;
    this.half += Number(share >= 0.5);
    if (bid === 0) {
      this.zeros++;
      this.zeroHits += hit;
    } else if (bid >= 2) {
      this.large++;
      this.largeHits += hit;
    }
    if (gap > 0) {
      this.ahead++;
      this.aheadShare += share;
    } else if (gap < 0) {
      this.behind++;
      this.behindShare += share;
    }
    if (recent) {
      this.recent++;
      this.recentShare += share;
      this.recentHits += hit;
    }
  }

  change(total: number, recent: number) {
    const k = this.recent;
    if (!k || k === this.hands) return 0;
    return (recent / k - (total - recent) / (this.hands - k)) * (k / (k + 3));
  }

  features(gap: number, mask: number, trump: number, led: number) {
    const { hands, early, late } = this;
    return {
      uncertainty: 4 / (hands + 4),
      exact: rate(this.exact, hands, 0.5),
      overbid: rate(this.overbid, hands, 0.25),
      underbid: rate(this.underbid, hands, 0.25),
      missShare: rate(this.missSize, hands, 0.125),
      zeroBid: rate(this.zeros, hands, 0.25),
      bidShare: rate(this.bidShare, hands, 0.25),
      bidHalf: rate(this.half, hands, 0.25),
      zeroExact: rate(this.zeroHits, this.zeros, 0.5),
      largeExact: rate(this.largeHits, this.large, 0.5),
      bidAhead: rate(this.aheadShare, this.ahead, 0.25),
      bidBehind: rate(this.behindShare, this.behind, 0.25),
      scoreMargin: Math.tanh(gap / 80),
      exactChange: this.change(this.exact, this.recentHits),
      bidChange: this.change(this.bidShare, this.recentShare),
      timingUncertainty: 12 / (12 + early.cards + late.cards),
      earlyWizard: rate(early.wizards, early.cards, 4 / 60, 12),
      lateWizard: rate(late.wizards, late.cards, 4 / 60, 12),
      earlyJester: rate(early.jesters, early.cards, 4 / 60, 12),
      lateJester: rate(late.jesters, late.cards, 4 / 60, 12),
      earlyTrump: rate(early.trumps, early.cardsWithTrump, 13 / 60, 12),
      lateTrump: rate(late.trumps, late.cardsWithTrump, 13 / 60, 12),
      overtakeChasing: rate(this.chasingTakes, this.chasing, 0.5),
      overtakeMet: rate(this.metTakes, this.met, 0.25),
      cut: rate(this.cuts, this.offSuit, 0.5),
      powerLead: rate(this.powerLeads, this.leads, 0.25),
      voidTrump: Number(trump >= 0 && !!(mask & (1 << trump))),
      voidLed: Number(led >= 0 && !!(mask & (1 << led))),
      void0: mask & 1,
      void1: (mask >> 1) & 1,
      void2: (mask >> 2) & 1,
      void3: (mask >> 3) & 1,
    };
  }
}

// The same object layout defines the schema and the serialized values.
const fields = Object.keys(new Rival().features(0, 0, -1, -1));
export const SCOUT_NAMES: readonly string[] = [1, 2, 3].flatMap((offset) =>
  fields.map((name) => `+${offset}.${name}`),
);
export const SCOUT_WIDTH = SCOUT_NAMES.length;

// Count overtakes at the moment the card was played. A later player can
// still beat it. Only settled tricks advance the running trick counts.
function observe(
  rivals: Rival[],
  size: number,
  trump: number,
  bids: number[],
  plays: Trick[],
  table?: Trick,
) {
  const won = [0, 0, 0, 0];
  for (let t = 0; t < plays.length + Number(!!table); t++) {
    const { leader, cards } = plays[t] ?? table!;
    const led = lead(cards);
    const prefix: number[] = [];
    let top = 0;
    for (let i = 0; i < cards.length; i++) {
      const s = (leader + i) % 4;
      const r = rivals[s],
        card = cards[i],
        previous = prefix[top];
      prefix.push(card);
      top = winner(prefix, trump);
      if (t < Math.floor(size / 2)) r.early.add(card, trump);
      if (t >= Math.ceil(size / 2)) r.late.add(card, trump);
      if (t === size - 1) continue; // Last card is forced.
      if (!i) {
        r.leads++;
        r.powerLeads += Number(card === W || suit(card) === trump);
      } else if (previous < J) {
        // A numbered card is winning, so a lead suit exists and no
        // earlier Wizard has made the trick impossible to take.
        if (won[s] < bids[s]) {
          r.chasing++;
          r.chasingTakes += Number(top === i);
        } else {
          r.met++;
          r.metTakes += Number(top === i);
        }
        if (trump >= 0 && led !== trump && card < J && suit(card) !== led) {
          r.offSuit++;
          r.cuts += Number(suit(card) === trump);
        }
      }
    }
    if (cards.length === 4) won[(leader + top) % 4]++;
  }
}

/** Three clockwise rivals. No state survives the call or crosses a match boundary. */
export function scout(v: View): number[] {
  const rivals = [new Rival(), new Rival(), new Rival(), new Rival()];
  const results: ScoutResult[] = v.results ?? [];
  const n = Math.min(results.length, Math.max(0, (v.round ?? 1) - 1));
  const recent = Math.min(3, Math.floor(n / 2));
  const scores = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const hand = results[i];
    const { won, bids, plays, trump } = hand;
    // Public trick totals work for both hand schedules.
    const size = won[0] + won[1] + won[2] + won[3];
    if (!size) continue;
    // Calculate every margin before advancing the running score sheet.
    const start = hand.scores ?? scores;
    for (let s = 0; s < 4; s++) {
      rivals[s].result(bids[s], won[s], size, margin(start, s), i >= n - recent);
    }
    for (let s = 0; s < 4; s++) scores[s] = start[s] + score(bids[s], won[s]);
    if (plays?.length === size && trump !== undefined) observe(rivals, size, trump, bids, plays);
  }

  const play = v.phase === 'play';
  if (play) {
    // At this seat's decision the number of cards left is public.
    const size = v.history.length + v.hand.length;
    observe(rivals, size, v.trump, v.bids, v.history, { leader: v.leader, cards: v.table });
  }
  const masks = play ? voids(v) : [0, 0, 0, 0];
  const led = play ? lead(v.table) : -1;
  const out: number[] = [];
  for (let offset = 1; offset <= 3; offset++) {
    const s = (v.seat + offset) % 4;
    out.push(
      ...Object.values(rivals[s].features(margin(v.scores ?? scores, s), masks[s], v.trump, led)),
    );
  }
  return out;
}
