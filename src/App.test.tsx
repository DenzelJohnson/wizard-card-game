import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useWizardGame, type WizardGameController } from './app/useWizardGame';
import { useOnlineGame } from './app/useOnlineGame';
import type { OnlineGameController } from './multiplayer/types';
import { App, developmentSeedForSearch } from './App';
import { createMatch, legalActions } from './game/state';

vi.mock('./app/useWizardGame', () => ({
  useWizardGame: vi.fn(),
}));
vi.mock('./app/useOnlineGame', () => ({
  useOnlineGame: vi.fn(),
}));

const useWizardGameMock = vi.mocked(useWizardGame);
const useOnlineGameMock = vi.mocked(useOnlineGame);

function controller(
  overrides: Partial<WizardGameController> = {},
): WizardGameController {
  return {
    screen: 'home',
    state: null,
    hasSavedGame: false,
    storageWarning: false,
    legalActions: [],
    startGame: vi.fn(),
    continueGame: vi.fn(),
    dispatchHuman: vi.fn(),
    acknowledgeRound: vi.fn(),
    abandonGame: vi.fn(),
    ...overrides,
  };
}

function onlineController(overrides: Partial<OnlineGameController> = {}): OnlineGameController {
  return {
    status: 'closed', loading: false, error: null, room: null, members: [], userId: null,
    localPlayerId: null, state: null, legalActions: [], bidLocked: false, open: vi.fn(), leave: vi.fn(),
    createRoom: vi.fn(), joinRoom: vi.fn(), startGame: vi.fn(), dispatch: vi.fn(),
    acknowledgeRound: vi.fn(), ...overrides,
  };
}

