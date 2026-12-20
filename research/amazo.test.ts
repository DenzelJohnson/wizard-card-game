import { expect, test } from 'vitest';
import { choices } from '../src/ai/engine/features.ts';
import type { View } from '../src/ai/engine/rules.ts';
import { candidates, ACTION_WIDTH } from './candidates.ts';
import { SCOUT_WIDTH } from './scout.ts';
import { choose, fused } from './amazo.ts';
import first from './weights/amazo-1.json' with { type: 'json' };
import second from './weights/amazo-2.json' with { type: 'json' };

const bid: View = {
  phase: 'bid',
  round: 2,
  scores: [40, 20, 50, 10],
  seat: 0,
  leader: 1,
  hand: [5, 8, 9, 10, 12, 24],
  trump: 1,
  up: 14,
  table: [],
  history: [],
  won: [0, 0, 0, 0],
  bids: [],
  results: [{ bids: [2, 2, 3, 1], won: [2, 1, 3, 1] }],
};

test('Amazo masks bids and only evaluates distinct legal expert proposals', () => {
  let compared = 0;
  for (const view of [bid, { ...bid, phase: 'trump' as const, up: 53, trump: -1 }]) {
    for (let seed = 0; seed < 5; seed++) {
      const batch = candidates(view, seed, 8);
      expect(batch).toEqual(candidates({ ...view, bids: [6, 5, 4, 3] }, seed, 8));
      expect(new Set(batch.moves).size).toBe(batch.moves.length);
      expect(batch.moves.every((m) => choices(view).includes(m))).toBe(true);
      for (const row of batch.rows) {
        expect(row).toHaveLength(ACTION_WIDTH + SCOUT_WIDTH);
        expect(fused(row)).toHaveLength(180);
        expect(fused(row).every(Number.isFinite)).toBe(true);
        compared++;
      }
    }
  }
  expect(compared).toBeGreaterThan(0);
});

test('only completed hand results enter the model, and the control drops past hands', () => {
  const future = { bids: [2, 2, 2, 2], won: [1, 2, 2, 1] };
  expect(candidates(bid, 15)).toEqual(
    candidates({ ...bid, results: [...bid.results!, future] }, 15),
  );
  expect(choose('amazo-blind', bid, 15)).toBe(choose('amazo', { ...bid, results: [] }, 15));
});

test('all research checkpoints follow suit and replay exactly', () => {
  const v: View = {
    ...bid,
    hand: [1, 8, 22, 24, 45, 53],
    phase: 'play',
    leader: 3,
    table: [0],
    bids: [2, 1, 0, 1],
  };
  const options = choices(v);
  expect(options).toEqual([1, 8, 53]);
  for (const model of ['darwin-2', 'doomsday-2', 'amazo', 'amazo-blind'] as const) {
    const move = choose(model, v, 1807);
    expect(options).toContain(move);
    expect(choose(model, v, 1807)).toBe(move);
  }
  for (const net of [first, second]) expect(options).toContain(choose('amazo', v, 99, 64, net));
  expect(choose('amazo', { ...v, hand: [8, 24] }, 217)).toBe(8);
});
