import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ROUND_FORMAT_KEY } from '../storage/roundFormat';
import { HomeScreen } from './HomeScreen';

function renderHome(overrides: Partial<React.ComponentProps<typeof HomeScreen>> = {}) {
  const props: React.ComponentProps<typeof HomeScreen> = {
    hasSavedGame: false,
    storageWarning: false,
    onStart: vi.fn(),
    onContinue: vi.fn(),
    onOnline: vi.fn(),
    ...overrides,
  };

  render(<HomeScreen {...props} />);
  return props;
}

describe('HomeScreen', () => {
  afterEach(() => localStorage.removeItem(ROUND_FORMAT_KEY));

  it('remembers a shared Easy and Medium setting and never applies it to Hard', () => {
    const props = renderHome();
    expect(screen.getByRole('radio', { name: '7 → 1 → 7' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: '1 → 15' }));
    fireEvent.click(screen.getByRole('button', { name: 'Easy' }));
    expect(props.onStart).toHaveBeenLastCalledWith('easy', undefined, 'classic');
    fireEvent.click(screen.getByRole('button', { name: 'Medium' }));
    expect(screen.getByText('15 rounds · 1 → 15')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(localStorage.getItem(ROUND_FORMAT_KEY)).toBe('classic');
    fireEvent.click(screen.getByRole('button', { name: 'Hard' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Hard match' }));
    expect(props.onStart).toHaveBeenLastCalledWith('hard', 'math');
  });

  it('applies the selected format only after confirming a new solo game', () => {
    localStorage.setItem(ROUND_FORMAT_KEY, 'classic');
    const props = renderHome({ hasSavedGame: true });
    expect(screen.getByRole('radio', { name: '1 → 15' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Medium' }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'stat-256' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start Medium match' }));
    expect(props.onStart).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Start New Game' }));
    expect(props.onStart).toHaveBeenCalledWith('medium', 'stat-256', 'classic');
  });

  it('opens online multiplayer from the home screen', () => {
    const props = renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'Play Online' }));
    expect(props.onOnline).toHaveBeenCalledOnce();
  });

  it('starts Easy mode immediately when no saved game exists', () => {
    const props = renderHome();
    const easyButton = screen.getByRole('button', { name: 'Easy' });

    expect(easyButton).not.toHaveAttribute('aria-label');
    expect(easyButton).not.toHaveAttribute('aria-describedby');
    expect(easyButton).toHaveTextContent(/^Easy$/);
    fireEvent.click(easyButton);

    expect(props.onStart).toHaveBeenCalledWith('easy', undefined, 'seven');
  });

  it('keeps Medium in the original order and defaults to Classic Medium', () => {
    const props = renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'Medium' }));
    expect(props.onStart).not.toHaveBeenCalled();
    expect(screen.getByRole('combobox', { name: 'Opponent model' })).toHaveValue('classic-medium');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Classic Medium',
      'Card-strength Calculations',
      'Bidding, trump and trick management',
      'Tracks played cards, opponent bids, and missing suits',
      'Simulates Possible Outcomes',
      'Simulates Possible Outcomes · 4 samples',
      'Simulates Possible Outcomes · 64 samples',
      'Simulates Possible Outcomes · 256 samples',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Start Medium match' }));
    expect(props.onStart).toHaveBeenCalledWith('medium', 'classic-medium', 'seven');
  });

  it('keeps selections separate and restores focus to the correct mode button', () => {
    const props = renderHome();
    const medium = screen.getByRole('button', { name: 'Medium' });
    fireEvent.click(medium);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'statistical' } });
    expect(screen.getByText(/33.04% win share/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(medium).toHaveFocus();
    const hard = screen.getByRole('button', { name: 'Hard' });
    fireEvent.click(hard);
    expect(screen.getByRole('combobox')).toHaveValue('math');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'league-hybrid-dqn' } });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(hard).toHaveFocus();
    fireEvent.click(medium);
    expect(screen.getByRole('combobox')).toHaveValue('statistical');
    fireEvent.click(screen.getByRole('button', { name: 'Start Medium match' }));
    expect(props.onStart).toHaveBeenCalledWith('medium', 'statistical', 'seven');
  });

  it('lists the twelve Hard models in benchmark order with their flame counts', () => {
    const props = renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'Hard' }));
    const select = screen.getByRole('combobox', { name: 'Opponent model' });
    expect(select).toHaveValue('math');
    expect(screen.getByRole('link', { name: /benchmark rankings/ })).toHaveTextContent(
      'Rank 6 of 22',
    );
    expect(screen.getByText(/55.52% win share/)).toBeInTheDocument();
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'League Hybrid · Mathematical/DQN 🔥🔥🔥🔥',
      'Hybrid · Mathematical/DQN 🔥🔥🔥',
      'League Hybrid · Mathematical/PPO 🔥🔥🔥',
      'Hybrid · Mathematical/PPO 🔥🔥🔥',
      'Opponent-Adaptive 🔥🔥',
      'Purely Mathematical 🔥🔥',
      'Mathematical · Monte Carlo 🔥🔥',
      'Adaptive Ensemble 🔥🔥',
      'League Trained · DQN 🔥',
      'Purely Self Trained · PPO 🔥',
      'League Trained · PPO 🔥',
      'Purely Self Trained · DQN 🔥',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Start Hard match' }));
    expect(props.onStart).toHaveBeenCalledWith('hard', 'math');
  });

  it.each([
    ['league-hybrid-dqn', '59.88%', 'Rank 1 of 22'],
    ['hybrid-dqn', '58.29%', 'Rank 2 of 22'],
    ['league-hybrid-ppo', '58.29%', 'Rank 2 of 22'],
    ['hybrid-ppo', '57.25%', 'Rank 4 of 22'],
    ['opponent-adaptive', '55.69%', 'Rank 5 of 22'],
    ['ensemble', '53.25%', 'Rank 8 of 22'],
    ['league-dqn', '50.52%', 'Rank 9 of 22'],
    ['ppo', '48.56%', 'Rank 10 of 22'],
    ['league-ppo', '47.85%', 'Rank 11 of 22'],
    ['dqn', '47.15%', 'Rank 12 of 22'],
  ])('shows the trained %s result and starts the selected policy', (model, share, rank) => {
    const props = renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'Hard' }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: model } });
    expect(screen.getByRole('link', { name: /benchmark rankings/ })).toHaveTextContent(
      rank,
    );
    expect(screen.getByText(/win share/)).toHaveTextContent(share);
    expect(screen.getByText(/800 games/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Start Hard match' }));
    expect(props.onStart).toHaveBeenCalledWith('hard', model);
  });

  it('keeps the model selection when confirming a replacement', () => {
    const props = renderHome({ hasSavedGame: true });
    fireEvent.click(screen.getByRole('button', { name: 'Hard' }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'flat' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start Hard match' }));
    expect(props.onStart).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Start New Game' }));
    expect(props.onStart).toHaveBeenCalledWith('hard', 'flat');
  });

  it('shows Continue Game only for a saved match and invokes it', () => {
    const withoutSave = renderHome();
    expect(screen.queryByRole('button', { name: 'Continue Game' })).not.toBeInTheDocument();
    expect(withoutSave.onContinue).not.toHaveBeenCalled();

    const withSave = renderHome({ hasSavedGame: true });
    fireEvent.click(screen.getByRole('button', { name: 'Continue Game' }));

    expect(withSave.onContinue).toHaveBeenCalledOnce();
  });

  it('requires confirmation before replacing a saved match', () => {
    const props = renderHome({ hasSavedGame: true });

    fireEvent.click(screen.getByRole('button', { name: 'Easy' }));

    expect(props.onStart).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Start a new game?' });
    expect(dialog).toHaveAccessibleDescription('Your saved match will be replaced.');
    expect(dialog).toHaveAttribute('aria-describedby', 'new-game-dialog-description');

    fireEvent.click(screen.getByRole('button', { name: 'Start New Game' }));

    expect(props.onStart).toHaveBeenCalledWith('easy', undefined, 'seven');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('cancels new-game confirmation and restores focus to Easy', () => {
    const props = renderHome({ hasSavedGame: true });
    const easyButton = screen.getByRole('button', { name: 'Easy' });

    fireEvent.click(easyButton);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(props.onStart).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(easyButton).toHaveFocus();
  });

  it('closes new-game confirmation with Escape', () => {
    renderHome({ hasSavedGame: true });
    const easyButton = screen.getByRole('button', { name: 'Easy' });

    fireEvent.click(easyButton);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(easyButton).toHaveFocus();
  });

  it('keeps confirmation modal by making the background inert and containing focus', () => {
    renderHome({ hasSavedGame: true });
    const easyButton = screen.getByRole('button', { name: 'Easy' });

    fireEvent.click(easyButton);
    const dialog = screen.getByRole('dialog');
    const cancelButton = screen.getByRole('button', { name: 'Cancel' });
    const confirmButton = screen.getByRole('button', { name: 'Start New Game' });

    expect(easyButton.closest('[inert]')).toBeInTheDocument();
    expect(cancelButton).toHaveFocus();

    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(confirmButton).toHaveFocus();

    easyButton.focus();
    expect(cancelButton).toHaveFocus();

    fireEvent.keyDown(cancelButton, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(easyButton).toHaveFocus();
  });

  it('shows a nonblocking storage warning', () => {
    renderHome({ storageWarning: true });

    expect(screen.getByRole('status')).toHaveTextContent(
      /this match can continue, but resume may be unavailable/i,
    );
  });

  it('opens the rules from home, closes with Escape, and restores focus', async () => {
    renderHome();
    const rulesButton = screen.getByRole('button', { name: 'Rules' });

    fireEvent.click(rulesButton);
    expect(screen.getByRole('dialog', { name: 'How to play Wizard' })).toHaveTextContent(
      /60-card deck/i,
    );

    fireEvent.keyDown(screen.getByRole('dialog', { name: 'How to play Wizard' }), {
      key: 'Escape',
    });

    expect(screen.queryByRole('dialog', { name: 'How to play Wizard' })).not.toBeInTheDocument();
    expect(rulesButton).toHaveFocus();
  });
});
