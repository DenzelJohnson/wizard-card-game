import { standings } from '../../reports/phase7-panel.json';
import { catalog, hardFlames, isHardModel, mediumModels } from '../ai/catalog';
import type { Model } from '../ai/engine';
import { useRef, useState } from 'react';
import { AccessibleDialog } from './AccessibleDialog';
import { RulesDialog } from './RulesDialog';
import { StorageWarning } from './StorageWarning';
import type { Difficulty, RoundFormat } from '../game/types';
import { readRoundFormat, saveRoundFormat } from '../storage/roundFormat';

export interface HomeScreenProps {
  readonly hasSavedGame: boolean;
  readonly storageWarning: boolean;
  readonly onStart: (difficulty: Difficulty, model?: Model, roundFormat?: RoundFormat) => void;
  readonly onContinue: () => void;
  readonly onOnline?: () => void;
}

const hardModels = standings.map((row) => row.name).filter(isHardModel);
const modeNames = { medium: 'Medium', hard: 'Hard' } as const;
type ModelMode = keyof typeof modeNames;

function flames(model: Model) {
  return isHardModel(model) ? ' ' + '🔥'.repeat(hardFlames[model]) : '';
}

const EASY_MODE_TITLE_ID = 'easy-mode-title';
const NEW_GAME_DIALOG_TITLE_ID = 'new-game-dialog-title';
const NEW_GAME_DIALOG_DESCRIPTION_ID = 'new-game-dialog-description';

