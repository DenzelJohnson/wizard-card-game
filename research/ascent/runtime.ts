/// <reference types="vite/client" />
// The only mutable inputs are overwritten on every decision. The WebAssembly
// module has no access to the game engine, opponent labels, stock or files.
import type { View, Trick } from '../../src/ai/engine/rules.ts';
import { greedy, logits } from '../../src/ai/engine/ppo.ts';
import { choices, encode, INPUT } from '../../src/ai/engine/features.ts';
import { exactOne } from '../../src/ai/engine/exact.ts';
import ppo from '../../src/ai/engine/ppo-actor.json' with { type: 'json' };
import forecast from '../weights/summit-forecast.json' with { type: 'json' };
import future from '../weights/ascent.json' with { type: 'json' };

const engines = {
  2: './engine.wasm',
  3: './engine-3.wasm',
  8: '../summit/inference.wasm',
} as const;
type Version = keyof typeof engines;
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
  analysis_rows?(): number;
  analysis_count?(): number;
  analysis_samples?(): number;
}
export interface MoveOption {
  readonly action: number;
  readonly score: number;
  readonly simulation?: {
    readonly payoff: number;
    readonly margin: number;
    readonly exactBid: number;
    readonly win: number;
    readonly pairedError?: number;
  };
}
export interface MoveEvaluation {
  readonly best: number;
  readonly options: readonly MoveOption[];
  readonly method: 'forced' | 'exact' | 'policy' | 'search';
}
type Simulator = {
  frame: Int32Array;
  choose: () => number;
  estimate?: () => number;
  readOptions?: () => MoveOption[];
};
const simulators = new Map<Version, Simulator>();
// Keep the exact frozen binaries. Vite bundles these as data URLs. In Node
// the benchmark runner reads the same files directly, without a browser shim.
const bundled = import.meta.env
  ? import.meta.glob<string>(['./engine.wasm', './engine-3.wasm', '../summit/inference.wasm'], {
      eager: true,
      query: '?url&inline',
      import: 'default',
    })
  : undefined;
export function loadAnalysisSimulator(uri: string, version: 3 | 8) {
  return loadSimulator(embeddedBytes(uri), version === 8 ? forecast.bid : undefined);
}

function embeddedBytes(uri: string) {
  if (!uri?.startsWith('data:')) throw Error('Expected embedded WebAssembly');
  return Uint8Array.from(atob(uri.slice(uri.indexOf(',') + 1)), (c) => c.charCodeAt(0));
}

function bytes(version: Version) {
  const path = engines[version];
  if (bundled) return embeddedBytes(bundled[path]);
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
  const sim = loadSimulator(bytes(version), version === 8 ? forecast.bid : undefined);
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
  const { analysis_rows: rows, analysis_count: count, analysis_samples: samples } = wasm;
  const sim: Simulator = {
    estimate: wasm.estimate,
    frame: new Int32Array(wasm.memory.buffer, wasm.frame(), 1024),
    choose: wasm.choose,
    readOptions: rows && count && samples ? () => {
      const length = count();
      const data = new Float64Array(wasm.memory.buffer, rows(), length * 7);
      const worlds = samples();
      return Array.from({ length }, (_, i) => {
        const offset = i * 7;
        return {
          action: data[offset],
          score: data[offset + 1],
          simulation: worlds ? {
            payoff: data[offset + 2],
            margin: data[offset + 3],
            exactBid: data[offset + 4],
            win: data[offset + 5],
            pairedError: worlds > 1 ? data[offset + 6] : undefined,
          } : undefined,
        };
      });
    } : undefined,
  };
  return sim;
}

export function ascent(
  view: View,
  seed: number,
  samples = 64,
  version: Version = 2,
  simulator?: Simulator,
  report?: (options: MoveOption[]) => void,
) {
  const moves = choices(view);
  if (moves.length === 1) return moves[0];
  if (view.phase === 'trump' && (version === 2 || view.hand.length === 1)) return greedy(ppo, view);
  const play = view.phase === 'play';
  if (!play && view.hand.length === 1) return Number(exactOne(view) > 3 / 7);
  const sim = simulator ?? engine(version);
  const { frame, choose, estimate } = sim;
  const round = view.round ?? 1,
    prior = (view.results ?? []).slice(0, round - 1)
      .map((record, i) => ({ record: record as typeof record & { plays?: Trick[] }, round: i + 1 }))
      .filter(({ record }) => record.plays !== undefined);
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
  prior.forEach(({ record, round: previousRound }, i) => {
    const h = record as typeof record & { plays: Trick[]; trump: number; scores?: number[] };
    if (!h.plays?.length || h.plays.some((t) => t.cards.length !== 4))
      throw Error('Incomplete public hand');
    write(i + 1, h.plays, h.plays.length, 52, h.trump, 0, [], h.scores, h.bids, previousRound);
  });
  if (view.phase === 'trump') {
    if (!estimate) throw Error('Missing trump evaluation');
    // Compare the best bid attainable in each suit on matched random deals.
    const prior = greedy(ppo, view);
    let best = prior,
      high = -Infinity;
    const options: MoveOption[] = [];
    for (const suit of moves) {
      frame[9] = suit;
      const bid = choose();
      const value = estimate() + (suit === prior ? 0.45 : 0);
      if (report) {
        const metrics = sim.readOptions?.().find(({ action }) => action === bid)?.simulation;
        // Within-suit errors compare bids. They cannot certify a gap between suits.
        options.push({ action: suit, score: value, simulation: metrics && { ...metrics, pairedError: undefined } });
      }
      if (value > high) {
        high = value;
        best = suit;
      }
    }
    report?.(options);
    return best;
  }
  const action = choose();
  if (!moves.includes(action)) throw Error('Invalid rollout action');
  if (report) report(sim.readOptions?.() ?? []);
  return action;
}

export function evaluateSearch(
  view: View, seed: number, samples: number, simulator: Simulator, version: 3 | 8,
): MoveEvaluation {
  const moves = choices(view);
  if (moves.length === 1) {
    return { best: moves[0], options: [{ action: moves[0], score: 0 }], method: 'forced' };
  }
  if (view.hand.length === 1 && view.phase === 'bid') {
    const win = exactOne(view);
    return {
      best: Number(win > 3 / 7),
      method: 'exact',
      options: [0, 1].map((action) => ({
        action,
        score: action === 0 ? 20 - 30 * win : 40 * win - 10,
      })),
    };
  }
  if (view.hand.length === 1 && view.phase === 'trump') {
    const features = new Float32Array(INPUT);
    encode(view, moves, features);
    const scores = logits(ppo.trump, features, moves.length);
    return {
      best: greedy(ppo, view),
      method: 'policy',
      options: moves.map((action, i) => ({ action, score: scores[i] })),
    };
  }
  let options: MoveOption[] = [];
  const best = ascent(view, seed, samples, version, simulator, (rows) => { options = rows; });
  if (options.length !== moves.length || !options.every(({ action }) => moves.includes(action))) {
    throw Error('Missing search evaluations');
  }
  return { best, options, method: options.every(({ simulation }) => simulation) ? 'search' : 'policy' };
}
