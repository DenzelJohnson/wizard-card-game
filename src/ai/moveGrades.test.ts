import { describe, expect, it } from 'vitest';

import type { IsagiEvaluation } from '../../research/ascent/runtime';
import { gradeIsagi, needsBrillianceCheck } from './moveGrades';

function search(...rows: [action: number, score: number, margin: number, pairedError?: number][]): IsagiEvaluation {
  return {
    best: rows[0][0],
    method: 'search',
    options: rows.map(([action, score, margin, pairedError = 0.05]) => ({
      action, score,
      simulation: { payoff: score, margin, pairedError, exactBid: 0.55, win: 0.25 },
    })),
  };
}

describe('Isagi move grades', () => {
  it('keeps close plays Textbook even on a high internal scale', () => {
    const grade = gradeIsagi({ round: 2, phase: 'play' }, search([0, 4290, 80], [1, 4289.8, 80]));
    expect(grade.map(({ grade }) => grade)).toEqual(['Textbook', 'Textbook']);
  });

  it('reserves Brilliant for a close edge confirmed by a second search', () => {
    const initial = search([4, 91.3, 9], [5, 91.2, 9]);
    expect(needsBrillianceCheck(initial)).toBe(true);
    expect(gradeIsagi({ round: 2, phase: 'play' }, initial)[0].grade).toBe('Textbook');
    expect(gradeIsagi({ round: 2, phase: 'play' }, initial, search([4, 91.3, 9], [5, 91.17, 9]))[0].grade)
      .toBe('Brilliant');
    expect(gradeIsagi({ round: 2, phase: 'play' }, initial, search([5, 91.3, 9], [4, 91.2, 9]))[0].grade)
      .toBe('Textbook');
  });

  it('distinguishes small, substantial, and decisive losses using paired evidence', () => {
    const grade = gradeIsagi({ round: 3, phase: 'bid' }, search(
      [0, 90, 20], [1, 87, 17], [2, 80, 10], [3, 67, -3], [4, 67, -3, 25],
    ));
    expect(grade.map(({ action, grade }) => [action, grade])).toEqual([
      [0, 'Textbook'], [1, 'Inaccuracy'], [4, 'Inaccuracy'], [2, 'Mistake'], [3, 'Blunder'],
    ]);
  });

  it('orders equally graded moves by Isagi’s score and prefers its chosen move on a tie', () => {
    const evaluation = search([4, 90, 20], [3, 89.5, 19], [1, 90, 20], [2, 89.9, 20]);
    const grades = gradeIsagi({ round: 3, phase: 'play' }, {
      ...evaluation,
      options: [...evaluation.options].reverse(),
    });
    expect(grades.map(({ grade }) => grade)).toEqual(Array(4).fill('Textbook'));
    expect(grades.map(({ action }) => action)).toEqual([4, 1, 2, 3]);
  });

  it('treats a forced play as Textbook', () => {
    expect(gradeIsagi({ round: 1, phase: 'play' }, {
      best: 53, method: 'forced', options: [{ action: 53, score: 0 }],
    })).toEqual([{ action: 53, grade: 'Textbook', detail: 'Only legal move.' }]);
  });
});
