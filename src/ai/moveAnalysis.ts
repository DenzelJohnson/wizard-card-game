import isagi from '../../research/ascent/engine-analysis.wasm?url&inline';
import katakuri from '../../research/summit/inference-analysis.wasm?url&inline';
import { evaluateSearch, loadAnalysisSimulator } from '../../research/ascent/runtime';
import { adviceRandom, advisorName } from './advisor';
import { topHardModel } from './catalog';
import { choices } from './engine/features';
import type { View } from './engine/rules';
import { gradeMoves, needsBrillianceCheck, type MoveGradeResult } from './moveGrades';

// This maps engine capabilities, never rank. A new leader can always advise
// via decide(), even before it has an instrumented search build.
const search = topHardModel === 'cell-8' ? { binary: katakuri, version: 8 } as const
  : topHardModel === 'cell-3' ? { binary: isagi, version: 3 } as const
  : undefined;
let simulator: ReturnType<typeof loadAnalysisSimulator> | undefined;

export async function analyzeMoves(view: View): Promise<MoveGradeResult[]> {
  const random = adviceRandom(view.round ?? 1, view.history.length, view.table.length);
  if (!search) {
    const { decide } = await import('./engine');
    const best = decide(topHardModel, view, random);
    const moves = choices(view);
    if (!moves.includes(best)) throw Error('Invalid advisor choice');
    // Without scores, disagreement alone is no evidence of a mistake.
    return [
      { action: best, grade: 'Textbook', detail: moves.length === 1 ? 'Only legal move.' : `${advisorName}’s top choice.` },
      ...moves.filter((move) => move !== best).map((action) => ({
        action, grade: 'Alternative' as const, detail: `${advisorName} doesn’t report a score for this alternative.`,
      })),
    ];
  }
  const engine = simulator ??= loadAnalysisSimulator(search.binary, search.version);
  const seed = Math.floor(random() * 2 ** 32);
  const initial = evaluateSearch(view, seed, 64, engine, search.version);
  const confirmation = view.phase !== 'trump' && needsBrillianceCheck(initial)
    ? evaluateSearch(view, (seed ^ 0x63b03a55) >>> 0, 128, engine, search.version)
    : undefined;
  return gradeMoves(view, initial, confirmation);
}
