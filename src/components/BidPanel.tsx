import { useId } from 'react';
import type { MoveGradeResult } from '../ai/moveGrades';
import type { GameAction } from '../game/types';
import { MoveGradeBadge } from './MoveGradeBadge';

type BidAction = Extract<GameAction, { readonly type: 'PLACE_BID' }>;

export interface BidPanelProps {
  readonly suggestedBid?: BidAction['bid'];
  readonly actions: readonly BidAction[];
  readonly onAction: (action: BidAction) => void;
  readonly locked?: boolean;
  readonly gradeFor?: (action: BidAction) => MoveGradeResult | undefined;
}

export function BidPanel({ actions, suggestedBid, locked = false, onAction, gradeFor }: BidPanelProps) {
  const gradeId = useId();
  return (
    <fieldset className="decision-panel bid-panel">
      <legend>{locked ? 'Bid locked' : 'Choose your bid'}</legend>
      {locked ? (
        <p className="bid-panel__locked" role="status">Bid locked — waiting for other players.</p>
      ) : (
        <div className="decision-panel__options">
          {actions.map((action) => {
            const grade = gradeFor?.(action);
            const id = `${gradeId}-${action.bid}`;
            return (
              <button
                className="decision-button"
                key={`${action.playerId}-${action.bid}`}
                aria-label={`Bid ${action.bid}`}
                aria-describedby={grade ? id : undefined}
                data-suggested={suggestedBid === action.bid || undefined}
                type="button"
                onClick={() => onAction(action)}
              >
                <span><span className="bid-prefix">Bid </span>{action.bid}</span>
                {grade && <MoveGradeBadge result={grade} id={id} />}
              </button>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}