describe('App', () => {
  beforeEach(() => {
    useWizardGameMock.mockReset();
    useOnlineGameMock.mockReset();
    useOnlineGameMock.mockReturnValue(onlineController());
    window.history.replaceState({}, '', '/');
  });

  it('shows the four menu actions and restores focus after reading the rules', () => {
    useWizardGameMock.mockReturnValue(controller());
    render(<App />);
    const menu = screen.getByRole('button', { name: 'Menu' });
    expect(screen.queryByText('Read the Rules')).toBeNull();
    fireEvent.click(menu);
    const nav = within(screen.getByRole('navigation'));
    expect(nav.getAllByRole('button').slice(1).map(b => b.textContent))
      .toEqual(['Home', 'Play vs AI', 'Play vs Friends', 'Read the Rules']);
    fireEvent.click(nav.getByText('Read the Rules'));
    const rules = screen.getByRole('dialog', { name: 'How to play Wizard' });
    expect(rules).toHaveTextContent(/60-card deck/i);
    fireEvent.keyDown(rules, { key: 'Escape' });
    expect(menu).toHaveFocus();
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(menu);
    fireEvent.click(nav.getByText('Play vs AI'));
    expect(screen.getByRole('heading', { name: 'Play vs AI' })).toBeInTheDocument();
    fireEvent.click(menu);
    fireEvent.click(nav.getByText('Home'));
    expect(screen.getByRole('heading', { name: 'Wizard' })).toBeInTheDocument();
  });

  it('opens the online room flow from home', () => {
    const online = onlineController();
    useOnlineGameMock.mockReturnValue(online);
    useWizardGameMock.mockReturnValue(controller());
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Play vs Friends' }));
    expect(online.open).toHaveBeenCalledOnce();
  });

  it('shows the Wizard home screen from the controller', () => {
    const startGame = vi.fn();
    useWizardGameMock.mockReturnValue(controller({ startGame }));
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Wizard' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Play vs AI' }));
    fireEvent.click(screen.getByRole('button', { name: 'Easy' }));
    expect(startGame).toHaveBeenCalledWith('easy', undefined, undefined, 'seven');
  });

  it('routes Medium mode to the controller', () => {
    const startGame = vi.fn();
    useWizardGameMock.mockReturnValue(controller({ startGame }));
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Play vs AI' }));
    fireEvent.click(screen.getByRole('button', { name: 'Medium' }));

    expect(startGame).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'stat-64' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start Medium match' }));
    expect(startGame).toHaveBeenCalledWith('medium', undefined, 'stat-64', 'seven');
  });

  it('passes a valid development URL seed to a new Easy match', () => {
    const startGame = vi.fn();
    window.history.replaceState({}, '', '/?seed=42');
    useWizardGameMock.mockReturnValue(controller({ startGame }));
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Play vs AI' }));
    fireEvent.click(screen.getByRole('button', { name: 'Easy' }));

    expect(startGame).toHaveBeenCalledWith('easy', 42, undefined, 'seven');
  });

  it('accepts a signed safe integer development seed', () => {
    const startGame = vi.fn();
    window.history.replaceState({}, '', '/?seed=-1');
    useWizardGameMock.mockReturnValue(controller({ startGame }));
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Play vs AI' }));
    fireEvent.click(screen.getByRole('button', { name: 'Easy' }));

    expect(startGame).toHaveBeenCalledWith('easy', -1, undefined, 'seven');
  });

  it.each(['', '4.2', '12cards', '9007199254740992', '-9007199254740992'])(
    'falls back to the normal seed for invalid development query %j',
    (seed) => {
      const startGame = vi.fn();
      window.history.replaceState({}, '', `/?seed=${seed}`);
      useWizardGameMock.mockReturnValue(controller({ startGame }));
      render(<App />);

      fireEvent.click(screen.getByRole('button', { name: 'Play vs AI' }));
      fireEvent.click(screen.getByRole('button', { name: 'Easy' }));

      expect(startGame).toHaveBeenCalledWith('easy', undefined, undefined, 'seven');
    },
  );

  it('ignores even a valid URL seed when development entry is disabled', () => {
    expect(developmentSeedForSearch('?seed=42', false)).toBeUndefined();
  });

  it('routes Continue Game to the controller', () => {
    const continueGame = vi.fn();
    useWizardGameMock.mockReturnValue(
      controller({ hasSavedGame: true, continueGame }),
    );

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Play vs AI' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue Game' }));

    expect(continueGame).toHaveBeenCalledOnce();
  });

  it('shows the game table when the controller has an active game', () => {
    const state = createMatch(42);
    useWizardGameMock.mockReturnValue(controller({ screen: 'game', state }));

    render(<App />);

    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Wizard game table' })).toBeInTheDocument();
    expect(screen.getByTestId('game-state')).toHaveAttribute('data-round', '1');
    expect(screen.queryByText('Round 1 of 15')).not.toBeInTheDocument();
  });

  it('keeps a storage warning visible during an active game', () => {
    const state = createMatch(42);
    useWizardGameMock.mockReturnValue(
      controller({ screen: 'game', state, storageWarning: true }),
    );

    render(<App />);

    expect(
      within(screen.getByRole('main')).getByText(
        /this match can continue, but resume may be unavailable/i,
      ),
    ).toBeInTheDocument();
  });

  it('routes a human table decision to the controller', () => {
    const state = {
      ...createMatch(42),
      phase: 'bidding' as const,
      round: 1,
      dealerId: 'mira' as const,
      activePlayerId: 'human' as const,
    };
    const actions = legalActions(state);
    const dispatchHuman = vi.fn();
    useWizardGameMock.mockReturnValue(
      controller({ screen: 'game', state, legalActions: actions, dispatchHuman }),
    );

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Bid 1' }));

    expect(dispatchHuman).toHaveBeenCalledWith({
      type: 'PLACE_BID',
      playerId: 'human',
      bid: 1,
    });
  });

  it('routes round acknowledgement from the round summary', () => {
    const acknowledgeRound = vi.fn();
    const state = {
      ...createMatch(42),
      phase: 'round-result' as const,
      roundScores: [
        {
          round: 1,
          trump: null,
          players: [
            { playerId: 'human' as const, bid: 0, tricks: 0, delta: 20, cumulative: 20 },
            { playerId: 'ember' as const, bid: 0, tricks: 0, delta: 20, cumulative: 20 },
            { playerId: 'rowan' as const, bid: 0, tricks: 0, delta: 20, cumulative: 20 },
            { playerId: 'mira' as const, bid: 0, tricks: 0, delta: 20, cumulative: 20 },
          ],
        },
      ],
    };
    useWizardGameMock.mockReturnValue(
      controller({ screen: 'game', state, acknowledgeRound }),
    );

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(acknowledgeRound).toHaveBeenCalledOnce();
  });

  it('routes final new-match and home actions to start and abandon', () => {
    const startGame = vi.fn();
    const abandonGame = vi.fn();
    const state = {
      ...createMatch(42),
      phase: 'match-result' as const,
      scores: { human: 40, ember: 20, rowan: 0, mira: -10 },
    };
    useWizardGameMock.mockReturnValue(
      controller({ screen: 'game', state, startGame, abandonGame }),
    );

    render(<App />);
    const result = screen.getByRole('region', { name: 'Match complete' });
    fireEvent.click(within(result).getByRole('button', { name: 'New Match' }));
    fireEvent.click(within(result).getByRole('button', { name: 'Return Home' }));

    expect(startGame).toHaveBeenCalledWith(state.difficulty, undefined, undefined, 'seven');
    expect(abandonGame).toHaveBeenCalledOnce();
  });
});
