import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ROUND_FORMAT_KEY } from '../storage/roundFormat';
import { standings } from '../../reports/phase9-ranking.json';
import { AISetup } from './HomeScreen';

const leaders = [
  { name: 'cell-3', label: 'Isagi', detail: 'Reading opponents during a hand' },
  { name: 'cell-2', label: 'Komugi', detail: 'Learning from completed hands' },
  { name: 'cell-1', label: 'Meruem', detail: 'Adapting to unfamiliar opponents' },
  { name: 'darwin-2', label: 'Darwin II', detail: 'Against different styles of humans' },
  { name: 'move-selector', label: 'Darwin', detail: 'Move Scout', places: ['#4', '#2', '#2'] },
  { name: 'amazo-2', label: 'Amazo S2', detail: 'All Around Balanced' },
  { name: 'council-t', label: 'Hiruzen', detail: 'Against other AIs' },
  { name: 'zero-2', label: 'Doctor Strange', detail: 'Zero G2', places: ['#1', '#7', '#DNQ'] },
  { name: 'roles-tb', label: 'Blackbeard', detail: 'Trump & Bid Experts', places: ['#5', '#4', '#1'] },
  { name: 'roles-b', label: 'The Penguin', detail: 'Bid Expert / Ensemble Play', places: ['#2', '#5', '#6'] },
  { name: 'council-b', label: 'Kabuto', detail: 'A specialist sets the bid' },
  { name: 'ensemble', label: 'Council of Wells', detail: 'Expert Vote', places: ['#8', '#1', '#5'] },
];

function renderSetup(overrides: Partial<React.ComponentProps<typeof AISetup>> = {}) {
  const props: React.ComponentProps<typeof AISetup> = {
    hasSavedGame: false,
    storageWarning: false,
    onStart: vi.fn(),
    onContinue: vi.fn(),
    ...overrides,
  };

  render(<AISetup {...props} />);
  return props;
}

