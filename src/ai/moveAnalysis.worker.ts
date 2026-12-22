import { advisorName } from './advisor';
import { analyzeMoves } from './moveAnalysis';
import type { MoveAnalysisRequest, MoveAnalysisReply } from './moveAnalysisClient';

async function analyze({ id, view }: MoveAnalysisRequest): Promise<MoveAnalysisReply> {
  try {
    return { id, results: await analyzeMoves(view) };
  } catch {
    return { id, error: `${advisorName} could not analyze this move.` };
  }
}

self.addEventListener('message', (event: MessageEvent<MoveAnalysisRequest>) => {
  void analyze(event.data).then((reply) => self.postMessage(reply));
});
