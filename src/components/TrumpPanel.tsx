import type { GameAction } from '../game/types';
import { suitName, suitSymbol } from './PlayingCard';

type TrumpAction = Extract<GameAction, { readonly type: 'CHOOSE_TRUMP' }>;

export interface TrumpPanelProps {
  readonly suggestedSuit?: TrumpAction['suit'];
  readonly actions: readonly TrumpAction[];
  readonly onAction: (action: TrumpAction) => void;
}

export function TrumpPanel({ actions, suggestedSuit, onAction }: TrumpPanelProps) {
  return (
    <fieldset className="decision-panel trump-panel">
      <legend>Choose trump</legend>
      <div className="decision-panel__options">
        {actions.map((action) => (
          <button
            className="decision-button decision-button--suit"
            key={action.suit}
            data-suggested={suggestedSuit === action.suit || undefined}
            type="button"
            onClick={() => onAction(action)}
          >
            {suitSymbol(action.suit)} {suitName(action.suit)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