describe('AISetup', () => {
  afterEach(() => localStorage.removeItem(ROUND_FORMAT_KEY));

  it('remembers a shared Easy and Medium setting and never applies it to Hard', () => {
    const props = renderSetup();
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
    expect(props.onStart).toHaveBeenLastCalledWith('hard', leaders[0].name);
  });

  it('applies the selected format only after confirming a new solo game', () => {
    localStorage.setItem(ROUND_FORMAT_KEY, 'classic');
    const props = renderSetup({ hasSavedGame: true });
    expect(screen.getByRole('radio', { name: '1 → 15' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Medium' }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'stat-256' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start Medium match' }));
    expect(props.onStart).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Start New Game' }));
    expect(props.onStart).toHaveBeenCalledWith('medium', 'stat-256', 'classic');
  });

  it('starts Easy mode immediately when no saved game exists', () => {
    const props = renderSetup();
    const easyButton = screen.getByRole('button', { name: 'Easy' });

    expect(easyButton).not.toHaveAttribute('aria-label');
    expect(easyButton).not.toHaveAttribute('aria-describedby');
    expect(easyButton).toHaveTextContent(/^Easy$/);
    fireEvent.click(easyButton);

    expect(props.onStart).toHaveBeenCalledWith('easy', undefined, 'seven');
  });

  it('keeps Medium in the original order and defaults to Classic Medium', () => {
    const props = renderSetup();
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
    const props = renderSetup();
    const medium = screen.getByRole('button', { name: 'Medium' });
    fireEvent.click(medium);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'statistical' } });
    const row = standings.find((r) => r.name === 'statistical')!;
    expect(screen.getByText(/win share/)).toHaveTextContent((100 * row.win_share).toFixed(2) + '%');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(medium).toHaveFocus();
    const hard = screen.getByRole('button', { name: 'Hard' });
    fireEvent.click(hard);
    expect(screen.getByRole('combobox')).toHaveValue(leaders[0].name);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: leaders[2].name } });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(hard).toHaveFocus();
    fireEvent.click(medium);
    expect(screen.getByRole('combobox')).toHaveValue('statistical');
    fireEvent.click(screen.getByRole('button', { name: 'Start Medium match' }));
    expect(props.onStart).toHaveBeenCalledWith('medium', 'statistical', 'seven');
  });

  it('lists exactly the twelve Hard models in order with their flame ratings', () => {
    const props = renderSetup();
    fireEvent.click(screen.getByRole('button', { name: 'Hard' }));
    const select = screen.getByRole('combobox', { name: 'Opponent model' });
    expect(select).toHaveValue(leaders[0].name);
    const levels = [5, 5, 5, 5, 4, 4, 3, 3, 3, 2, 2, 1];
    const options = screen.getAllByRole('option') as HTMLOptionElement[];
    expect(options.map((option) => option.value)).toEqual(leaders.map((row) => row.name));
    expect(options.map((option) => option.textContent)).toEqual(
      leaders.map((row, i) => row.label + ' ' + '🔥'.repeat(levels[i])),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start Hard match' }));
    expect(props.onStart).toHaveBeenCalledWith('hard', leaders[0].name);
  });

  it.each(leaders)('shows the profile and starts the chosen policy for $name', (row) => {
    const props = renderSetup();
    fireEvent.click(screen.getByRole('button', { name: 'Hard' }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: row.name } });
    expect(screen.getByRole('dialog')).toHaveTextContent(row.detail);
    expect(screen.queryByText(/win share/)).toBeNull();
    expect(screen.queryAllByRole('definition').map((el) => el.textContent)).toEqual(row.places ?? []);
    fireEvent.click(screen.getByRole('button', { name: 'Start Hard match' }));
    expect(props.onStart).toHaveBeenCalledWith('hard', row.name);
  });

  it('copies the shared choice, allows repeats and keeps individual picks across modes and confirmation', () => {
    const props = renderSetup({ hasSavedGame: true });
    const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
    const pick = (name: string, value: string) =>
      fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
    click('Hard');
    pick('Opponent model', 'ensemble');
    click('Pick individually');
    for (const name of ['Ember', 'Rowan', 'Mira']) {
      expect(screen.getByRole('combobox', { name })).toHaveValue('ensemble');
    }
    pick('Rowan', 'amazo-2');
    click('Same model');
    expect(screen.getByRole('combobox')).toHaveValue('ensemble');
    click('Pick individually');
    click('Cancel');
    click('Medium');
    click('Pick individually');
    pick('Mira', 'advanced');
    click('Cancel');
    click('Hard');
    expect(screen.getByRole('combobox', { name: 'Rowan' })).toHaveValue('amazo-2');
    click('Start Hard match');
    expect(props.onStart).not.toHaveBeenCalled();
    click('Start New Game');
    expect(props.onStart).toHaveBeenCalledWith('hard', {
      ember: 'ensemble', rowan: 'amazo-2', mira: 'ensemble',
    });
  });

  it('keeps the model selection when confirming a replacement', () => {
    const props = renderSetup({ hasSavedGame: true });
    fireEvent.click(screen.getByRole('button', { name: 'Hard' }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: leaders[4].name } });
    fireEvent.click(screen.getByRole('button', { name: 'Start Hard match' }));
    expect(props.onStart).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Start New Game' }));
    expect(props.onStart).toHaveBeenCalledWith('hard', leaders[4].name);
  });

  it('shows Continue Game only for a saved match and invokes it', () => {
    const withoutSave = renderSetup();
    expect(screen.queryByRole('button', { name: 'Continue Game' })).not.toBeInTheDocument();
    expect(withoutSave.onContinue).not.toHaveBeenCalled();

    const withSave = renderSetup({ hasSavedGame: true });
    fireEvent.click(screen.getByRole('button', { name: 'Continue Game' }));

    expect(withSave.onContinue).toHaveBeenCalledOnce();
  });

  it('requires confirmation before replacing a saved match', () => {
    const props = renderSetup({ hasSavedGame: true });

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
    const props = renderSetup({ hasSavedGame: true });
    const easyButton = screen.getByRole('button', { name: 'Easy' });

    fireEvent.click(easyButton);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(props.onStart).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(easyButton).toHaveFocus();
  });

  it('closes new-game confirmation with Escape', () => {
    renderSetup({ hasSavedGame: true });
    const easyButton = screen.getByRole('button', { name: 'Easy' });

    fireEvent.click(easyButton);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(easyButton).toHaveFocus();
  });

  it('keeps confirmation modal by making the background inert and containing focus', () => {
    renderSetup({ hasSavedGame: true });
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
    renderSetup({ storageWarning: true });

    expect(screen.getByRole('status')).toHaveTextContent(
      /this match can continue, but resume may be unavailable/i,
    );
  });
});
