import { scoreRound } from '../game/scoring';
import { useEffect, useMemo, useState } from 'react';
import { advisorName } from '../ai/advisor';
import { W } from '../ai/engine/rules';
import { SEVEN_HANDS } from '../game/format';
import { SUITS } from '../game/types';
import { AccessibleDialog } from '../components/AccessibleDialog';
import { cardName, suitName, suitSymbol } from '../components/PlayingCard';
import { closeScanner } from './scanner';
import { advise } from './advice';
import { CardInput, Label } from './CardInput';
import {
  addCard,
  editMatch,
  face,
  finishRound,
  newMatch,
  setUpCard,
  table,
  validMatch,
  type Match,
  type Target,
} from './game';
import './live.css';

const key = 'wizard-live-v1';

function restore(): Match | null {
  try {
    const match = JSON.parse(localStorage.getItem(key) ?? 'null');
    return match && validMatch(match) ? match : null;
  } catch {
    return null;
  }
}

function Setup({ start }: { start: (m: Match) => void }) {
  const [names, setNames] = useState(['', '', '', '']);
  const [dealer, setDealer] = useState('');
  const ready = names.every((n) => n.trim()) && dealer !== '';
  return (
    <form
      className="live-panel live-setup"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) start(newMatch(names, Number(dealer)));
      }}
    >
      <h2>Who’s playing?</h2>
      <p>Start with yourself, then go clockwise around the table.</p>
      {names.map((name, i) => (
        <label key={i}>
          {i === 0 ? 'Your name' : 'Player ' + (i + 1)}
          <input
            maxLength={22}
            required
            value={name}
            autoComplete="off"
            onChange={(e) => setNames(names.map((n, j) => (i === j ? e.target.value : n)))}
          />
        </label>
      ))}
      <label>
        First dealer
        <select required value={dealer} onChange={(e) => setDealer(e.target.value)}>
          <option value="">Choose a player</option>
          {names.map((name, i) => (
            <option key={i} value={i}>
              {i + 1} · {name.trim() || (i ? 'Player ' + (i + 1) : 'You')}
            </option>
          ))}
        </select>
      </label>
      <button className="button--primary" disabled={!ready}>
        Start Game
      </button>
      <small>4 players · 7 → 1 → 7 · 13 rounds</small>
    </form>
  );
}

type Controls = { m: Match; save: (match: Match) => void };

function Edit({ m, save, close }: Controls & { close: () => void }) {
  const { totals } = table(m);
  const [round, setRound] = useState(m.round);
  const [scores, setScores] = useState(totals.map(String));
  const changed = round !== m.round;
  return (
    <AccessibleDialog open titleId="edit-live" className="live-dialog" onClose={close}>
      <h2 id="edit-live">Edit round & scores</h2>
      <form
        className="live-setup"
        onSubmit={(e) => {
          e.preventDefault();
          save(
            editMatch(
              m,
              round,
              scores.map((v, i) => Number(v) - (changed ? 0 : totals[i] - m.scores[i])),
            ),
          );
          close();
        }}
      >
        <label>
          Round
          <select value={round} onChange={(e) => setRound(Number(e.target.value))}>
            {SEVEN_HANDS.map((size, i) => (
              <option key={i} value={i + 1}>
                {i + 1} · {size} {size === 1 ? 'card' : 'cards'}
              </option>
            ))}
          </select>
        </label>
        {changed && (
          <p role="alert">
            Changing rounds clears the current deal and any later rounds. Enter scores as of the
            start of round {round}.
          </p>
        )}
        {m.names.map((name, i) => (
          <label key={i}>
            {name} score
            <input
              type="number"
              required
              step="1"
              min="-999999"
              max="999999"
              value={scores[i]}
              onChange={(e) => setScores(scores.map((s, j) => (i === j ? e.target.value : s)))}
            />
          </label>
        ))}
        <div className="live-actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="button--primary">{changed ? 'Change round' : 'Save scores'}</button>
        </div>
      </form>
    </AccessibleDialog>
  );
}

