import { opponentSelection } from '../game/opponents';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { matchWinners } from '../game/state';
import type { GameState } from '../game/types';
import { scorePlayers } from './scorePlayers';
import { formatNumber } from './ScoreSheet';
import { ScoreSheet } from './ScoreSheet';

export interface MatchResultProps {
  readonly state: GameState;
  readonly onNewMatch: () => void;
  readonly onHome: () => void;
  readonly showNewMatch?: boolean;
  readonly reviewAction?: ReactNode;
}

export function MatchResult({ state, onNewMatch, onHome, showNewMatch = true, reviewAction }: MatchResultProps) {
  const [scoreSheetOpen, setScoreSheetOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const scoreSheetButtonRef = useRef<HTMLButtonElement>(null);
  const players = scorePlayers(state);
  const winnerIds = matchWinners(state);
  const winners = winnerIds.map(
    (winnerId) => players.find(({ id }) => id === winnerId)?.name ?? winnerId,
  );
  const winningScore = winnerIds[0] === undefined ? 0 : state.scores[winnerIds[0]];
  const standings = players
    .map((player, seatIndex) => ({ player, seatIndex, score: state.scores[player.id] }))
    .sort((left, right) => right.score - left.score || left.seatIndex - right.seatIndex)
    .map((standing, index, ordered) => ({
      ...standing,
      rank: index > 0 && standing.score === ordered[index - 1]?.score ? undefined : index + 1,
    }))
    .reduce<Array<{ player: (typeof state.players)[number]; score: number; rank: number }>>(
      (ranked, standing) => [
        ...ranked,
        {
          player: standing.player,
          score: standing.score,
          rank: standing.rank ?? ranked.at(-1)?.rank ?? 1,
        },
      ],
      [],
    );

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section className="match-result" aria-labelledby="match-result-title">
      <span className="match-result__ornament" aria-hidden="true">✦ ◆ ✦</span>
      <h1 ref={headingRef} id="match-result-title" tabIndex={-1}>
        Match complete
      </h1>
      <p className="match-result__announcement" role="status" aria-live="polite">
        {winners.length === 1
          ? `${winners[0]} win${winners[0] === 'You' ? '' : 's'} with ${formatNumber(winningScore)} points!`
          : `${joinNames(winners)} share the win with ${formatNumber(winningScore)} points!`}
      </p>
      <ol className="match-result__standings" aria-label="Final standings">
        {standings.map(({ player, score, rank }) => (
          <li
            className={winnerIds.includes(player.id) ? 'match-result__winner' : undefined}
            key={player.id}
            value={rank}
          >
            {player.name} — {formatNumber(score)}
          </li>
        ))}
      </ol>
      <div className="result-actions">
        <button
          className="button button--secondary"
          ref={scoreSheetButtonRef}
          type="button"
          onClick={() => setScoreSheetOpen(true)}
        >
          Score Sheet
        </button>
        {reviewAction}
        {showNewMatch ? (
          <button className="button button--primary" type="button" onClick={onNewMatch}>
            New Match
          </button>
        ) : null}
        <button className="button button--secondary" type="button" onClick={onHome}>
          Return Home
        </button>
      </div>
      <ScoreSheet
        open={scoreSheetOpen}
        difficulty={state.difficulty}
        model={opponentSelection(state)}
        players={players}
        roundScores={state.roundScores}
        onClose={() => setScoreSheetOpen(false)}
        returnFocusRef={scoreSheetButtonRef}
      />
    </section>
  );
}

function joinNames(names: readonly string[]): string {
  if (names.length < 2) {
    return names[0] ?? 'No one';
  }
  if (names.length === 2) {
    return `${names[0]} and ${names[1]}`;
  }
  return `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`;
}
