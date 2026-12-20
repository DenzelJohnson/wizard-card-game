import { lazy, Suspense, useState } from 'react';
import { SiteMenu, type Destination } from './components/SiteMenu';
import type { Difficulty, RoundFormat } from './game/types';
import { opponentSelection, type OpponentSelection } from './game/opponents';
import { useWizardGame } from './app/useWizardGame';
import { useOnlineGame } from './app/useOnlineGame';
import { GameTable } from './components/GameTable';
import { AISetup, HomeScreen } from './components/HomeScreen';
import { OnlineLobby } from './components/OnlineLobby';

const LiveAssistant = lazy(() => import('./live/LiveAssistant'));

export function App() {
  const game = useWizardGame();
  const online = useOnlineGame();
  const [page, setPage] = useState<Destination>('home');
  const phase = online.state?.phase ?? game.state?.phase;
  const navigate = (page: Destination) => {
    if (online.status === 'entry' && page === 'friends') return;
    if (
      online.status === 'lobby' &&
      !window.confirm(
        online.room?.host_user_id === online.userId ? 'Close this room for everyone?' : 'Leave this room?',
      )
    )
      return;
    if (phase === 'round-result' && !window.confirm('Abandon this match?')) return;
    if (online.status !== 'closed') online.leave();
    if (game.screen === 'game') game.abandonGame();
    setPage(page);
    if (page === 'friends') online.open();
  };
  const live = phase && phase !== 'match-result' && phase !== 'round-result';
  const developmentSeed = developmentSeedForSearch(
    typeof window === 'undefined' ? '' : window.location.search,
    import.meta.env.DEV,
  );

  const start = (difficulty: Difficulty, model?: OpponentSelection, roundFormat: RoundFormat = 'seven') => {
    game.startGame(difficulty, developmentSeed, model, roundFormat);
  };

  let screen;
  if (online.status === 'game' && online.state !== null && online.localPlayerId !== null) {
    screen = (
      <GameTable
        state={online.state}
        legalActions={online.legalActions}
        onlineBidLocked={online.bidLocked}
        simultaneousOnlineBidding
        localPlayerId={online.localPlayerId}
        onAction={online.dispatch}
        onContinueRound={online.acknowledgeRound}
        onRestart={online.leave}
        onHome={online.leave}
        canRestartMatch={false}
      />
    );
  } else if (online.status === 'entry' || online.status === 'lobby') {
    screen = (
      <OnlineLobby
        status={online.status}
        loading={online.loading}
        error={online.error}
        room={online.room}
        members={online.members}
        userId={online.userId}
        onCreate={online.createRoom}
        onJoin={online.joinRoom}
        onStart={online.startGame}
        onLeave={online.leave}
      />
    );
  } else if (game.screen === 'game' && game.state !== null) {
    screen = (
      <GameTable
        state={game.state}
        allowHints
        legalActions={game.legalActions}
        onAction={game.dispatchHuman}
        storageWarning={game.storageWarning}
        onContinueRound={game.acknowledgeRound}
        onRestart={() =>
          start(
            game.state?.difficulty ?? 'easy',
            game.state ? opponentSelection(game.state) : undefined,
            game.state?.roundFormat,
          )
        }
        onHome={() => {
          setPage('home');
          game.abandonGame();
        }}
      />
    );
  } else if (page === 'assistant') {
    screen = (
      <Suspense fallback={<p role="status">Opening Live AI Assistant…</p>}>
        <LiveAssistant />
      </Suspense>
    );
  } else if (page === 'ai') {
    screen = (
      <AISetup
        hasSavedGame={game.hasSavedGame}
        storageWarning={game.storageWarning}
        onStart={start}
        onContinue={game.continueGame}
      />
    );
  } else {
    screen = <HomeScreen navigate={navigate} />;
  }

  return (
    <>
      {!live && <SiteMenu navigate={navigate} />}
      {screen}
    </>
  );
}

export function developmentSeedForSearch(search: string, enabled: boolean): number | undefined {
  if (!enabled) {
    return undefined;
  }

  const value = new URLSearchParams(search).get('seed');
  if (value === null || value === '' || !/^[+-]?\d+$/.test(value)) {
    return undefined;
  }

  const seed = Number(value);
  return Number.isSafeInteger(seed) ? seed : undefined;
}