function Advisor({ m }: { m: Match }) {
  const t = table(m);
  const [guess, setGuess] = useState<Match>();
  const advice = useMemo(() => {
    try {
      return advise(m, guess === m);
    } catch {
      return 'error';
    }
  }, [m, guess]);
  if (t.complete) return null;
  const waiting = m.playing && t.trick.length > (4 - t.leader) % 4;
  const prompt = m.playing
    ? t.turn !== 0
      ? 'Record the plays before your turn.'
      : 'Fill in the missing bids.'
    : m.hand.length < t.size
      ? 'Show your hand or add the missing cards.'
      : m.up === null
        ? 'Show the face-up card or enter it manually.'
        : 'Enter the dealer’s trump choice.';
  if (waiting) return null;
  return (
    <section className="live-advice" aria-live="polite">
      <span>✦ {advisorName}</span>
      {advice === 'error' ? (
        <p>Couldn’t evaluate this position. Check the cards and bids.</p>
      ) : advice ? (
        <>
          <strong>
            {advice.phase === 'trump'
              ? 'Choose ' + suitName(SUITS[advice.choice])
              : advice.phase === 'bid'
                ? 'Bid ' + advice.choice
                : 'Play ' + cardName(face(advice.choice))}
          </strong>
          {!!advice.assumptions.length && (
            <small>
              Best guess. Estimated {advice.assumptions.join(', ')}. Check the move against the
              actual cards.
            </small>
          )}
        </>
      ) : (
        <>
          <p>{prompt}</p>
          {(!!t.remaining.length || m.up !== null) && (
            <button onClick={() => setGuess(m)}>Give it your best shot</button>
          )}
        </>
      )}
    </section>
  );
}

