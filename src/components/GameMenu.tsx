import { roundLimit } from '../game/format';
import { opponentSelection } from '../game/opponents';
import { useRef, useState } from 'react';

import type { GameState } from '../game/types';
import { scorePlayers } from './scorePlayers';
import { AccessibleDialog } from './AccessibleDialog';
import { RulesDialog } from './RulesDialog';
import { ScoreSheet } from './ScoreSheet';

export interface GameMenuProps {
  readonly state: GameState;
  readonly soundEnabled: boolean;
  readonly onToggleSound: () => void;
  readonly onRestart: () => void;
  readonly onHome: () => void;
  readonly showRestart?: boolean;
}

type OpenPanel = 'scores' | 'rules' | 'restart' | 'home' | null;

export function GameMenu({
  state,
  soundEnabled,
  onToggleSound,
  onRestart,
  onHome,
  showRestart = true,
}: GameMenuProps) {
  const [openPanel, setOpenPanel] = useState<OpenPanel>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const scoreSheetButtonRef = useRef<HTMLButtonElement>(null);
  const rulesButtonRef = useRef<HTMLButtonElement>(null);
  const restartButtonRef = useRef<HTMLButtonElement>(null);
  const homeButtonRef = useRef<HTMLButtonElement>(null);
  const matchComplete = state.phase === 'match-result';

  const requestRestart = (): void => {
    if (matchComplete) {
      onRestart();
    } else {
      setOpenPanel('restart');
    }
  };

  const requestHome = (): void => {
    if (matchComplete) {
      onHome();
    } else {
      setOpenPanel('home');
    }
  };

  return (
    <>
      <div className="game-menu" role="group" aria-label="Game menu">
        {state.phase !== 'round-result' && !matchComplete && (
          <span className="table-round">Round <strong>{state.round} / {roundLimit(state.roundFormat)}</strong></span>
        )}
        <button
          className="game-menu__button"
          aria-label="Score Sheet"
          ref={scoreSheetButtonRef}
          type="button"
          onClick={() => setOpenPanel('scores')}
        >
          Score<span className="menu-extra"> Sheet</span>
        </button>
        <button
          className="game-menu__button"
          ref={rulesButtonRef}
          type="button"
          onClick={() => setOpenPanel('rules')}
        >
          Rules
        </button>
        <button
          className="game-menu__button game-menu__sound"
          type="button"
          aria-label="Sound"
          aria-pressed={soundEnabled}
          onClick={onToggleSound}
        >
          Sound{' '}
          <span className="game-menu__sound-state" aria-hidden="true">
            {soundEnabled ? 'On' : 'Off'}
          </span>
        </button>
        {showRestart ? (
          <button className="game-menu__button" ref={restartButtonRef} type="button" onClick={requestRestart}>
            Restart
          </button>
        ) : null}
        <button className="game-menu__button" ref={homeButtonRef} aria-label="Return Home" type="button" onClick={requestHome}>
          <span className="menu-extra">Return </span>Home
        </button>
      </div>

      <ScoreSheet
        open={openPanel === 'scores'}
        difficulty={state.difficulty}
        model={opponentSelection(state)}
        players={scorePlayers(state)}
        roundScores={state.roundScores}
        onClose={() => setOpenPanel(null)}
        returnFocusRef={scoreSheetButtonRef}
      />
      <RulesDialog
        open={openPanel === 'rules'}
        onClose={() => setOpenPanel(null)}
        returnFocusRef={rulesButtonRef}
      />
      <AccessibleDialog
        open={showRestart && openPanel === 'restart'}
        titleId="restart-match-title"
        descriptionId="restart-match-description"
        onClose={() => setOpenPanel(null)}
        initialFocusRef={cancelButtonRef}
        returnFocusRef={restartButtonRef}
        className="confirm-dialog"
      >
        <div className="dialog-heading">
          <span className="dialog-heading__rune" aria-hidden="true">✦</span>
          <h2 id="restart-match-title">Restart match?</h2>
        </div>
        <p id="restart-match-description">
          Your current unfinished match will be lost and replaced with a new match.
        </p>
        <div className="dialog-actions">
          <button
            className="button button--danger"
            type="button"
            onClick={() => {
              setOpenPanel(null);
              onRestart();
            }}
          >
            Restart Match
          </button>
          <button
            className="button button--secondary"
            ref={cancelButtonRef}
            type="button"
            onClick={() => setOpenPanel(null)}
          >
            Cancel
          </button>
        </div>
      </AccessibleDialog>
      <AccessibleDialog
        open={openPanel === 'home'}
        titleId="return-home-title"
        descriptionId="return-home-description"
        onClose={() => setOpenPanel(null)}
        initialFocusRef={cancelButtonRef}
        returnFocusRef={homeButtonRef}
        className="confirm-dialog"
      >
        <div className="dialog-heading">
          <span className="dialog-heading__rune" aria-hidden="true">✦</span>
          <h2 id="return-home-title">Return home?</h2>
        </div>
        <p id="return-home-description">
          Your unfinished match will be abandoned and its saved progress removed.
        </p>
        <div className="dialog-actions">
          <button
            className="button button--danger"
            type="button"
            onClick={() => {
              setOpenPanel(null);
              onHome();
            }}
          >
            Return Home and Abandon Match
          </button>
          <button
            className="button button--secondary"
            ref={cancelButtonRef}
            type="button"
            onClick={() => setOpenPanel(null)}
          >
            Cancel
          </button>
        </div>
      </AccessibleDialog>
    </>
  );
}
