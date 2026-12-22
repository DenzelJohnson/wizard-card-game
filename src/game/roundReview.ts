import { handSize } from './format';
import {
  PLAYER_IDS,
  type BidRecord,
  type Card,
  type CompletedTrick,
  type GameState,
  type PlayedCard,
  type PlayerId,
  type Suit,
} from './types';

export interface ReviewTrick {
  readonly plays: readonly PlayedCard[];
  readonly winnerId?: PlayerId;
}

export type ReviewDecision =
  | { readonly kind: 'trump'; readonly suit: Suit }
  | { readonly kind: 'bid'; readonly bid: number }
  | { readonly kind: 'play'; readonly trickIndex: number; readonly card: Card };

export interface ReviewRound {
  readonly number: number;
  readonly dealerId: PlayerId;
  readonly startingHand: readonly Card[];
  readonly tricks: readonly ReviewTrick[];
  readonly trump: Suit | null;
  readonly upCard: Card | null | undefined;
  readonly bids: readonly BidRecord[];
  readonly decisions: readonly ReviewDecision[];
}

export function reviewRounds(state: GameState): ReviewRound[] {
  const rounds = state.roundScores.map((record) => makeRound(
    state,
    record.round,
    record.completedTricks ?? (record.round === state.round ? state.completedTricks : []),
    record.trump,
    record.revealedUpCard ?? (record.round === state.round ? state.revealedUpCard : undefined),
    record.players.map(({ playerId, bid }) => ({ playerId, bid })),
  ));

  if (state.phase !== 'round-setup' && rounds.at(-1)?.number !== state.round) {
    const tricks: ReviewTrick[] = [...state.completedTricks];
    if (state.currentTrick.length > 0) {
      tricks.push({
        plays: state.currentTrick,
        winnerId: state.phase === 'trick-result' ? state.activePlayerId ?? undefined : undefined,
      });
    }
    rounds.push(makeRound(
      state,
      state.round,
      tricks,
      state.trump,
      state.revealedUpCard,
      state.phase === 'bidding' ? state.bids.filter(({ playerId }) => playerId === 'human') : state.bids,
      state.hands.human,
    ));
  }

  return rounds;
}

function makeRound(
  state: GameState,
  number: number,
  tricks: readonly ReviewTrick[],
  trump: Suit | null,
  upCard: ReviewRound['upCard'],
  bids: readonly BidRecord[],
  remainingHand: readonly Card[] = [],
): ReviewRound {
  const roundsBack = (state.round - number) % PLAYER_IDS.length;
  const dealerIndex = (PLAYER_IDS.indexOf(state.dealerId) + PLAYER_IDS.length - roundsBack) % PLAYER_IDS.length;
  const dealerId = PLAYER_IDS[dealerIndex];
  const startingHand = [...remainingHand];
  const decisions: ReviewDecision[] = [];
  if (dealerId === 'human' && upCard?.kind === 'wizard' && trump !== null) {
    decisions.push({ kind: 'trump', suit: trump });
  }
  const ownBid = bids.find(({ playerId }) => playerId === 'human');
  if (ownBid) decisions.push({ kind: 'bid', bid: ownBid.bid });
  tricks.forEach(({ plays }, trickIndex) => {
    const played = plays.find(({ playerId }) => playerId === 'human');
    if (played) {
      startingHand.push(played.card);
      decisions.push({ kind: 'play', trickIndex, card: played.card });
    }
  });

  return { number, dealerId, startingHand, tricks, trump, upCard, bids, decisions };
}

// Rebuild only the information available to the advisor just before this decision.
export function replayDecision(
  state: GameState,
  round: ReviewRound,
  decision: ReviewDecision,
): GameState | undefined {
  if (round.upCard === undefined || round.startingHand.length !== handSize(state, round.number)) {
    return;
  }

  const completedTricks: CompletedTrick[] = [];
  const tricksWon = { human: 0, ember: 0, rowan: 0, mira: 0 };
  let currentTrick: readonly PlayedCard[] = [];
  let hand = round.startingHand;
  if (decision.kind === 'play') {
    if (round.bids.length !== PLAYER_IDS.length) return;
    const earlierPlays = new Set<string>();
    for (const trick of round.tricks.slice(0, decision.trickIndex)) {
      if (trick.winnerId === undefined) return;
      completedTricks.push({ plays: trick.plays, winnerId: trick.winnerId });
      tricksWon[trick.winnerId]++;
      const played = trick.plays.find(({ playerId }) => playerId === 'human');
      if (played) earlierPlays.add(played.card.id);
    }
    const plays = round.tricks[decision.trickIndex].plays;
    currentTrick = plays.slice(0, plays.findIndex(({ playerId }) => playerId === 'human'));
    hand = hand.filter(({ id }) => !earlierPlays.has(id));
  }

  const roundScores = state.roundScores.filter((record) => record.round < round.number);
  const scores = { human: 0, ember: 0, rowan: 0, mira: 0 };
  for (const { playerId, cumulative } of roundScores.at(-1)?.players ?? []) {
    scores[playerId] = cumulative;
  }

  return {
    ...state,
    round: round.number,
    phase: decision.kind === 'play' ? 'playing' : decision.kind === 'bid' ? 'bidding' : 'choose-trump',
    activePlayerId: 'human',
    dealerId: round.dealerId,
    drawPile: [],
    hands: { human: hand, ember: [], rowan: [], mira: [] },
    trump: decision.kind === 'trump' ? null : round.trump,
    revealedUpCard: round.upCard,
    bids: decision.kind === 'play' ? round.bids : [],
    currentTrick,
    completedTricks,
    tricksWon,
    scores,
    roundScores,
    events: [],
  };
}
