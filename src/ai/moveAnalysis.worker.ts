import wasmUrl from '../../research/ascent/engine-analysis.wasm?url';
import { evaluateIsagi, loadSimulator } from '../../research/ascent/runtime';
import { gradeIsagi, needsBrillianceCheck } from './moveGrades';
import type { MoveAnalysisRequest, MoveAnalysisReply } from './moveAnalysisClient';

let engine: Promise<ReturnType<typeof loadSimulator>> | undefined;

async function analyze({ id, view }: MoveAnalysisRequest): Promise<MoveAnalysisReply> {
  try {
    const simulator = await (engine ??= fetch(wasmUrl).then(async (response) => {
      if (!response.ok) throw Error('Isagi analysis engine unavailable');
      return loadSimulator(new Uint8Array(await response.arrayBuffer()));
    }).catch((error: unknown) => {
      engine = undefined;
      throw error;
    }));
    const seed = 0x6e41531 + 256 * (view.round ?? 1) + 8 * view.history.length + view.table.length;
    const initial = evaluateIsagi(view, seed, 64, simulator);
    const confirmation = (view.phase === 'play' || view.phase === 'bid') && needsBrillianceCheck(initial)
      ? evaluateIsagi(view, (seed ^ 0x63b03a55) >>> 0, 128, simulator)
      : undefined;
    return { id, results: gradeIsagi(view, initial, confirmation) };
  } catch {
    return { id, error: 'Isagi could not analyze this move.' };
  }
}

self.addEventListener('message', (event: MessageEvent<MoveAnalysisRequest>) => {
  void analyze(event.data).then((reply) => self.postMessage(reply));
});
