// The only mutable inputs are overwritten on every decision. The WebAssembly
// module has no access to the game engine, opponent labels, stock or files.
import { readFileSync } from 'node:fs';
import { greedy } from '../../src/ai/engine/ppo.ts';
import { choices } from '../../src/ai/engine/features.ts';
import { exactOne } from '../../src/ai/engine/exact.ts';
import ppo from '../../src/ai/engine/ppo-actor.json' with { type: 'json' };
import future from '../weights/ascent.json' with { type: 'json' };

let sim;
function engine() {
  if (sim) return sim;
  const code = new WebAssembly.Module(readFileSync(new URL('./engine.wasm', import.meta.url)));
  const { exports: wasm } = new WebAssembly.Instance(code, { env: Math });
  const packed = new Float32Array(wasm.memory.buffer, wasm.weights(), 3 * 2112);
  [ppo.bid, ppo.play, future].forEach((w, i) => {
    if (w.length !== 2112) throw Error('Invalid rollout network');
    packed.set(w, 2112 * i);
  });
  wasm.init();
  sim = { frame: new Int32Array(wasm.memory.buffer, wasm.frame(), 1024), choose: wasm.choose };
  return sim;
}

export function ascent(view, seed, samples = 64) {
  const moves = choices(view);
  if (moves.length === 1) return moves[0];
  if (view.phase === 'trump') return greedy(ppo, view);
  const play = view.phase === 'play';
  if (!play && view.hand.length === 1) return Number(exactOne(view) > 3 / 7);
  const { frame, choose } = engine();
  const round = view.round ?? 1,
    prior = (view.results ?? []).slice(0, round - 1);
  if (
    round < 1 ||
    round > 13 ||
    view.hand.length + view.history.length > 7 ||
    !Number.isInteger(samples) ||
    samples < 1 ||
    samples > 2048
  )
    throw Error('Outside ascent format');
  frame.fill(0);
  frame.set([+play, view.seat, seed, samples, prior.length]);
  function write(index, plays, size, up, trump, leader, table, scores, bids, r) {
    const offset = 8 + 52 * index;
    const cards = plays.flatMap((t) => t.cards).concat(table);
    if (cards.length > 28 || size > 7 || size < 1 || cards.some((c) => c < 0 || c > 53))
      throw Error('Invalid hand trace');
    frame.set([size, trump, up, r, plays[0]?.leader ?? leader, cards.length], offset);
    if (scores) frame.set(scores, offset + 6);
    if (bids) frame.set(bids, offset + 10);
    frame.set(cards, offset + 14);
  }
  write(
    0,
    view.history,
    view.history.length + view.hand.length,
    view.up,
    view.trump,
    view.leader,
    view.table,
    view.scores,
    play ? view.bids : null,
    round,
  );
  frame.set([view.hand.length, ...view.hand], 8 + 42);
  // Historical score sheets omit upcards. Use a neutral special placeholder
  // for those reconstructed contexts. The declared trump is always public.
  prior.forEach((h, i) =>
    write(i + 1, h.plays, h.plays.length, 52, h.trump, 0, [], h.scores, h.bids, i + 1),
  );
  const action = choose();
  if (!moves.includes(action)) throw Error('Invalid rollout action');
  return action;
}
