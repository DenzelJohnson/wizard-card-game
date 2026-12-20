import type { GameState, RoundFormat } from './types';

export const MAX_ROUNDS = 15;
export const SEVEN_HANDS = [7, 6, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6, 7] as const;

export const roundLimit = (format: RoundFormat) =>
  format === 'seven' ? SEVEN_HANDS.length : MAX_ROUNDS;

export const handSize = (state: Pick<GameState, 'roundFormat' | 'round'>, round = state.round) =>
  state.roundFormat === 'seven' ? SEVEN_HANDS[round - 1] : round;
