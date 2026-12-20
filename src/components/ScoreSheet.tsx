import { catalog } from '../ai/catalog';
import { opponentPositions, opponents, type OpponentSelection } from '../game/opponents';
import { useRef, type RefObject } from 'react';

import type { Difficulty, PlayerMetadata, RoundScoreRecord, Suit } from '../game/types';
import { suitName, suitSymbol } from './PlayingCard';
import { AccessibleDialog } from './AccessibleDialog';

export interface ScoreSheetProps {
  readonly difficulty?: Difficulty;
  readonly model?: OpponentSelection;
  readonly open: boolean;
  readonly players: readonly PlayerMetadata[];
  readonly roundScores: readonly RoundScoreRecord[];
  readonly onClose: () => void;
  readonly returnFocusRef?: RefObject<HTMLElement | null>;
}

const TITLE_ID = 'score-sheet-title';

export function ScoreSheet({
  open,
  players,
  roundScores,
  difficulty,
  model,
  onClose,
  returnFocusRef,
}: ScoreSheetProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <AccessibleDialog
      open={open}
      titleId={TITLE_ID}
      onClose={onClose}
      initialFocusRef={closeButtonRef}
      returnFocusRef={returnFocusRef}
      className="score-sheet-dialog"
    >
      <div className="dialog-heading dialog-heading--sticky">
        <span className="dialog-heading__rune" aria-hidden="true">✦</span>
        <h2 id={TITLE_ID}>Score sheet</h2>
        <button
          className="dialog-close"
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          aria-label="Close score sheet"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>

      {typeof model === 'object' ? (
        <section className="score-opponents">
          <h3>{difficulty === 'medium' ? 'Medium' : 'Hard'} opponents</h3>
          <dl>
            {opponents.map(({ id, name }) => (
              <div key={id}>
                <dt>{difficulty === 'medium' ? opponentPositions[id] : name}</dt>
                <dd>{players.find((player) => player.id === id)?.name}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : model ? <p>{difficulty === 'medium' ? 'Medium' : 'Hard'} · {catalog[model].name}</p> : null}
      {roundScores.length === 0 ? (
        <p>No rounds scored yet.</p>
      ) : (
        <div className="table-scroll" tabIndex={0} aria-label="Scrollable score sheet">
          <table className="score-table">
            <caption>Complete score sheet</caption>
            <thead>
              <tr>
                <th scope="col">Round</th>
                <th scope="col">Trump</th>
                <th scope="col">Player</th>
                <th scope="col">Bid</th>
                <th scope="col">Tricks</th>
                <th scope="col">Delta</th>
                <th scope="col">Total</th>
              </tr>
            </thead>
            {roundScores.map((roundScore) => (
              <tbody key={roundScore.round}>
                {players.map((player, playerIndex) => {
                  const score = roundScore.players.find(({ playerId }) => playerId === player.id);
                  if (score === undefined) {
                    return null;
                  }

                  return (
                    <tr key={`${roundScore.round}-${player.id}`}>
                      {playerIndex === 0 ? (
                        <th scope="rowgroup" rowSpan={players.length}>
                          {roundScore.round}
                        </th>
                      ) : null}
                      {playerIndex === 0 ? (
                        <td rowSpan={players.length}>{trumpLabel(roundScore.trump)}</td>
                      ) : null}
                      <th scope="row">{player.name}</th>
                      <td>{score.bid}</td>
                      <td>{score.tricks}</td>
                      <td className={score.delta >= 0 ? 'score--positive' : 'score--negative'}>
                        {formatSigned(score.delta)}
                      </td>
                      <td className={score.cumulative >= 0 ? 'score--positive' : 'score--negative'}>
                        {formatNumber(score.cumulative)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </AccessibleDialog>
  );
}

export function formatSigned(value: number): string {
  return value >= 0 ? `+${value}` : `−${Math.abs(value)}`;
}

export function formatNumber(value: number): string {
  return value < 0 ? `−${Math.abs(value)}` : String(value);
}

function trumpLabel(trump: Suit | null): string {
  return trump === null ? 'No trump' : `${suitSymbol(trump)} ${suitName(trump)}`;
}