export function HomeScreen({
  hasSavedGame,
  storageWarning,
  onStart,
  onContinue,
  onOnline = doNothing,
}: HomeScreenProps) {
  const [openDialog, setOpenDialog] = useState<ModelMode | 'new-game' | 'rules' | null>(null);
  const modelTriggerRef = useRef<HTMLButtonElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);
  const [roundFormat, setRoundFormat] = useState(readRoundFormat);
  const [selected, setSelected] = useState<Record<ModelMode, Model>>({
    medium: 'classic-medium',
    hard: 'math',
  });
  const mode = openDialog === 'medium' ? 'medium' : 'hard';
  const model = selected[mode];
  const options = mode === 'medium' ? mediumModels : hardModels;
  const result = standings.find((row) => row.name === model);
  const rank = result && standings.findIndex((row) => row.win_share === result.win_share) + 1;
  const newGameTriggerRef = useRef<HTMLButtonElement>(null);
  const rulesButtonRef = useRef<HTMLButtonElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const [pendingDifficulty, setPendingDifficulty] = useState<Difficulty>('easy');

  const begin = (difficulty: Difficulty) => {
    if (difficulty === 'hard') onStart('hard', selected.hard);
    else onStart(difficulty, difficulty === 'medium' ? selected.medium : undefined, roundFormat);
  };

  const startGame = (difficulty: Difficulty, trigger: HTMLButtonElement): void => {
    if (hasSavedGame) {
      newGameTriggerRef.current = trigger;
      setPendingDifficulty(difficulty);
      setOpenDialog('new-game');
      return;
    }

    begin(difficulty);
  };

  const confirmNewGame = (): void => {
    setOpenDialog(null);
    begin(pendingDifficulty);
  };

  return (
    <main className="home-screen" aria-labelledby="wizard-title">
      <div
        className="home-screen__panel"
        inert={openDialog !== null || undefined}
        aria-hidden={openDialog !== null || undefined}
      >
        <header className="home-hero">
          <p className="home-hero__eyebrow">A candlelit game of bids &amp; tricks</p>
          <h1 id="wizard-title" className="wizard-wordmark">
            <span aria-hidden="true">✦</span> Wizard <span aria-hidden="true">✦</span>
          </h1>
          <p className="home-hero__subtitle">
            Predict your tricks and outscore three rival spellcasters.
          </p>
        </header>

        {storageWarning ? <StorageWarning /> : null}

        {hasSavedGame ? (
          <button className="button button--continue" type="button" onClick={onContinue}>
            Continue Game
          </button>
        ) : null}

        <section className="mode-selector" aria-labelledby="choose-mode-heading">
          <h2 id="choose-mode-heading">Choose a mode</h2>
          <fieldset className="round-format">
            <legend>Easy &amp; Medium rounds</legend>
            <div className="round-format__options">
              {(['seven', 'classic'] as const).map((format) => (
                <label key={format}>
                  <input
                    type="radio"
                    name="solo-round-format"
                    value={format}
                    checked={roundFormat === format}
                    onChange={() => {
                      setRoundFormat(format);
                      saveRoundFormat(format);
                    }}
                  />
                  <span>{format === 'seven' ? '7 → 1 → 7' : '1 → 15'}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mode-selector__grid">
            <button
              className="mode-card mode-card--easy"
              type="button"
              aria-labelledby={EASY_MODE_TITLE_ID}
              onClick={(event) => startGame('easy', event.currentTarget)}
            >
              <span id={EASY_MODE_TITLE_ID} className="mode-card__title">
                Easy
              </span>
            </button>
            {(['medium', 'hard'] as const).map((difficulty) => (
              <button
                key={difficulty}
                className={`mode-card mode-card--${difficulty}`}
                type="button"
                aria-label={modeNames[difficulty]}
                aria-haspopup="dialog"
                onClick={(event) => {
                  modelTriggerRef.current = event.currentTarget;
                  setOpenDialog(difficulty);
                }}
              >
                <span className="mode-card__title">{modeNames[difficulty]}</span>
                <span className="mode-card__status">Choose model ▾</span>
              </button>
            ))}
          </div>
          <p className="round-format__note">Hard and online always use 7 → 1 → 7.</p>
        </section>
        <div className="home-screen__secondary-actions">
          <button className="button button--online" type="button" onClick={onOnline}>
            Play Online
          </button>
          <button
            ref={rulesButtonRef}
            className="button button--secondary"
            type="button"
            aria-label="Rules"
            onClick={() => setOpenDialog('rules')}
          >
            Read the Rules
          </button>
        </div>
        <p className="fan-notice">
          An unofficial, fan-made browser game; not affiliated with the game’s publisher.
        </p>
      </div>

      <AccessibleDialog
        open={openDialog === 'medium' || openDialog === 'hard'}
        titleId="model-title"
        onClose={() => setOpenDialog(null)}
        initialFocusRef={selectRef}
        returnFocusRef={modelTriggerRef}
        className="model-dialog"
      >
        <div className="dialog-heading">
          <span className="dialog-heading__rune" aria-hidden="true">
            ✦
          </span>
          <h2 id="model-title">{modeNames[mode]} mode</h2>
        </div>
        <p className="model-dialog__rules">
          {mode === 'medium' && roundFormat === 'classic' ? '15 rounds · 1 → 15' : '13 rounds · 7 → 1 → 7'}
          {mode === 'hard' && ' · Secret bids'}
        </p>
        <label htmlFor="opponent-model">Opponent model</label>
        <select
          id="opponent-model"
          ref={selectRef}
          value={model}
          aria-describedby="opponent-details"
          onChange={(event) => {
            const id = options.find((option) => option === event.currentTarget.value);
            if (id) setSelected({ ...selected, [mode]: id });
          }}
        >
          {options.map((id) => (
            <option key={id} value={id}>
              {catalog[id].name}{flames(id)}
            </option>
          ))}
        </select>
        <div id="opponent-details" aria-live="polite">
          <strong>
            {catalog[model].name}
            {mode === 'hard' && <span className="model-flames" aria-hidden="true">{flames(model)}</span>}
          </strong>
          <p>{catalog[model].description}</p>
          {result && (
            <p className="model-result">
              <a
                href="https://github.com/DenzelJohnson/wizard-card-game/blob/main/reports/phase7.md#browser-rankings"
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Rank ${rank} of ${standings.length} · See benchmark rankings on GitHub (opens in a new tab)`}
              >
                Rank {rank} of {standings.length}
              </a>
              {' · '}
              {(100 * result.win_share).toFixed(2)}% win share
              <span>vs. three fixed bots over {result.games} games</span>
              {mode === 'medium' && roundFormat === 'classic' && (
                <span>Tested on the 7 → 1 → 7 schedule.</span>
              )}
            </p>
          )}
        </div>
        <p>Ember, Rowan and Mira will all use this model.</p>
        <div className="dialog-actions">
          <button
            type="button"
            className="button button--secondary"
            onClick={() => setOpenDialog(null)}
          >
            Cancel
          </button>
          <button
            type="button"
            className="button button--primary"
            onClick={() => {
              if (modelTriggerRef.current) startGame(mode, modelTriggerRef.current);
            }}
          >
            Start {modeNames[mode]} match
          </button>
        </div>
      </AccessibleDialog>

      <AccessibleDialog
        open={openDialog === 'new-game'}
        titleId={NEW_GAME_DIALOG_TITLE_ID}
        descriptionId={NEW_GAME_DIALOG_DESCRIPTION_ID}
        onClose={() => setOpenDialog(null)}
        initialFocusRef={cancelButtonRef}
        returnFocusRef={newGameTriggerRef}
        className="confirm-dialog"
      >
        <div className="dialog-heading">
          <span className="dialog-heading__rune" aria-hidden="true">
            ✦
          </span>
          <h2 id={NEW_GAME_DIALOG_TITLE_ID}>Start a new game?</h2>
        </div>
        <p id={NEW_GAME_DIALOG_DESCRIPTION_ID}>Your saved match will be replaced.</p>
        <div className="dialog-actions">
          <button className="button button--danger" type="button" onClick={confirmNewGame}>
            Start New Game
          </button>
          <button
            ref={cancelButtonRef}
            className="button button--secondary"
            type="button"
            onClick={() => setOpenDialog(null)}
          >
            Cancel
          </button>
        </div>
      </AccessibleDialog>
      <RulesDialog
        open={openDialog === 'rules'}
        onClose={() => setOpenDialog(null)}
        returnFocusRef={rulesButtonRef}
      />
    </main>
  );
}

function doNothing(): void {}
