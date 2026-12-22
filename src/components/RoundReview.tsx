import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { advisorName } from '../ai/advisor';
import { encodeModelCard } from '../ai/modelAction';
import type { MoveGradeResult } from '../ai/moveGrades';
import { handSize } from '../game/format';
import { replayDecision, reviewRounds, type ReviewDecision, type ReviewRound } from '../game/roundReview';
import { legalCards } from '../game/rules';
import { SUITS, type GameState, type PlayerMetadata } from '../game/types';
import { AccessibleDialog } from './AccessibleDialog';
import { sortHandForDisplay } from './handDisplay';
import { MoveGradeBadge } from './MoveGradeBadge';
import { cardName, PlayingCard, suitName } from './PlayingCard';

interface RoundReviewProps {
  readonly snapshot: GameState;
  readonly players: readonly PlayerMetadata[];
  readonly evaluate: (position: GameState) => Promise<readonly MoveGradeResult[]>;
  readonly onClose: () => void;
}

export function RoundReview({ snapshot, players, evaluate, onClose }: RoundReviewProps) {
  const titleId = useId();
  const decisionTitleId = useId();
  const decisionSelectRef = useRef<HTMLSelectElement>(null);
  const tricksTitleId = useId();
  const rounds = useMemo(() => reviewRounds(snapshot), [snapshot]);
  const [roundNumber, setRoundNumber] = useState(rounds.at(-1)?.number);
  const [decisionIndex, setDecisionIndex] = useState(0);
  const round = rounds.find(({ number }) => number === roundNumber);
  const reviewPositions = useMemo(() => new Map(rounds.map((entry) => [
    entry.number,
    entry.decisions.map((decision) => replayDecision(snapshot, entry, decision)),
  ])), [rounds, snapshot]);
  const positions = round && reviewPositions.get(round.number);
  const decision = round?.decisions[decisionIndex];
  const selectedTrick = decision?.kind === 'play' ? decision.trickIndex : undefined;
  const position = positions?.[decisionIndex];
  const [analysis, setAnalysis] = useState<ReadonlyMap<GameState, readonly MoveGradeResult[] | null>>(
    () => new Map(),
  );
  const activeGrades = position && analysis.get(position);

  useEffect(() => {
    if (!round || !positions) return;
    const queue = new Set([position]);
    round.decisions.forEach((move, index) => {
      if (move.kind === 'play') queue.add(positions[index]);
    });

    let current = true;
    async function reviewMoves() {
      for (const candidate of queue) {
        if (!current) return;
        if (!candidate) continue;
        const grades = await evaluate(candidate).catch(() => null);
        if (current) {
          setAnalysis((previous) => previous.get(candidate) === grades
            ? previous
            : new Map(previous).set(candidate, grades));
        }
      }
    }
    void reviewMoves();
    return () => { current = false; };
  }, [round, positions, position, evaluate]);

  return (
    <AccessibleDialog open titleId={titleId} className="round-review" onClose={onClose}>
      <div className="dialog-heading dialog-heading--sticky round-review__heading">
        <h2 id={titleId}>Round review</h2>
        <button type="button" className="button dialog-close" aria-label="Close round review" onClick={onClose}>×</button>
      </div>
      {round ? (
        <>
          <div className="round-review__controls">
            <label>
              Round
              <select
                value={round.number}
                onChange={(event) => {
                  setRoundNumber(Number(event.target.value));
                  setDecisionIndex(0);
                }}
              >
                {rounds.map(({ number }) => <option key={number} value={number}>Round {number}</option>)}
              </select>
            </label>
            {round.trump !== null
              ? <p>Trump <strong>{suitName(round.trump)}</strong></p>
              : round.upCard?.kind !== 'wizard' && <p>No trump</p>}
          </div>

          <div className="round-review__overview">
            <section aria-label="Your starting hand">
              <h3>Your starting hand</h3>
              {round.startingHand.length === handSize(snapshot, round.number) ? (
                <ul className="round-review__cards">
                  {sortHandForDisplay(round.startingHand).map((card) => (
                    <li key={card.id}><PlayingCard card={card} playable={false} trumpSuit={round.trump} /></li>
                  ))}
                </ul>
              ) : <p>This round’s starting hand was unavailable in the saved match.</p>}
            </section>
            <RoundStandings round={round} snapshot={snapshot} players={players} selectedTrick={selectedTrick} />
          </div>

          <div className="round-review__columns">
            <section aria-labelledby={decisionTitleId} className="round-review__decisions">
              <h3 id={decisionTitleId}>Your decisions</h3>
              {decision && (
                <label>
                  Move to review
                  <select
                    ref={decisionSelectRef}
                    value={decisionIndex}
                    onChange={(event) => setDecisionIndex(Number(event.target.value))}
                  >
                    {round.decisions.map((option, index) => (
                      <option key={index} value={index}>{decisionName(option)}</option>
                    ))}
                  </select>
                </label>
              )}
              {!decision && <p>No recorded decisions for this round yet.</p>}
              {decision && (!position || activeGrades === null) && (
                <p role="status">{advisorName}’s grades are unavailable for this decision.</p>
              )}
              {position && activeGrades === undefined && <p role="status">{advisorName} is reviewing this decision…</p>}
              {position && decision && <ReviewOptions position={position} decision={decision} grades={activeGrades ?? undefined} />}
            </section>

            <section aria-labelledby={tricksTitleId} className="round-review__tricks">
              <h3 id={tricksTitleId}>Trick history</h3>
              {round.tricks.length === 0 ? <p>No recorded plays for this round yet.</p> : (
                <ol className="round-review__log">
                  {round.tricks.map(({ plays, winnerId }, index) => {
                    const winner = players.find(({ id }) => id === winnerId)?.name;
                    const selected = decision?.kind === 'play' && decision.trickIndex === index;
                    const moveIndex = round.decisions.findIndex((move) => move.kind === 'play' && move.trickIndex === index);
                    const move = round.decisions[moveIndex];
                    const movePosition = positions?.[moveIndex];
                    const moveGrades = movePosition && analysis.get(movePosition);
                    const playedGrade = move?.kind === 'play' && moveGrades?.find(
                      ({ action }) => action === encodeModelCard(move.card),
                    );
                    return (
                      <li key={index} className="round-review__trick" data-selected={selected || undefined}>
                        <div className="round-review__trick-heading">
                          {moveIndex >= 0
                            ? (
                              <button type="button" aria-pressed={selected} onClick={() => {
                                setDecisionIndex(moveIndex);
                                decisionSelectRef.current?.focus();
                              }}>
                                Trick {index + 1}
                              </button>
                            )
                            : <strong>Trick {index + 1}</strong>}
                          <span>{winner ? (winnerId === 'human' ? 'You won' : `${winner} won`) : 'In progress'}</span>
                        </div>
                        <ol className="round-review__plays" aria-label={`Trick ${index + 1} plays in order`}>
                          {plays.map(({ card, playerId }) => (
                            <li key={playerId}>
                              <span className="round-review__player">{players.find(({ id }) => id === playerId)?.name ?? playerId}</span>
                              <PlayingCard card={card} playable={false} trumpSuit={round.trump} />
                              {playerId === 'human' && (
                                <span className="round-review__play-grade">
                                  {playedGrade
                                    ? <MoveGradeBadge result={playedGrade} />
                                    : <small>{movePosition && moveGrades === undefined ? 'Grading…' : 'Unavailable'}</small>}
                                </span>
                              )}
                            </li>
                          ))}
                        </ol>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </div>
        </>
      ) : <p>Round review opens after the first deal.</p>}
    </AccessibleDialog>
  );
}

function RoundStandings({ round, snapshot, players, selectedTrick }: {
  readonly round: ReviewRound;
  readonly snapshot: GameState;
  readonly players: readonly PlayerMetadata[];
  readonly selectedTrick: number | undefined;
}) {
  const result = snapshot.roundScores.find(({ round: number }) => number === round.number);
  const earlierTricks = selectedTrick === undefined ? [] : round.tricks.slice(0, selectedTrick);
  return (
    <table className="round-review__standings">
      <caption>Round standings</caption>
      <thead>
        <tr>
          <th scope="col">Player</th>
          <th scope="col">Bid</th>
          <th scope="col">Tricks won</th>
          {selectedTrick !== undefined && <th scope="col">Before Trick {selectedTrick + 1}</th>}
        </tr>
      </thead>
      <tbody>
        {players.map(({ id, name }) => {
          const bid = round.bids.find(({ playerId }) => playerId === id)?.bid;
          const tricks = result?.players.find(({ playerId }) => playerId === id)?.tricks ?? snapshot.tricksWon[id];
          return (
            <tr key={id}>
              <th scope="row">{name}</th>
              <td>{bid ?? <><span aria-hidden="true">—</span><span className="sr-only">Unrevealed</span></>}</td>
              <td>{tricks}</td>
              {selectedTrick !== undefined && (
                <td>{earlierTricks.filter(({ winnerId }) => winnerId === id).length}</td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function decisionName(decision: ReviewDecision) {
  if (decision.kind === 'trump') return `Trump · ${suitName(decision.suit)}`;
  if (decision.kind === 'bid') return `Bid · ${decision.bid}`;
  return `Trick ${decision.trickIndex + 1} · ${cardName(decision.card)}`;
}

function ReviewOptions({ position, decision, grades }: {
  readonly position: GameState;
  readonly decision: ReviewDecision;
  readonly grades?: readonly MoveGradeResult[];
}) {
  const rankings = new Map(grades?.map((grade, rank) => [grade.action, { grade, rank }]));

  if (decision.kind === 'play') {
    const hand = position.hands.human;
    const legal = new Set(legalCards(hand, position.currentTrick).map(({ id }) => id));
    const options = sortHandForDisplay(hand).map((card) => {
      const canPlay = legal.has(card.id);
      const ranked = canPlay ? rankings.get(encodeModelCard(card)) : undefined;
      return { card, canPlay, grade: ranked?.grade, rank: ranked?.rank ?? rankings.size + Number(!canPlay) };
    }).sort((left, right) => left.rank - right.rank);
    return (
      <>
        <h4>Your hand before Trick {decision.trickIndex + 1}</h4>
        <ul className="round-review__cards round-review__cards--graded">
          {options.map(({ card, canPlay, grade }) => {
            const chosen = card.id === decision.card.id;
            return (
              <li key={card.id} data-chosen={chosen || undefined}>
                <PlayingCard card={card} playable={false} trumpSuit={position.trump} />
                {grade && <MoveGradeBadge result={grade} />}
                {!canPlay && <small>Must follow suit</small>}
                {chosen && <small className="round-review__chosen">Played</small>}
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  const bidding = decision.kind === 'bid';
  const labels = bidding
    ? Array.from({ length: position.hands.human.length + 1 }, (_, bid) => `Bid ${bid}`)
    : SUITS.map(suitName);
  const options = labels.map((label, code) => {
    const ranked = rankings.get(code);
    return { label, code, grade: ranked?.grade, rank: ranked?.rank ?? rankings.size };
  }).sort((left, right) => left.rank - right.rank);
  const chosenCode = decision.kind === 'bid' ? decision.bid : SUITS.indexOf(decision.suit);
  return (
    <ul className="round-review__options" aria-label={bidding ? 'Bid options' : 'Trump options'}>
      {options.map(({ label, code, grade }) => (
        <li key={label} data-chosen={code === chosenCode || undefined}>
          <strong>{label}</strong>
          {grade && <MoveGradeBadge result={grade} />}
          {code === chosenCode && <small className="round-review__chosen">Chosen</small>}
        </li>
      ))}
    </ul>
  );
}
