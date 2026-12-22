// These fixtures distinguish Candidate 9 from the incumbent on all phases.
import assert from 'node:assert/strict';
import { paired } from './index.mjs';
import { inferred } from '../summit/index.mjs';
import { move } from '../policy.mjs';
import { suit } from '../../src/ai/engine/rules.ts';

const cases = [
  ['play', [17, 18, 19, 38, 41, 48, 52], 15, 17, 18],
  ['bid', [10, 15, 21, 28, 32, 48, 52], 35, 1, 2],
  ['trump', [6, 22, 29, 32, 34, 41, 47], 53, 2, 3],
];
const seed = 12345;
for (const [phase, hand, up, action, baseline] of cases) {
  const view = {
    phase, seat: 0, hand, round: 1, up, trump: up === 53 ? -1 : suit(up),
    leader: phase === 'trump' ? 1 : 0, scores: [0, 0, 0, 0], table: [],
    bids: phase === 'play' ? [1, 1, 2, 1] : [], won: [0, 0, 0, 0], history: [],
  };
  const copy = structuredClone(view);
  assert.equal(inferred(view, seed), baseline);
  assert.equal(move({ model: 'cell-9', view, seed }), action);
  const history = [{
    bids: [1, 1, 3, 2], won: [7, 0, 0, 0], scores: [0, 0, 0, 0], trump: -1,
    plays: Array.from({ length: 7 }, (_, i) => ({
      leader: 0, cards: [12 - i, 25 - i, 38 - i, 51 - i],
    })),
  }];
  // Interleave another position with a completed public hand. No carried
  // match history or extra metadata supplied by a caller may affect the move.
  paired({ ...view, round: 13, results: history }, 98765, 4);
  const extra = { opponents: ['rival'], league: 'irrelevant', stock: [53], dealSeed: 44 };
  assert.equal(paired({ ...view, ...extra }, seed), action);
  assert.deepEqual(view, copy);
}
