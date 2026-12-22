import type { MoveGradeResult } from '../ai/moveGrades';

export function MoveGradeBadge({ result, id }: { readonly result: MoveGradeResult; readonly id?: string }) {
  return (
    <span
      id={id}
      className="move-grade"
      data-move-grade={result.grade.toLowerCase()}
      title={result.detail}
    >
      {result.grade}
    </span>
  );
}
