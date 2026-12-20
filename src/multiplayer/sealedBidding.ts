import { handSize } from '../game/format';
import { computerAction } from './computerAction';
import type { Computers } from './types';
import { nextPlayerId, reduceGame } from '../game/state';
import { PLAYER_IDS, type GameAction, type GameState, type PlayerId } from '../game/types';
import { roomComputers, type RoomMember } from './model';

export function sealedBidState(
  state: GameState,
  submissions: readonly GameAction[],
  members: readonly RoomMember[],
  computers: Computers = roomComputers({ difficulty: state.difficulty, human_seat_count: members.length }),
): GameState | null {
  if (state.phase !== 'bidding' || state.activePlayerId === null) return null;

  const humanBids = humanBidValues(state, submissions, members);
  if (humanBids === null) return null;

  // All computers bid from the same snapshot, before any bids are applied.
  let rng = state.rng;
  const bids = { ...humanBids };
  for (const playerId of PLAYER_IDS) {
    const model = computers[playerId];
    if (!model) continue;
    if (bids[playerId] !== undefined) return null;
    const choice = computerAction({ ...state, activePlayerId: playerId, rng }, model);
    if (choice?.action.type !== 'PLACE_BID') return null;
    bids[playerId] = choice.action.bid;
    rng = choice.rng;
  }
  let next: GameState = { ...state, rng };
  let playerId = state.activePlayerId;

  for (let count = 0; count < 4; count += 1) {
    const bid = bids[playerId];
    if (bid === undefined) return null;
    const reduced = reduceGame(next, { type: 'PLACE_BID', playerId, bid });
    if (reduced === next) return null;
    next = reduced;
    playerId = nextPlayerId(playerId);
  }

  return next.phase === 'playing' && next.bids.length === 4 ? next : null;
}

function humanBidValues(
  state: GameState,
  submissions: readonly GameAction[],
  members: readonly RoomMember[],
): Partial<Record<PlayerId, number>> | null {
  const humanSeatIds = new Set(members.map(({ seat_id }) => seat_id));
  if (humanSeatIds.size !== members.length) return null;

  const bids: Partial<Record<PlayerId, number>> = {};
  for (const submission of submissions) {
    if (submission.type !== 'PLACE_BID') continue;
    if (
      !humanSeatIds.has(submission.playerId) ||
      !Number.isInteger(submission.bid) ||
      submission.bid < 0 ||
      submission.bid > handSize(state) ||
      bids[submission.playerId] !== undefined
    ) {
      return null;
    }
    bids[submission.playerId] = submission.bid;
  }

  return [...humanSeatIds].every((playerId) => bids[playerId] !== undefined) ? bids : null;
}
