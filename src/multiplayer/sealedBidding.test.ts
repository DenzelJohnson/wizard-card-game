import { describe, expect, it } from 'vitest';

import { modelAction } from '../ai/modelAction';
import { createMatch, legalActions, reduceGame } from '../game/state';
import type { GameAction, GameState } from '../game/types';
import type { RoomMember } from './model';
import { computerAction } from './computerAction';
import { sealedBidState } from './sealedBidding';

const members: readonly RoomMember[] = [
  { room_id: 'room-1', user_id: 'host', seat_id: 'human', display_name: 'Denzel', joined_at: 'now' },
  { room_id: 'room-1', user_id: 'guest', seat_id: 'ember', display_name: 'Alex', joined_at: 'now' },
];

describe('sealed online bidding', () => {
  it('waits until every human seat has submitted one valid bid', () => {
    const state = biddingState();
    const next = sealedBidState(state, [{ type: 'PLACE_BID', playerId: 'human', bid: 1 }], members);

    expect(next).toBeNull();
  });

  it('reveals every human and computer bid together after the final human submission', () => {
    const state = biddingState();
    const submissions: readonly GameAction[] = [
      { type: 'PLACE_BID', playerId: 'human', bid: 1 },
      { type: 'PLACE_BID', playerId: 'ember', bid: 0 },
    ];

    const next = sealedBidState(state, submissions, members);

    expect(next?.phase).toBe('playing');
    expect(next?.bids).toHaveLength(4);
    expect(next?.bids.map(({ playerId }) => playerId).sort()).toEqual([
      'ember', 'human', 'mira', 'rowan',
    ]);
    expect(next?.bids).toEqual(expect.arrayContaining([
      { playerId: 'human', bid: 1 },
      { playerId: 'ember', bid: 0 },
    ]));
  });

  it('runs separate hard and medium policies for interleaved computer seats', () => {
    // This opening puts a Wizard up with the first seat as dealer.
    const dealt = reduceGame(createMatch(56), { type: 'DEAL_ROUND' });
    expect(dealt.phase).toBe('choose-trump');
    const trump = computerAction(dealt, 'ppo')!.action;
    expect(trump).toEqual(modelAction(dealt, 'ppo'));
    const state = reduceGame(dealt, trump);
    const people = [
      { ...members[0], seat_id: 'ember' as const },
      { ...members[1], seat_id: 'mira' as const },
    ];
    const playing = sealedBidState(state, [
      { type: 'PLACE_BID', playerId: 'ember', bid: 1 },
      { type: 'PLACE_BID', playerId: 'mira', bid: 2 },
    ], people, { human: 'ppo', rowan: 'advanced' })!;
    expect(playing.phase).toBe('playing');
    expect(playing.rng).toEqual(state.rng);
    for (const [playerId, model] of [['human', 'ppo'], ['rowan', 'advanced']] as const) {
      const expected = modelAction({ ...state, activePlayerId: playerId }, model);
      expect(playing.bids).toContainEqual(expect.objectContaining({ playerId, bid: 'bid' in expected && expected.bid }));
    }
    const second = reduceGame(playing, legalActions(playing)[0]);
    expect(second.activePlayerId).toBe('rowan');
    expect(computerAction(second, 'advanced')?.action).toEqual(modelAction(second, 'advanced'));
    expect(second.hardModel).toBeUndefined();
    expect(second.mediumModel).toBeUndefined();
  });

  it('rejects a duplicate or non-member bid submission', () => {
    const state = biddingState();
    const next = sealedBidState(state, [
      { type: 'PLACE_BID', playerId: 'human', bid: 1 },
      { type: 'PLACE_BID', playerId: 'human', bid: 0 },
      { type: 'PLACE_BID', playerId: 'ember', bid: 0 },
      { type: 'PLACE_BID', playerId: 'rowan', bid: 2 },
    ], members);

    expect(next).toBeNull();
  });
});

function biddingState(): GameState {
  for (let seed = 1; seed < 200; seed += 1) {
    const initial = { ...createMatch(seed), round: 2 };
    const dealt = reduceGame(initial, { type: 'DEAL_ROUND' });
    if (dealt.phase === 'bidding') return dealt;
  }

  throw new Error('Unable to create a bidding state.');
}
