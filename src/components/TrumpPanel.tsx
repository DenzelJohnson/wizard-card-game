import { useId } from 'react';
import type { MoveGradeResult } from '../ai/moveGrades';
import type { GameAction } from '../game/types';
import { MoveGradeBadge } from './MoveGradeBadge';
import { suitName, suitSymbol } from './PlayingCard';

type TrumpAction = Extract<GameAction, { readonly type: 'CHOOSE_TRUMP' }>;

export interface TrumpPanelProps {
  readonly suggestedSuit?: TrumpAction['suit'];
  readonly actions: readonly TrumpAction[];
  readonly onAction: (action: TrumpAction) => void;
  readonly gradeFor?: (action: TrumpAction) => MoveGradeResult | undefined;
}

export function TrumpPanel({ actions, suggestedSuit, onAction, gradeFor }: TrumpPanelProps) {
  const gradeId = useId();
  return (
    <fieldset className="decision-panel trump-panel">
      <legend>Choose trump</legend>
      <div className="decision-panel__options">
        {actions.map((action) => {
          const grade = gradeFor?.(action);
          const id = `${gradeId}-${action.suit}`;
          return (
            <button
              className="decision-button decision-button--suit"
              key={action.suit}
              aria-label={`${suitSymbol(action.suit)} ${suitName(action.suit)}`}
              aria-describedby={grade ? id : undefined}
              data-suggested={suggestedSuit === action.suit || undefined}
              type="button"
              onClick={() => onAction(action)}
            >
              <span>{suitSymbol(action.suit)} {suitName(action.suit)}</span>
              {grade && <MoveGradeBadge result={grade} id={id} />}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
