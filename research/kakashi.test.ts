import { expect, test } from 'vitest';
import { rng, W, type View } from '../src/ai/engine/rules.ts';
import { choices } from '../src/ai/engine/features.ts';
import { specialist } from './roles.ts';
import { selectMove } from './selector.ts';
import { choose } from './amazo.ts';
import { proposals } from './kakashiInput.ts';
import { kakashi, preference } from './kakashi.ts';
import { models } from '../reports/phase17-training.json' with { type: 'json' };

const names = ['kakashi', 'kakashi-2'] as const;
const v: View = {
  seat: 0,
  phase: 'bid',
  leader: 1,
  hand: [0, 9, 15, 21, W],
  up: 18,
  trump: 1,
  bids: [],
  won: [0, 0, 0, 0],
  history: [],
  table: [],
  round: 3,
  scores: [0, 20, 60, 30],
  results: [
    { bids: [1, 2, 2, 1], won: [2, 2, 1, 2] },
    { bids: [0, 1, 3, 1], won: [0, 2, 2, 2] },
  ],
};

test('both learned selectors reproduce held-out predictions', () => {
  for (const name of names) {
    const { features, predictions } = models[name].holdout;
    features.forEach((x, i) => expect(preference(name, x)).toBeCloseTo(predictions[i], 7));
  }
});

test('trump goes to Hiruzen and both nominees match the original parents', () => {
  for (const name of names) {
    let differences = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const random = rng(seed * 101);
      const hand = [0, 1, 2, 3, 4].map((i) => i * 10 + Math.floor(random() * 10));
      const views: View[] = [
        { ...v, phase: 'trump', up: W, trump: -1, hand },
        { ...v, hand, up: 50, trump: 3 },
        { ...v, hand, up: 50, trump: 3, phase: 'play', leader: 0, bids: [1, 2, 1, 0] },
        { ...v, phase: 'play', hand: [W], round: 7, leader: 0, bids: [1, 0, 0, 0] },
      ];
      for (const view of views) {
        const h = specialist('council-t', view, rng(seed), 8);
        const rival =
          view.phase === 'trump'
            ? h
            : name === 'kakashi'
              ? selectMove(view, seed, 8)
              : choose('darwin-2', view, seed, 8);
        const pair = proposals(name, view, seed, 8);
        expect([pair.a, pair.b]).toEqual([h, rival]);
        const move = kakashi(name, view, seed, 8);
        expect(choices(view)).toContain(move);
        expect([h, rival]).toContain(move);
        if (h !== rival) differences++;
        const secret = {
          ...view,
          stock: [2, 9],
          hands: [[5], [6], [9], [1]],
          bids: view.phase === 'play' ? view.bids : [2, 2, 2, 2],
        };
        expect(kakashi(name, secret, seed, 8)).toBe(move);
      }
    }
    expect(differences).toBeGreaterThan(0);
  }
});
