import type { PlayerMetadata } from '../game/types';

export type SeatPosition = 'bottom' | 'left' | 'top' | 'right';

export interface PlayerSeatProps {
  readonly player: PlayerMetadata;
  readonly position: SeatPosition;
  readonly score: number;
  readonly bid: number | undefined;
  readonly tricksWon: number;
  readonly dealer: boolean;
  readonly active: boolean;
  readonly leader: boolean;
  readonly winner: boolean;
  readonly hiddenCardCount?: number;
  readonly showBid?: boolean;
}

export function PlayerSeat({
  player,
  position,
  score,
  bid,
  tricksWon,
  dealer,
  active,
  leader,
  winner,
  hiddenCardCount,
  showBid = true,
}: PlayerSeatProps) {
  const stateClasses = [
    active ? 'player-seat--active' : '',
    dealer ? 'player-seat--dealer' : '',
    leader ? 'player-seat--leader' : '',
    winner ? 'player-seat--winner' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section
      className={`player-seat player-seat--${position}${stateClasses ? ` ${stateClasses}` : ''}`}
      data-seat={position}
      aria-label={`${player.name} seat`}
    >
      <h2 className="player-seat__name">{player.name}</h2>
      {position === 'bottom' && <p className="seat-summary">Score: {score}</p>}
      {dealer || active || leader || winner ? (
        <p className="seat-markers">
          {dealer ? <span className="seat-marker seat-marker--dealer">Dealer</span> : null}
          {active ? <span className="seat-marker seat-marker--active">Active</span> : null}
          {leader ? <span className="seat-marker seat-marker--leader">Leader</span> : null}
          {winner ? <span className="seat-marker seat-marker--winner">Winner</span> : null}
        </p>
      ) : null}
      {hiddenCardCount !== undefined && (
        <span className="sr-only">
          {player.name} has {hiddenCardCount} hidden {hiddenCardCount === 1 ? 'card' : 'cards'}
        </span>
      )}
      <div className="seat-table-stats" aria-label={`${player.name} round stats`}>
        {position !== 'bottom' && (
          <span className="seat-table-stats__score"><small>Score</small><strong>{score}</strong></span>
        )}
        {showBid && bid !== undefined && (
          <span><small>Bid</small><strong>{bid}</strong></span>
        )}
        <span><small>Tricks</small><strong>{tricksWon}</strong></span>
      </div>
    </section>
  );
}
