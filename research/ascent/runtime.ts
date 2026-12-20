/// <reference types="vite/client" />
// The only mutable inputs are overwritten on every decision. The WebAssembly
// module has no access to the game engine, opponent labels, stock or files.
import type { View, Trick } from '../../src/ai/engine/rules.ts';
import { greedy } from '../../src/ai/engine/ppo.ts';
import { choices } from '../../src/ai/engine/features.ts';
import { exactOne } from '../../src/ai/engine/exact.ts';
import ppo from '../../src/ai/engine/ppo-actor.json' with { type: 'json' };
import future from '../weights/ascent.json' with { type: 'json' };

type Version = 2 | 3;
interface Exports {
  memory: WebAssembly.Memory;
  frame(): number;
  weights(): number;
  init(): void;
  choose(): number;
  estimate?(): number;
  parameters?(): number;
  fitHeads?(): void;
  forecastSize?(): number;
}
type Simulator = { frame: Int32Array; choose: () => number; estimate?: () => number };
const simulators = new Map<Version, Simulator>();
// Keep the exact frozen binaries. Vite bundles these as data URLs. In Node
// the benchmark runner reads the same files directly, without a browser shim.
const bundled = import.meta.env
  ? import.meta.glob<string>(['./engine.wasm', './engine-3.wasm'], {
      eager: true,
      query: '?url&inline',
      import: 'default',
    })
  : undefined;
function bytes(version: Version) {
  const path = version === 2 ? './engine.wasm' : './engine-3.wasm';
  if (bundled) {
    const uri = bundled[path];
    if (!uri?.startsWith('data:')) throw Error('Expected embedded WebAssembly');
    return Uint8Array.from(atob(uri.slice(uri.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  }
  const host = globalThis as typeof globalThis & {
    process: { getBuiltinModule(name: 'fs'): { readFileSync(path: URL): Uint8Array } };
  };
  return new Uint8Array(
    host.process.getBuiltinModule('fs').readFileSync(new URL(path, import.meta.url)),
  );
}
function engine(version: Version): Simulator {
  const existing = simulators.get(version);
  if (existing) return existing;
  const sim = loadSimulator(bytes(version));
  simulators.set(version, sim);
  return sim;
}

export function loadSimulator(binary: Uint8Array<ArrayBuffer>, extra?: number[]) {
  const code = new WebAssembly.Module(binary);
  const wasm = new WebAssembly.Instance(code, { env: { tanh: Math.tanh, exp: Math.exp } })
    .exports as unknown as Exports;
  const packed = new Float32Array(wasm.memory.buffer, wasm.weights(), 3 * 2112);
  [ppo.bid, ppo.play, future].forEach((w, i) => {
    if (w.length !== 2112) throw Error('Invalid rollout network');
    packed.set(w, 2112 * i);
  });
  wasm.init();
  if (extra) {
    const expected = wasm.forecastSize?.() ?? 2144;
    if (!wasm.parameters || !wasm.fitHeads || extra.length !== expected)
      throw Error('Incompatible bidding network');
    new Float32Array(wasm.memory.buffer, wasm.parameters(), extra.length).set(extra);
    wasm.fitHeads();
  }
  const sim = {
    estimate: wasm.estimate,
    frame: new Int32Array(wasm.memory.buffer, wasm.frame(), 1024),
    choose: wasm.choose,
  };
  return sim;
}

export function ascent(
  view: View,
  seed: number,
  samples = 64,
  version: Version = 2,
  simulator?: Simulator,
) {
  const moves = choices(view);
  if (moves.length === 1) return moves[0];
  if (view.phase === 'trump' && (version === 2 || view.hand.length === 1)) return greedy(ppo, view);
  const play = view.phase === 'play';
  if (!play && view.hand.length === 1) return Number(exactOne(view) > 3 / 7);
  const { frame, choose, estimate } = simulator ?? engine(version);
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
  function write(
    index: number,
    plays: Trick[],
    size: number,
    up: number,
    trump: number,
    leader: number,
    table: number[],
    scores: number[] | undefined,
    bids: number[] | null,
    r: number,
  ) {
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
  prior.forEach((record, i) => {
    const h = record as typeof record & { plays: Trick[]; trump: number; scores?: number[] };
    if (!h.plays?.length || h.plays.some((t) => t.cards.length !== 4))
      throw Error('Incomplete public hand');
    write(i + 1, h.plays, h.plays.length, 52, h.trump, 0, [], h.scores, h.bids, i + 1);
  });
  if (view.phase === 'trump') {
    if (!estimate) throw Error('Missing trump evaluation');
    // Compare the best bid attainable in each suit on matched random deals.
    const prior = greedy(ppo, view);
    let best = prior,
      high = -Infinity;
    for (const suit of moves) {
      frame[9] = suit;
      choose();
      const value = estimate() + (suit === prior ? 0.45 : 0);
      if (value > high) {
        high = value;
        best = suit;
      }
    }
    return best;
  }
  const action = choose();
  if (!moves.includes(action)) throw Error('Invalid rollout action');
  return action;
}
