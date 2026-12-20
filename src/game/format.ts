import type { Difficulty, GameState } from './types';

export const MAX_ROUNDS = 15;
const HARD_HANDS = [7, 6, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6, 7] as const;
export const roundLimit = (difficulty: Difficulty) =>
  difficulty === 'hard' ? HARD_HANDS.length : MAX_ROUNDS;
export const handSize = (state: Pick<GameState, 'difficulty' | 'round'>, round = state.round) =>
  state.difficulty === 'hard' ? HARD_HANDS[round - 1] : round;
