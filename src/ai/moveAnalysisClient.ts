import type { View } from './engine/rules';
import type { MoveGradeResult } from './moveGrades';

export interface MoveAnalysisRequest {
  readonly id: number;
  readonly view: View;
}
export type MoveAnalysisReply = { readonly id: number } & (
  { readonly results: readonly MoveGradeResult[] } | { readonly error: string }
);

export function createMoveAnalysisClient() {
  const worker = new Worker(new URL('./moveAnalysis.worker.ts', import.meta.url), { type: 'module' });
  const pending = new Map<number, {
    resolve: (results: readonly MoveGradeResult[]) => void;
    reject: (error: Error) => void;
  }>();
  let sequence = 0;
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    worker.terminate();
    for (const request of pending.values()) request.reject(Error('Isagi analysis ended.'));
    pending.clear();
  }

  worker.addEventListener('error', close);
  worker.addEventListener('messageerror', close);
  worker.addEventListener('message', ({ data }: MessageEvent<MoveAnalysisReply>) => {
    const request = pending.get(data.id);
    if (!request) return;
    pending.delete(data.id);
    if ('error' in data) request.reject(Error(data.error));
    else request.resolve(data.results);
  });

  return {
    get closed() { return closed; },
    evaluate(view: View) {
      return new Promise<readonly MoveGradeResult[]>((resolve, reject) => {
        if (closed) {
          reject(Error('Isagi analysis ended.'));
          return;
        }
        const id = ++sequence;
        pending.set(id, { resolve, reject });
        try {
          worker.postMessage({ id, view } satisfies MoveAnalysisRequest);
        } catch (error) {
          pending.delete(id);
          reject(error);
        }
      });
    },
    close,
  };
}
