import { useState, type RefObject } from 'react';
import { standings } from '../../reports/phase9-ranking.json';
import type { Model } from '../ai/engine';
import { catalog, hardModels, mediumModels } from '../ai/catalog';
import { opponentPositions, opponents, type OpponentId, type OpponentSelection } from '../game/opponents';
import type { RoundFormat } from '../game/types';
import { ModelOptions, ModelProfile, flames } from './ModelOptions';

interface SoloOpponentsProps {
  mode: 'medium' | 'hard';
  roundFormat: RoundFormat;
  selection: OpponentSelection;
  selectRef: RefObject<HTMLSelectElement | null>;
  onToggle: (custom: boolean) => void;
  onChange: (value: OpponentSelection) => void;
}

export function SoloOpponents({
  mode, roundFormat, selection, selectRef, onToggle, onChange,
}: SoloOpponentsProps) {
  const [expanded, setExpanded] = useState<OpponentId | null>(null);
  const custom = typeof selection === 'object';
  const options = mode === 'medium' ? mediumModels : hardModels;

  function picker(label: string, model: Model, seat?: OpponentId) {
    const id = seat ? `opponent-${seat}` : 'opponent-model';
    const details = seat ? `${id}-details` : 'opponent-details';
    const showDetails = !seat || expanded === seat;
    const result = mode === 'medium' && standings.find((row) => row.name === model);
    return (
      <div key={id} className="opponent-picker">
        <label htmlFor={id}>{label}</label>
        <div className="opponent-picker__controls">
          <div className="seat-model model-choice">
            <span aria-hidden="true">
              {catalog[model].name}
              <span className="model-flames">{flames(model)}</span>
            </span>
            <select
              id={id}
              ref={!seat || seat === 'ember' ? selectRef : undefined}
              value={model}
              aria-describedby={showDetails ? details : undefined}
              onChange={(event) => {
                const value = options.find((option) => option === event.currentTarget.value);
                if (!value) return;
                onChange(seat && typeof selection === 'object' ? { ...selection, [seat]: value } : value);
              }}
            >
              <ModelOptions mode={mode} />
            </select>
          </div>
          {seat && (
            <button
              type="button"
              className="opponent-info"
              aria-label={`Model details for ${label}`}
              aria-expanded={showDetails}
              aria-controls={details}
              onClick={() => setExpanded(showDetails ? null : seat)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M11 11h1v5m-1 0h2M12 7.5v.25" />
              </svg>
            </button>
          )}
        </div>
        <div className="opponent-details" id={details} aria-live="polite" hidden={!showDetails}>
          <ModelProfile model={model} />
          {result && (
            <p className="model-result">
              <a
                href="https://github.com/DenzelJohnson/wizard-card-game/blob/main/reports/phase9.md#all-models"
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Rank ${result.rank} of ${standings.length} · See benchmark rankings on GitHub (opens in a new tab)`}
              >
                Rank {result.rank} of {standings.length}
              </a>
              {' · '}
              {(100 * result.win_share).toFixed(2)}% win share
              <span>{result.games.toLocaleString('en-US')} games against {standings.length - 1} opponents</span>
              {mode === 'medium' && roundFormat === 'classic' && (
                <span>Tested on the 7 → 1 → 7 schedule.</span>
              )}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="opponent-switch" role="group" aria-label="Opponent setup">
        <button type="button" aria-pressed={!custom} onClick={() => onToggle(false)}>
          Same model
        </button>
        <button type="button" aria-pressed={custom} onClick={() => onToggle(true)}>
          Pick individually
        </button>
      </div>
      {custom ? opponents.map(({ id, name }) =>
        picker(mode === 'medium' ? opponentPositions[id] : name, selection[id], id),
      ) : (
        <>
          {picker('Opponent model', selection)}
          <p>All three opponents will play as {catalog[selection].name}.</p>
        </>
      )}
    </>
  );
}
