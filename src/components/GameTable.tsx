import { catalog } from '../ai/catalog';
import { canShowHint, hardHint, HINT_MODEL } from '../ai/hard';
import { handSize } from '../game/format';
import { useEffect, useRef, useState } from 'react';

import {
  useSounds,
  type SoundController,
  type SoundControllerOptions,
} from '../audio/sounds';
import type { Card, GameAction, GameState, PlayerId, PlayerMetadata } from '../game/types';
import { seatPositionsFor } from '../multiplayer/model';
import { BidPanel } from './BidPanel';
import { GameMenu } from './GameMenu';
import { sortHandForDisplay } from './handDisplay';
import { MatchResult } from './MatchResult';
import { MoveGradeBadge } from './MoveGradeBadge';
import { PlayerSeat, type SeatPosition } from './PlayerSeat';
import { PlayingCard, cardName, suitName } from './PlayingCard';
import { scorePlayers } from './scorePlayers';
import { RoundReview } from './RoundReview';
import { RoundSummary } from './RoundSummary';
import { StorageWarning } from './StorageWarning';
import { TrickArea } from './TrickArea';
import { TrumpPanel } from './TrumpPanel';
import { useMoveAnalysis } from './useMoveAnalysis';

export interface GameTableProps {
  readonly state: GameState;
  readonly legalActions: readonly GameAction[];
  readonly onAction: (action: GameAction) => void;
  readonly storageWarning?: boolean;
  readonly allowHints?: boolean;
  readonly onContinueRound?: () => void;
  readonly onRestart?: () => void;
  readonly onHome?: () => void;
  readonly sounds?: SoundController;
  readonly soundOptions?: SoundControllerOptions;
  readonly localPlayerId?: PlayerId;
  readonly canRestartMatch?: boolean;
  readonly onlineBidLocked?: boolean;
  readonly simultaneousOnlineBidding?: boolean;
}

const hintModelName = catalog[HINT_MODEL].name.replace(' · ', ' ');

