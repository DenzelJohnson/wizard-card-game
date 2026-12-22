import { useState, type FormEvent } from 'react';

import { catalog, isHardModel, isMediumModel, topHardModel } from '../ai/catalog';
import { ModelOptions, ModelProfile, flames } from './ModelOptions';
import { PLAYERS } from '../game/types';
import { computerName, roomComputers, normalizeRoomCode, type RoomMember } from '../multiplayer/model';
import type {
  ComputerModel,
  Computers,
  CreateRoomInput,
  JoinRoomInput,
  WizardRoom,
} from '../multiplayer/types';

const defaults: Computers = { rowan: 'classic-easy', mira: 'classic-easy' };

function difficultyOf(model: ComputerModel) {
  if (model === 'classic-easy') return 'easy';
  return isMediumModel(model) ? 'medium' : 'hard';
}

export interface OnlineLobbyProps {
  readonly status: 'entry' | 'lobby';
  readonly loading: boolean;
  readonly error: string | null;
  readonly room: WizardRoom | null;
  readonly members: readonly RoomMember[];
  readonly userId: string | null;
  readonly onCreate: (input: CreateRoomInput) => void;
  readonly onJoin: (input: JoinRoomInput) => void;
  readonly onStart: () => void;
  readonly onLeave: () => void;
}

