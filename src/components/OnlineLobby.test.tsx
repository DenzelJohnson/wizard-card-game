import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { hardModels } from '../ai/catalog';
import { OnlineLobby } from './OnlineLobby';

describe('OnlineLobby', () => {
  it('creates a room with the selected people and difficulty', () => {
    const onCreate = vi.fn();
    render(
      <OnlineLobby
        status="entry"
        loading={false}
        error={null}
        room={null}
        members={[]}
        userId={null}
        onCreate={onCreate}
        onJoin={vi.fn()}
        onStart={vi.fn()}
        onLeave={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Denzel' } });
    const change = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    expect(screen.getAllByRole('group')).toHaveLength(4);
    expect(screen.getAllByRole('option', { name: 'Computer' }).filter(option => option.hasAttribute('disabled'))).toHaveLength(2);
    change('Player 3 type', 'person');
    expect(screen.queryByLabelText('Player 3 difficulty')).toBeNull();
    change('Player 1 type', 'computer');
    expect(screen.getByRole('group', { name: 'Player 2 · You' })).toBeVisible();
    change('Player 1 difficulty', 'hard');
    const picker = screen.getByLabelText('Player 1 opponent model') as HTMLSelectElement;
    expect(picker.value).toBe('cell-8');
    expect(Array.from(picker.options, (option) => option.value)).toEqual(hardModels);
    expect(Array.from(picker.options, (option) => option.text.split('🔥').length - 1))
      .toEqual([5, 5, 5, 5, 4, 4, 4, 3, 3, 2, 2, 1]);
    change('Player 1 opponent model', 'council-t');
    fireEvent.click(screen.getByText('Model details'));
    expect(screen.getByText(/Against other AIs/)).toBeVisible();
    change('Player 4 difficulty', 'medium');
    change('Player 4 opponent model', 'stat-64');
    fireEvent.click(screen.getByRole('button', { name: 'Create Room' }));

    expect(onCreate).toHaveBeenCalledWith({
      displayName: 'Denzel',
      computers: { human: 'council-t', mira: 'stat-64' },
    });
  });

  it('joins a room using a normalized code', () => {
    const onJoin = vi.fn();
    render(
      <OnlineLobby
        status="entry"
        loading={false}
        error={null}
        room={null}
        members={[]}
        userId={null}
        onCreate={vi.fn()}
        onJoin={onJoin}
        onStart={vi.fn()}
        onLeave={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Alex' } });
    fireEvent.change(screen.getByLabelText('Room code'), { target: { value: 'ab-12 c3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Join Room' }));
    expect(onJoin).toHaveBeenCalledWith({ displayName: 'Alex', roomCode: 'AB12C3' });
  });

  it('shows the room roster and starts only when every person has joined', () => {
    const onStart = vi.fn();
    const room = {
      id: 'room-1', room_code: 'ABC123', host_user_id: 'host', status: 'lobby' as const,
      difficulty: 'easy' as const, human_seat_count: 2, revision: 0,
      created_at: 'now', updated_at: 'now',
    };
    const { rerender } = render(
      <OnlineLobby
        status="lobby"
        loading={false}
        error={null}
        room={room}
        members={[{ room_id: 'room-1', user_id: 'host', seat_id: 'human', display_name: 'Denzel', joined_at: 'now' }]}
        userId="host"
        onCreate={vi.fn()}
        onJoin={vi.fn()}
        onStart={onStart}
        onLeave={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Start Game' })).toBeDisabled();
    expect(screen.getByText('1 of 2 people joined')).toBeInTheDocument();

    rerender(
      <OnlineLobby
        status="lobby"
        loading={false}
        error={null}
        room={room}
        members={[
          { room_id: 'room-1', user_id: 'host', seat_id: 'human', display_name: 'Denzel', joined_at: 'now' },
          { room_id: 'room-1', user_id: 'guest', seat_id: 'ember', display_name: 'Alex', joined_at: 'now' },
        ]}
        userId="host"
        onCreate={vi.fn()}
        onJoin={vi.fn()}
        onStart={onStart}
        onLeave={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    expect(onStart).toHaveBeenCalledOnce();
  });
});
