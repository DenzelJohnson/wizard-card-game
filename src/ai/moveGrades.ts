import { advisorName } from './advisor';
import type { MoveEvaluation, MoveOption } from '../../research/ascent/runtime';
import type { View } from './engine/rules';

const GRADE_ORDER = ['Brilliant', 'Textbook', 'Inaccuracy', 'Mistake', 'Blunder', 'Alternative'] as const;

export type MoveGrade = (typeof GRADE_ORDER)[number];

export interface MoveGradeResult {
  readonly action: number;
  readonly grade: MoveGrade;
  readonly detail: string;
}

export function needsBrillianceCheck(evaluation: MoveEvaluation): boolean {
  const top = evaluation.options.find((option) => option.action === evaluation.best);
  const alternative = runnerUp(evaluation);
  if (!top?.simulation || !alternative?.simulation) return false;
  const gap = top.score - alternative.score;
  return gap > 0 && gap <= 3 && top.simulation.payoff > alternative.simulation.payoff;
}

export function gradeMoves(
  view: Pick<View, 'round' | 'phase'>,
  evaluation: MoveEvaluation,
  confirmation?: MoveEvaluation,
): MoveGradeResult[] {
  const round = view.round ?? 1;
  const top = evaluation.options.find((option) => option.action === evaluation.best);
  if (!top) throw Error('Missing preferred move');
  // Order options by model preference so the stable grade sort keeps
  // the stronger move first when two options have the same label.
  const options = [...evaluation.options].sort((left, right) =>
    Number(right === top) - Number(left === top) || right.score - left.score,
  );
  const grades = options.map((option) => {
    if (evaluation.method === 'forced') {
      return result(option, 'Textbook', 'Only legal move.');
    }
    if (option === top) {
      const exactGap = top.score - (runnerUp(evaluation)?.score ?? top.score);
      if (evaluation.method === 'exact' && exactGap > 0.05 && exactGap <= 2) {
        return result(option, 'Brilliant', 'The exact calculation confirmed a narrow edge.');
      }
      if (isBrilliant(evaluation, confirmation)) {
        return result(option, 'Brilliant', `${advisorName} confirmed the edge over a close alternative.`);
      }
      return result(option, 'Textbook', `${advisorName}’s top choice.`);
    }

    const best = top.simulation;
    const other = option.simulation;
    if (best && other) {
      const marginGap = best.margin - other.margin;
      const winGap = (best.win - other.win) * 100;
      const late = round >= 11 && (best.win > 0.015 && other.win < 0.985);
      const rolloutGap = best.payoff - other.payoff;
      // A learned preference alone is insufficient evidence of a costly error.
      const noisy = other.pairedError !== undefined && rolloutGap <= other.pairedError * 1.28;
      const loss = late ? winGap : marginGap;
      const grade = severity(loss, late ? [1, 4, 10] : [2, 7, 17], noisy);
      return result(option, grade, grade === 'Textbook'
        ? `Close to ${advisorName}’s top choice.`
        : comparison(view.phase, late, winGap, marginGap, best.exactBid, other.exactBid));
    }

    const gap = top.score - option.score;
    if (evaluation.method === 'exact') {
      return result(option, severity(gap, [2, 7, 17]), estimateLoss(gap));
    }
    // On decisions with policy scores only, larger labels need simulated evidence.
    return gap <= 1
      ? result(option, 'Textbook', `Close to ${advisorName}’s top choice.`)
      : result(option, 'Inaccuracy', `${advisorName}’s learned policy preferred a different move.`);
  });
  return grades.sort((left, right) => GRADE_ORDER.indexOf(left.grade) - GRADE_ORDER.indexOf(right.grade));
}

function runnerUp(evaluation: MoveEvaluation): MoveOption | undefined {
  return evaluation.options.filter(({ action }) => action !== evaluation.best)
    .reduce<MoveOption | undefined>((best, option) => !best || option.score > best.score ? option : best, undefined);
}

function isBrilliant(first: MoveEvaluation, confirmation?: MoveEvaluation): boolean {
  if (!confirmation || confirmation.best !== first.best || !needsBrillianceCheck(first) ||
      !needsBrillianceCheck(confirmation)) return false;
  const winner = confirmation.options.find(({ action }) => action === confirmation.best)!;
  const next = runnerUp(confirmation)!;
  const error = next.simulation?.pairedError;
  return error !== undefined && winner.score - next.score > Math.max(0.05, 1.64 * error);
}

function severity(loss: number, [close, mistake, blunder]: [number, number, number], noisy = false): MoveGrade {
  if (loss <= close) return 'Textbook';
  if (noisy) return 'Inaccuracy';
  if (loss >= blunder) return 'Blunder';
  return loss >= mistake ? 'Mistake' : 'Inaccuracy';
}

function comparison(
  phase: View['phase'],
  late: boolean,
  winGap: number,
  marginGap: number,
  bestExact: number,
  otherExact: number,
): string {
  if (late && winGap >= 1) return `About ${Math.round(winGap)} percentage points less projected win chance.`;
  if (phase !== 'trump' && bestExact - otherExact >= 0.045) {
    return `The exact-bid estimate fell from ${Math.round(bestExact * 100)}% to ${Math.round(otherExact * 100)}%.`;
  }
  if (marginGap >= 1) return `About ${Math.round(marginGap)} fewer projected points relative to your opponents.`;
  return `${advisorName} found a stronger option in this position.`;
}

function estimateLoss(gap: number): string {
  return gap <= 2 ? `Close to ${advisorName}’s top bid.` : `About ${Math.round(gap)} fewer expected round points.`;
}

function result(option: MoveOption, grade: MoveGrade, detail: string): MoveGradeResult {
  return { action: option.action, grade, detail };
}