export function OnlineLobby({
  status,
  loading,
  error,
  room,
  members,
  userId,
  onCreate,
  onJoin,
  onStart,
  onLeave,
}: OnlineLobbyProps) {
  const [displayName, setDisplayName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [computers, setComputers] = useState<Computers>(defaults);
  const full = Object.keys(computers).length >= 2;
  const host = PLAYERS.find((player) => !computers[player.id]);
  const cleanName = displayName.trim();

  if (status === 'lobby' && room !== null) {
    const isHost = room.host_user_id === userId;
    const ready = members.length === room.human_seat_count;
    const memberBySeat = new Map(members.map((member) => [member.seat_id, member]));
    const bots = roomComputers(room);

    return (
      <main className="online-screen" aria-labelledby="online-lobby-title">
        <section className="online-panel online-panel--lobby">
          <p className="online-kicker">13 rounds · 7 → 1 → 7</p>
          <h1 id="online-lobby-title">Room {room.room_code}</h1>
          <p className="online-room-count">
            {members.length} of {room.human_seat_count} people joined
          </p>
          <ul className="online-roster" aria-label="Room players">
            {PLAYERS.map((player) => {
              const member = memberBySeat.get(player.id);
              const bot = bots[player.id];
              const role = member?.user_id === room.host_user_id ? 'Host' : 'Player';
              const modelName = bot && difficultyOf(bot) === 'hard' ? ' · ' + catalog[bot].name : '';
              const label = member?.display_name ?? (bot ? computerName(player, bots) : 'Waiting…');
              return (
                <li key={player.id}>
                  <span>{label}</span>
                  <small>{bot ? `Computer · ${difficultyOf(bot)}${modelName}` : role}</small>
                </li>
              );
            })}
          </ul>
          {error ? (
            <p className="online-error" role="alert">
              {error}
            </p>
          ) : null}
          {isHost ? (
            <button
              className="button button--primary"
              type="button"
              disabled={!ready || loading}
              onClick={onStart}
            >
              {loading ? 'Starting…' : 'Start Game'}
            </button>
          ) : (
            <p className="online-waiting" role="status">
              Waiting for the host to start…
            </p>
          )}
          <button className="button button--secondary" type="button" disabled={loading} onClick={onLeave}>
            Leave Room
          </button>
        </section>
      </main>
    );
  }

  const create = (event: FormEvent): void => {
    event.preventDefault();
    if (cleanName === '') return;
    onCreate({ displayName: cleanName, computers });
  };

  const join = (event: FormEvent): void => {
    event.preventDefault();
    const code = normalizeRoomCode(roomCode);
    if (cleanName === '' || code.length !== 6) return;
    onJoin({ displayName: cleanName, roomCode: code });
  };

  return (
    <main className="online-screen" aria-labelledby="online-entry-title">
      <section className="online-panel">
        <p className="online-kicker">13 rounds · 7 → 1 → 7</p>
        <h1 id="online-entry-title">Play with friends</h1>
        <label className="online-field">
          <span>Your name</span>
          <input
            maxLength={20}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            autoComplete="nickname"
          />
        </label>
        <div className="online-entry-grid">
          <form onSubmit={create} className="online-entry-card">
            <h2>Create a room</h2>
            <p className="seat-help">Choose at least two people, including yourself.</p>
            <div className="seat-grid">
              {PLAYERS.map(({ id }, index) => (
                <SeatSettings
                  key={id}
                  label={`Player ${index + 1}`}
                  isHost={id === host?.id}
                  model={computers[id]}
                  limitReached={full}
                  onChange={(model) => {
                    const next = { ...computers };
                    if (model) next[id] = model;
                    else delete next[id];
                    setComputers(next);
                  }}
                />
              ))}
            </div>
            <button className="button button--primary" type="submit" disabled={loading || cleanName === ''}>
              Create Room
            </button>
          </form>
          <form onSubmit={join} className="online-entry-card join-room">
            <h2>Join a room</h2>
            <label className="online-field">
              <span className="sr-only">Room code</span>
              <input
                value={roomCode}
                onChange={(event) => setRoomCode(normalizeRoomCode(event.target.value))}
                maxLength={6}
                autoCapitalize="characters"
                autoComplete="off"
                placeholder="Room code"
              />
            </label>
            <button
              className="button button--primary"
              type="submit"
              disabled={loading || cleanName === '' || roomCode.length !== 6}
            >
              Join Room
            </button>
          </form>
        </div>
        {error ? (
          <p className="online-error" role="alert">
            {error}
          </p>
        ) : null}
        {loading ? (
          <p className="online-waiting" role="status">
            Connecting to the tavern…
          </p>
        ) : null}
      </section>
    </main>
  );
}

interface SeatSettingsProps {
  label: string;
  isHost: boolean;
  model?: ComputerModel;
  limitReached: boolean;
  onChange: (model?: ComputerModel) => void;
}

function SeatSettings({ label, isHost, model, limitReached, onChange }: SeatSettingsProps) {
  const difficulty = model && difficultyOf(model);
  return (
    <fieldset className="seat-settings">
      <legend>
        {label} {isHost && <span>· You</span>}
      </legend>
      <div className="seat-fields">
        <select
          aria-label={`${label} type`}
          value={model ? 'computer' : 'person'}
          onChange={(event) => {
            if (event.target.value === 'person') onChange();
            else if (!limitReached) onChange('classic-easy');
          }}
        >
          <option value="person">Person</option>
          <option value="computer" disabled={limitReached && !model}>
            Computer
          </option>
        </select>
        {model && (
          <select
            aria-label={`${label} difficulty`}
            value={difficulty}
            onChange={(event) => {
              const level = event.target.value;
              onChange(level === 'hard' ? topHardModel : level === 'medium' ? 'classic-medium' : 'classic-easy');
            }}
          >
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        )}
        {model && (difficulty === 'medium' || difficulty === 'hard') && (
          <div className="seat-model">
            <span aria-hidden="true">
              {catalog[model].name}
              <span className="model-flames">{flames(model)}</span>
            </span>
            <select
              aria-label={`${label} opponent model`}
              value={model}
              onChange={(event) => {
                const value = event.target.value;
                if (isHardModel(value) || isMediumModel(value)) onChange(value);
              }}
            >
              <ModelOptions mode={difficulty} />
            </select>
          </div>
        )}
        {model && difficulty === 'hard' && (
          <details className="seat-profile">
            <summary>Model details</summary>
            <ModelProfile model={model} />
          </details>
        )}
      </div>
    </fieldset>
  );
}