function Scores({ m, save }: Controls) {
  const t = table(m);
  return (
    <section className="live-panel">
      <h2>{!m.playing && t.ready ? 'Enter actual bids' : 'Score sheet'}</h2>
      <table>
        <thead>
          <tr>
            <th>Player</th>
            <th>Bid</th>
            <th>Won</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          {m.names.map((n, i) => (
            <tr key={i}>
              <th>
                {n}
                {i === 0 && ' (you)'}
              </th>
              <td>
                <select
                  aria-label={n + ' bid'}
                  value={m.bids[i] ?? ''}
                  onChange={(e) =>
                    save({
                      ...m,
                      bids: m.bids.map((b, j) =>
                        i === j ? (e.target.value === '' ? null : Number(e.target.value)) : b,
                      ),
                    })
                  }
                >
                  <option value="">–</option>
                  {Array.from({ length: t.size + 1 }, (_, v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </td>
              <td>{t.won[i]}</td>
              <td>{t.totals[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {t.missingBids && <small>Enter missing bids to score this round.</small>}
      {!m.playing && t.ready && (
        <button className="button--primary" onClick={() => save({ ...m, playing: true })}>
          {t.missingBids ? 'Track plays with missing bids' : 'Start trick 1'}
        </button>
      )}
      {!!m.results.length && (
        <details>
          <summary>Past rounds</summary>
          <table>
            <thead>
              <tr>
                <th>Round</th>
                {m.names.map((n, i) => (
                  <th key={i}>{n}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {m.results.map((r) => (
                <tr key={r.round}>
                  <th>{r.round}</th>
                  {r.scores.map((s, i) => (
                    <td key={i}>{s + scoreRound(r.bids[i], r.won[i])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}

function Tracker({ m, save, reset }: Controls & { reset: () => void }) {
  const t = table(m);
  const [edit, setEdit] = useState(false);
  const [input, setInput] = useState<{ target: Target; camera: boolean }>();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [m.round, m.playing, t.complete]);
  const finished = t.complete && !t.missingBids && m.round === SEVEN_HANDS.length;
  const inputButtons = (target: Target) => (
    <div className="live-actions">
      <button className="button--primary" onClick={() => setInput({ target, camera: true })}>
        Scan {target === 'play' ? 'table' : target === 'hand' ? 'hand' : 'face-up card'}
      </button>
      <button onClick={() => setInput({ target, camera: false })}>Enter manually</button>
    </div>
  );
  return (
    <>
      <header className="live-status">
        <div>
          <h2>Round {m.round} of 13</h2>
          {t.size} {t.size === 1 ? 'card' : 'cards'} · {m.names[t.dealer]} deals
        </div>
        <button onClick={() => setEdit(true)}>Edit round & scores</button>
      </header>
      <Advisor m={m} />
      {m.playing && (
        <section className="live-panel">
          {t.complete ? (
            <h2>{finished ? 'Game over' : 'Round complete'}</h2>
          ) : (
            <h2>
              Trick {t.history.length + 1} ·{' '}
              {t.turn === 0 ? 'Your turn' : m.names[t.turn] + ' to play'}
            </h2>
          )}
          {finished && (
            <p>
              Winner · {m.names.filter((_, i) => t.totals[i] === Math.max(...t.totals)).join(' & ')}
            </p>
          )}
          {!t.trick.length && !!t.history.length && (
            <p>
              {m.names[t.leader]} won trick {t.history.length}.
            </p>
          )}
          {!!t.trick.length && (
            <div className="live-chips">
              {t.trick.map((code, i) => (
                <div key={i}>
                  {m.names[(t.leader + i) % 4]} <Label code={code} />
                </div>
              ))}
            </div>
          )}
          {!t.complete && inputButtons('play')}
          {m.plays.length ? (
            <button onClick={() => save({ ...m, plays: m.plays.slice(0, -1) })}>
              Undo last play
            </button>
          ) : (
            <button onClick={() => save({ ...m, playing: false })}>Back to deal</button>
          )}
          {!!t.history.length && (
            <details>
              <summary>Completed tricks</summary>
              {t.history.map((trick, i) => (
                <div key={i} className="live-chips">
                  <b>{i + 1}</b>
                  {trick.cards.map((c, j) => (
                    <div key={j}>
                      {m.names[(trick.leader + j) % 4]} <Label code={c} />
                    </div>
                  ))}
                </div>
              ))}
            </details>
          )}
        </section>
      )}
      {!t.complete && (
        <section className="live-panel">
          <h2>
            Your hand · {t.remaining.length}/{t.size}
          </h2>
          {!!t.remaining.length && (
            <div className="live-chips">
              {t.remaining.map((c, i) =>
                m.playing ? (
                  <button
                    key={i}
                    disabled={t.turn !== 0 || !t.options.includes(c)}
                    aria-label={'Play ' + cardName(face(c))}
                    onClick={() => save(addCard(m, 'play', c)!)}
                  >
                    <Label code={c} />
                  </button>
                ) : (
                  <button
                    key={i}
                    aria-label={'Remove ' + cardName(face(c))}
                    onClick={() => save({ ...m, hand: m.hand.filter((_, j) => i !== j) })}
                  >
                    <Label code={c} /> ×
                  </button>
                ),
              )}
            </div>
          )}
          {!m.playing && m.hand.length < t.size && inputButtons('hand')}
          {m.playing && t.turn === 0 && <small>Tap the card you actually play.</small>}
          <hr />
          <div className="live-chips">
            <h2>Face-up</h2>
            {m.up !== null && (
              <>
                <Label code={m.up} />
                {m.trump !== null && (
                  <span>{m.trump === -1 ? 'No trump' : suitName(SUITS[m.trump]) + ' trump'}</span>
                )}
                {!m.playing && <button onClick={() => save(setUpCard(m, null))}>Change</button>}
              </>
            )}
          </div>
          {m.up === null && inputButtons('up')}
          {!m.playing && m.up === W && (
            <>
              <p>{m.names[t.dealer]} chooses trump. Record the suit called.</p>
              <div className="live-suits">
                {SUITS.map((s, i) => (
                  <button
                    key={s}
                    aria-label={suitName(s)}
                    data-suit={s}
                    aria-pressed={m.trump === i}
                    onClick={() => save({ ...m, trump: i })}
                  >
                    {suitSymbol(s)}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      )}
      <Scores m={m} save={save} />
      {t.complete && !finished && (
        <button
          className="button--primary"
          disabled={t.missingBids}
          onClick={() => save(finishRound(m))}
        >
          Next round
        </button>
      )}
      <button
        className="button--secondary"
        onClick={() => {
          if (window.confirm('Clear this live match and its scores?')) reset();
        }}
      >
        New live game
      </button>
      {edit && <Edit m={m} save={save} close={() => setEdit(false)} />}
      {input && (
        <CardInput
          {...input}
          match={m}
          cancel={() => setInput(undefined)}
          confirm={(next) => {
            save(next);
            setInput(undefined);
          }}
        />
      )}
    </>
  );
}

export default function LiveAssistant() {
  useEffect(() => closeScanner, []);
  const [match, setMatch] = useState(restore);
  const [warning, setWarning] = useState(false);
  useEffect(() => {
    try {
      if (match) localStorage.setItem(key, JSON.stringify(match));
      else localStorage.removeItem(key);
      setWarning(false);
    } catch {
      setWarning(true);
    }
  }, [match]);
  return (
    <main className="live" aria-labelledby="live-title">
      <h1 id="live-title">Live AI Assistant</h1>
      {warning && (
        <p role="alert">This browser can’t save your live match. Keep this screen open.</p>
      )}
      {match ? (
        <Tracker m={match} save={setMatch} reset={() => setMatch(null)} />
      ) : (
        <Setup start={setMatch} />
      )}
      <small>{advisorName} runs on your device. Only the game record is saved in this browser.</small>
    </main>
  );
}
