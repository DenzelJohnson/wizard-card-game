import { expect, it, vi } from 'vitest';
import { createMatch, reduceGame } from '../game/state';
import { SUITS } from '../game/types';
import { decide } from './engine';
import { privateView } from './modelAction';

// Simulate a ranking change without editing any hint or analysis setting.
it.each(['cell-3', 'council-t'] as const)('follows a promotion of %s for advice and grading', async (leader) => {
  vi.resetModules();
  vi.doMock('./catalog', async (original) => {
    const catalog = await original<typeof import('./catalog')>();
    const hardModels = [leader, ...catalog.hardModels.filter((model) => model !== leader)];
    return { ...catalog, hardModels, topHardModel: hardModels[0] };
  });
  try {
    const { advisorName, adviceRandom } = await import('./advisor');
    const { catalog } = await import('./catalog');
    const { hardHint } = await import('./hard');
    const { analyzeMoves } = await import('./moveAnalysis');
    const state = reduceGame(createMatch(56, 'hard', 'cell-8'), { type: 'DEAL_ROUND' });
    const view = privateView(state, leader);
    const expected = decide(leader, view, adviceRandom(1, 0, 0));
    expect(advisorName).toBe(catalog[leader].name);
    expect(hardHint(state)).toMatchObject({ type: 'CHOOSE_TRUMP', suit: SUITS[expected] });
    const grades = await analyzeMoves(view);
    expect(grades).toHaveLength(4);
    expect(grades[0].action).toBe(expected);
    expect(grades[0].detail).toContain(advisorName);
    expect(grades.slice(1).every(({ grade }) => grade === 'Alternative')).toBe(leader === 'council-t');
  } finally {
    vi.doUnmock('./catalog');
    vi.resetModules();
  }
});