export function GameTable({
  state,
  legalActions,
  onAction,
  storageWarning = false,
  allowHints = false,
  onContinueRound = doNothing,
  onRestart = doNothing,
  onHome = doNothing,
  sounds,
  soundOptions,
  localPlayerId = 'human',
  canRestartMatch = true,
  onlineBidLocked = false,
  simultaneousOnlineBidding = false,
}: GameTableProps) {
  const [hint, setHint] = useState<{
    state: GameState;
    action: ReturnType<typeof hardHint>;
  } | null>(null);
  const [reviewSnapshot, setReviewSnapshot] = useState<GameState | null>(null);
  const soloHard = allowHints && localPlayerId === 'human' && !simultaneousOnlineBidding &&
    state.difficulty === 'hard' && state.players.filter((player) => !player.isHuman).length === 3 &&
    state.players.some((player) => player.id === 'human' && player.isHuman);
  const helpAvailable = soloHard && canShowHint(state);
  const analysis = useMoveAnalysis(state, soloHard, helpAvailable);
  const reviewFeedback = analysis.feedback;
  const moveFeedback = reviewFeedback && (
    <p className="move-feedback" role="status">
      <span>{reviewFeedback.label}</span>
      {reviewFeedback.status === 'graded'
        ? <><MoveGradeBadge result={reviewFeedback.grade} /><small>{reviewFeedback.grade.detail}</small></>
        : <small>{reviewFeedback.status === 'unavailable' ? 'Analysis unavailable.' : 'Isagi is reviewing…'}</small>}
    </p>
  );
  function makeMove(action: Extract<GameAction, { playerId: PlayerId }>) {
    onAction(action);
    if (analysis.analyzer && action.playerId === localPlayerId) {
      analysis.review(action, hintLabel(state, action));
    }
  }
  function restart() {
    analysis.reset();
    setReviewSnapshot(null);
    onRestart();
  }
  function returnHome() {
    analysis.reset();
    setReviewSnapshot(null);
    onHome();
  }
  // Each move produces a new immutable state. Never carry a hint into the next decision.
  const suggestion = helpAvailable && hint?.state === state ? hint.action : null;
  const browserSounds = useSounds(soundOptions);
  const activeSounds = sounds ?? browserSounds;
  const previousAudioStateRef = useRef(audioSnapshot(state));
  const players = scorePlayers(state);
  const roundReview = soloHard && reviewSnapshot?.matchId === state.matchId && (
    <RoundReview
      snapshot={reviewSnapshot}
      players={players}
      evaluate={analysis.evaluate}
      onClose={() => setReviewSnapshot(null)}
    />
  );
  const reviewButton = (analysis.analyzer || analysis.suggestor) &&
    (state.roundScores.length > 0 || state.phase !== 'round-setup') ? (
      <button
        className="move-mode"
        type="button"
        aria-haspopup="dialog"
        onClick={() => setReviewSnapshot(state)}
      >
        Round review
      </button>
    ) : null;
  const localPlayer = players.find((player) => player.id === localPlayerId);
  const hand = state.hands[localPlayerId];
  const opponents = players.filter((player) => player.id !== localPlayerId);
  const seatPositions = seatPositionsFor(localPlayerId);
  const canPlayNow = state.phase === 'playing' && state.activePlayerId === localPlayerId;
  const activeDecisionPlayerId = isDecisionPhase(state.phase) ? state.activePlayerId : null;
  const trickWinnerId = state.phase === 'trick-result' ? state.activePlayerId : null;
  const leaderId =
    state.currentTrick[0]?.playerId ??
    (state.phase === 'playing' && state.currentTrick.length === 0 ? state.activePlayerId : null);
  const bidActions =
    state.phase === 'bidding' && !onlineBidLocked &&
    (simultaneousOnlineBidding || state.activePlayerId === localPlayerId)
      ? legalActions.filter(
          (action): action is Extract<GameAction, { readonly type: 'PLACE_BID' }> =>
            action.type === 'PLACE_BID' && action.playerId === localPlayerId,
        )
      : [];
  const trumpActions =
    state.phase === 'choose-trump' && state.activePlayerId === localPlayerId
      ? legalActions.filter(
          (action): action is Extract<GameAction, { readonly type: 'CHOOSE_TRUMP' }> =>
            action.type === 'CHOOSE_TRUMP' && action.playerId === localPlayerId,
        )
      : [];
  const bidsVisible = (state.difficulty !== 'hard' || state.phase !== 'bidding') &&
    bidFor(state, localPlayerId) !== undefined;
  const revealPlacement =
    state.phase === 'playing' || state.phase === 'trick-result' ? 'table-corner' : 'dealer';

  useEffect(() => {
    const previous = previousAudioStateRef.current;
    const current = audioSnapshot(state);
    previousAudioStateRef.current = current;

    if (previous.matchId !== current.matchId) {
      return;
    }
    if (current.playCount > previous.playCount) {
      activeSounds.play('card');
    }
    if (current.phase !== previous.phase && current.phase === 'trick-result') {
      activeSounds.play('trick');
    }
    if (
      current.phase !== previous.phase &&
      (current.phase === 'round-result' || current.phase === 'match-result')
    ) {
      activeSounds.play('round');
    }
  }, [activeSounds, state]);

  if (state.phase === 'round-result') {
    return (
      <main
        className="game-table game-table--result-screen"
        aria-labelledby="round-summary-title"
        data-testid="game-state"
        data-phase={state.phase}
        data-round={state.round}
        data-active-player={state.activePlayerId ?? 'none'}
      >
        {roundReview}
        {storageWarning ? <StorageWarning /> : null}
        <RoundSummary state={state} onContinue={onContinueRound} reviewAction={reviewButton} />
        {moveFeedback}
        <GameMenu
          state={state}
          soundEnabled={activeSounds.enabled}
          onToggleSound={activeSounds.toggle}
          onRestart={restart}
          onHome={returnHome}
          showRestart={canRestartMatch}
        />
      </main>
    );
  }

  if (state.phase === 'match-result') {
    return (
      <main
        className="game-table game-table--result-screen"
        aria-labelledby="match-result-title"
        data-testid="game-state"
        data-phase={state.phase}
        data-round={state.round}
        data-active-player={state.activePlayerId ?? 'none'}
      >
        {roundReview}
        {storageWarning ? <StorageWarning /> : null}
        <MatchResult
          state={state}
          onNewMatch={restart}
          onHome={returnHome}
          showNewMatch={canRestartMatch}
          reviewAction={reviewButton}
        />
        {moveFeedback}
      </main>
    );
  }

  return (
    <main
      className="game-table game-table--live"
      aria-labelledby="game-table-heading"
      data-testid="game-state"
      data-phase={state.phase}
      data-round={state.round}
      data-active-player={state.activePlayerId ?? 'none'}
    >
      {roundReview}
      <h1 id="game-table-heading" className="sr-only">Wizard game table</h1>
      {storageWarning ? (
        <aside className="table-status table-status--notice-only" aria-label="Save status">
          <StorageWarning />
        </aside>
      ) : null}

      <GameMenu
        state={state}
        soundEnabled={activeSounds.enabled}
        onToggleSound={activeSounds.toggle}
        onRestart={restart}
        onHome={returnHome}
        showRestart={canRestartMatch}
      />

      <TrickArea
        plays={state.currentTrick}
        highlightedPlayerId={canPlayNow ? localPlayerId : null}
        players={players}
        revealedUpCard={state.revealedUpCard}
        trump={state.trump}
        dealerChoosingTrump={state.phase === 'choose-trump' && state.trump === null}
        dealerPosition={seatPositions[state.dealerId]}
        revealPlacement={revealPlacement}
        seatPositions={seatPositions}
      />

      {bidActions.length > 0 || trumpActions.length > 0 || (onlineBidLocked && state.phase === 'bidding') ? (
        <section className="decision-area" aria-label="Your decision">
          {bidActions.length > 0 || onlineBidLocked ? (
            <BidPanel
              actions={bidActions}
              locked={onlineBidLocked}
              suggestedBid={suggestion?.type === 'PLACE_BID' ? suggestion.bid : undefined}
              gradeFor={analysis.gradeBefore}
              onAction={makeMove}
            />
          ) : null}
          {trumpActions.length > 0 ? (
            <TrumpPanel
              actions={trumpActions}
              suggestedSuit={suggestion?.type === 'CHOOSE_TRUMP' ? suggestion.suit : undefined}
              gradeFor={analysis.gradeBefore}
              onAction={makeMove}
            />
          ) : null}
        </section>
      ) : null}

      {localPlayer ? (
        <section className={`human-area${soloHard ? ' human-area--analysis' : ''}`} aria-label="Your hand and seat">
          <PlayerSeat
            player={localPlayer}
            position={seatPositions[localPlayerId]}
            score={state.scores[localPlayerId]}
            bid={bidFor(state, localPlayerId)}
            tricksWon={state.tricksWon[localPlayerId]}
            dealer={state.dealerId === localPlayerId}
            active={activeDecisionPlayerId === localPlayerId}
            leader={leaderId === localPlayerId}
            winner={trickWinnerId === localPlayerId}
            showBid={bidsVisible}
          />
          <div
            className="human-hand"
            role="group"
            aria-label={`Your hand, ${hand.length} ${hand.length === 1 ? 'card' : 'cards'}`}
          >
            {helpAvailable && (
              <span className="move-hint" role="status" aria-live="polite">
                {suggestion && hintLabel(state, suggestion)}
              </span>
            )}
            {sortHandForDisplay(hand).map((card) => {
              const action = localPlayAction(card, state, legalActions, localPlayerId);

              return (
                <PlayingCard
                  key={card.id}
                  card={card}
                  playable={action !== undefined}
                  suggested={suggestion?.type === 'PLAY_CARD' && suggestion.cardId === card.id}
                  moveGrade={action && analysis.gradeBefore(action)}
                  trumpSuit={state.trump}
                  disabledReason={canPlayNow ? 'must follow suit' : 'wait for your turn'}
                  onPlay={() => {
                    if (action !== undefined) {
                      makeMove(action);
                    }
                  }}
                />
              );
            })}
          </div>
          {soloHard && (
            <div className="move-tools">
              {moveFeedback}
              {analysis.preview === 'pending' || analysis.preview === 'unavailable' ? (
                <small className="move-tools__pending" role="status">
                  {analysis.preview === 'pending' ? 'Isagi is comparing moves…' : 'Suggestions unavailable.'}
                </small>
              ) : null}
              <div className="move-tools__buttons" role="group" aria-label="Hard mode move tools">
                <button
                  type="button"
                  className="move-mode"
                  aria-pressed={analysis.analyzer}
                  title="Isagi grades your moves after you make them"
                  onClick={analysis.toggleAnalyzer}
                >
                  Move Analyzer
                </button>
                <button
                  type="button"
                  className="move-mode"
                  aria-pressed={analysis.suggestor}
                  title="Show Isagi’s grades before you choose a move"
                  onClick={analysis.toggleSuggestor}
                >
                  Move Suggestor
                </button>
                {reviewButton}
                {helpAvailable && (
                  <button
                    type="button"
                    className="move-help"
                    title={`Get a hint from ${hintModelName}`}
                    aria-label={`Show hint from ${hintModelName}`}
                    aria-pressed={!!suggestion}
                    onClick={() => setHint(suggestion ? null : { state, action: hardHint(state) })}
                  >
                    <span aria-hidden="true">?</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      ) : null}

      <section className="opponent-seats" aria-label="Opponent summaries">
        {opponents.map((player) => (
          <Seat
            key={player.id}
            player={player}
            state={state}
            activeDecisionPlayerId={activeDecisionPlayerId}
            leaderId={leaderId}
            trickWinnerId={trickWinnerId}
            hiddenCardCount={hiddenCardCountFor(state, player.id)}
            showBid={bidsVisible}
            position={seatPositions[player.id]}
          />
        ))}
      </section>
    </main>
  );
}

function hintLabel(state: GameState, action: NonNullable<ReturnType<typeof hardHint>>) {
  if (action.type === 'PLACE_BID') return `Bid ${action.bid}`;
  if (action.type === 'CHOOSE_TRUMP') return `Choose ${suitName(action.suit)}`;
  const card = state.hands.human.find((c) => c.id === action.cardId)!;
  return `Play ${cardName(card)}`;
}

function audioSnapshot(state: GameState): {
  readonly matchId: string;
  readonly phase: GameState['phase'];
  readonly playCount: number;
} {
  return {
    matchId: state.matchId,
    phase: state.phase,
    playCount:
      state.currentTrick.length +
      state.completedTricks.reduce((total, trick) => total + trick.plays.length, 0),
  };
}

function doNothing(): void {}

function hiddenCardCountFor(state: GameState, playerId: PlayerId): number {
  const visibleCount = state.hands[playerId].length;
  if (visibleCount > 0 || state.phase === 'round-setup') return visibleCount;

  const playedThisTrick = state.currentTrick.some((play) => play.playerId === playerId) ? 1 : 0;
  return Math.max(0, handSize(state) - state.completedTricks.length - playedThisTrick);
}

function Seat({
  player,
  state,
  activeDecisionPlayerId,
  leaderId,
  trickWinnerId,
  hiddenCardCount,
  showBid,
  position,
}: {
  readonly player: PlayerMetadata;
  readonly state: GameState;
  readonly activeDecisionPlayerId: PlayerId | null;
  readonly leaderId: PlayerId | null;
  readonly trickWinnerId: PlayerId | null;
  readonly hiddenCardCount: number;
  readonly showBid: boolean;
  readonly position: SeatPosition;
}) {
  return (
    <PlayerSeat
      player={player}
      position={position}
      score={state.scores[player.id]}
      bid={bidFor(state, player.id)}
      tricksWon={state.tricksWon[player.id]}
      dealer={state.dealerId === player.id}
      active={activeDecisionPlayerId === player.id}
      leader={leaderId === player.id}
      winner={trickWinnerId === player.id}
      hiddenCardCount={hiddenCardCount}
      showBid={showBid}
    />
  );
}

function isDecisionPhase(phase: GameState['phase']): boolean {
  return phase === 'choose-trump' || phase === 'bidding' || phase === 'playing';
}

function bidFor(state: GameState, playerId: PlayerId): number | undefined {
  return state.bids.find((record) => record.playerId === playerId)?.bid;
}

function localPlayAction(
  card: Card,
  state: GameState,
  legalActions: readonly GameAction[],
  localPlayerId: PlayerId,
): Extract<GameAction, { readonly type: 'PLAY_CARD' }> | undefined {
  if (state.phase !== 'playing' || state.activePlayerId !== localPlayerId) {
    return undefined;
  }

  return legalActions.find(
    (action): action is Extract<GameAction, { readonly type: 'PLAY_CARD' }> =>
      action.type === 'PLAY_CARD' && action.playerId === localPlayerId && action.cardId === card.id,
  );
}
