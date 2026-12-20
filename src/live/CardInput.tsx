import { useEffect, useRef, useState } from 'react';
import { J, W, suit } from '../ai/engine/rules';
import { cardName, suitName, suitSymbol } from '../components/PlayingCard';
import { AccessibleDialog } from '../components/AccessibleDialog';
import { SUITS } from '../game/types';
import { addCard, face, ranks, table, type Match, type Target } from './game';
import type { Detection } from './vision';
import { scan, cancelScan } from './scanner';

export function Label({ code }: { code: number }) {
  return (
    <span className="live-card" data-suit={SUITS[suit(code)]} aria-label={cardName(face(code))}>
      {code === W
        ? 'Wizard'
        : code === J
          ? 'Jester'
          : ranks[code % 13] + suitSymbol(SUITS[suit(code)])}
    </span>
  );
}

interface Shot {
  image: HTMLCanvasElement;
  found: Detection[];
  unavailable?: boolean;
}

function Camera({ review }: { review: (shot: Shot) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [reading, setReading] = useState(false);
  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    const preview = video.current!;
    let active = true;
    let stream: MediaStream | undefined;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (!active) return stop();
        preview.srcObject = stream;
        await preview.play();
      } catch {
        stop();
        if (active)
          setError('Camera unavailable. Check camera access and HTTPS, or enter cards manually.');
      }
    };
    function pause() {
      if (!document.hidden) return;
      active = false;
      stop();
      setReady(false);
      setError('Camera paused. Reopen the scanner or enter cards manually.');
    }
    document.addEventListener('visibilitychange', pause);
    void start();
    return () => {
      closed.current = true;
      cancelScan();
      document.removeEventListener('visibilitychange', pause);
      active = false;
      stop();
      preview.srcObject = null;
    };
  }, []);

  async function capture() {
    const v = video.current!;
    if (reading) return;
    if (!v.videoWidth || v.readyState < 2) {
      setError('Waiting for a clear frame. Try Capture again.');
      return;
    }
    try {
      const scale = Math.min(1, 1800 / Math.max(v.videoWidth, v.videoHeight));
      const image = document.createElement('canvas');
      image.width = Math.round(v.videoWidth * scale);
      image.height = Math.round(v.videoHeight * scale);
      const ctx = image.getContext('2d')!;
      ctx.drawImage(v, 0, 0, image.width, image.height);
      const pixels = ctx.getImageData(0, 0, image.width, image.height);
      (v.srcObject as MediaStream)?.getTracks().forEach((track) => track.stop());
      setReading(true);
      setError('');
      let found: Detection[];
      try {
        found = await scan(pixels);
      } catch {
        if (!closed.current) review({ image, found: [], unavailable: true });
        return;
      }
      if (closed.current) return;
      review({ image, found });
    } catch {
      setReading(false);
      setError('Couldn’t read that frame. Reopen the scanner or enter cards manually.');
    }
  }
  return (
    <>
      <p>
        Fan your hand or lay the cards flat. Show one clear corner per card with the rank and suit,
        blue W or joined JE. Fill the frame and hold still.
      </p>
      {error && <p role="alert">{error}</p>}
      <video
        hidden={reading}
        ref={video}
        playsInline
        muted
        autoPlay
        onPlaying={() => setReady(true)}
      />
      {reading && (
        <p role="status">Reading cards on this device… The first scan downloads the reader.</p>
      )}
      <button className="button--primary" disabled={!ready || reading} onClick={capture}>
        Capture
      </button>
      <small>Images stay on this device. Tap each Wizard and Jester to confirm it.</small>
    </>
  );
}

function ManualPicker({ options, pick }: { options: number[]; pick: (card: number) => void }) {
  const [selected, setSelected] = useState(0);
  return (
    <div className="live-picker">
      <div className="live-suits">
        {SUITS.map((s, i) => (
          <button
            key={s}
            data-suit={s}
            aria-label={suitName(s)}
            aria-pressed={i === selected}
            onClick={() => setSelected(i)}
          >
            {suitSymbol(s)}
          </button>
        ))}
      </div>
      <div className="live-ranks">
        {ranks.map((r, i) => {
          const code = 13 * selected + i;
          return (
            <button
              key={r}
              disabled={!options.includes(code)}
              data-suit={SUITS[selected]}
              aria-label={cardName(face(code))}
              onClick={() => pick(code)}
            >
              {r}
            </button>
          );
        })}
      </div>
      <div className="live-actions">
        {[W, J].map((c) => (
          <button key={c} disabled={!options.includes(c)} onClick={() => pick(c)}>
            {cardName(face(c))}
          </button>
        ))}
      </div>
    </div>
  );
}

interface Selection {
  code: number;
  index?: number;
}
interface InputProps {
  match: Match;
  target: Target;
  camera: boolean;
  cancel: () => void;
  confirm: (match: Match) => void;
}

export function CardInput({ match, target, camera, cancel, confirm }: InputProps) {
  const [scanning, setScanning] = useState(camera);
  const [shot, setShot] = useState<Shot>();
  const [selected, setSelected] = useState<Selection[]>([]);
  const [error, setError] = useState('');
  const [manual, setManual] = useState(!camera);
  const preview = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!shot || !preview.current) return;
    preview.current.width = shot.image.width;
    preview.current.height = shot.image.height;
    const ctx = preview.current.getContext('2d')!;
    ctx.drawImage(shot.image, 0, 0);
    // Keep numbered markers separate on tightly fanned hands.
    let size = shot.image.width / 26;
    for (let i = 0; i < shot.found.length; i++) {
      const a = shot.found[i];
      for (const b of shot.found.slice(0, i)) {
        const gap = Math.hypot((a.x - b.x) * shot.image.width, (a.y - b.y) * shot.image.height);
        size = Math.min(size, gap / 1.7);
      }
    }
    size = Math.max(14, size);
    ctx.font = 'bold ' + size + 'px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    shot.found.forEach(({ x, y }, i) => {
      const left = Math.max(size, Math.min(shot.image.width - size, x * shot.image.width));
      const top = Math.max(size, y * shot.image.height - size * 1.4);
      ctx.fillStyle = '#123d34';
      ctx.strokeStyle = '#f0cb72';
      ctx.lineWidth = size / 12;
      ctx.beginPath();
      ctx.arc(left, top, size * 0.75, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff4d8';
      ctx.fillText(String(i + 1), left, top);
    });
  }, [shot]);
  const t = table(match);
  const limit =
    target === 'hand' ? t.size - match.hand.length : target === 'up' ? 1 : 4 - t.trick.length;
  const draft = selected.reduce((m, c) => addCard(m, target, c.code)!, match);
  const next = table(draft);
  const full = selected.length === limit;
  const title = target === 'hand' ? 'Your hand' : target === 'up' ? 'Face-up card' : 'Table plays';
  function pick(c: Selection) {
    if (!addCard(draft, target, c.code)) {
      setError(
        target === 'play' && next.turn === 0
          ? 'Choose a legal card from your hand.'
          : 'That card is already accounted for. Check the suit or enter the card manually.',
      );
      return;
    }
    setSelected([...selected, c]);
    setError('');
  }
  function review(result: Shot) {
    setScanning(false);
    setShot(result);
    setManual(!result.found.length || (target === 'hand' && result.found.length < limit));
    // Leave low-confidence reads unchecked. Plays always require explicit order.
    if (target !== 'play' && result.found.length === limit) {
      const all = result.found
        .map(({ code, uncertain }, index) => ({ code, index, uncertain }))
        .filter((d) => !d.uncertain);
      if (all.reduce<Match | null>((m, c) => m && addCard(m, target, c.code), match))
        setSelected(all);
    }
  }
  const prompt =
    target === 'play'
      ? 'Next play · ' + match.names[next.turn]
      : target === 'hand'
        ? 'Choose your cards'
        : 'Choose the face-up card';
  return (
    <AccessibleDialog open titleId="scan-title" className="live-dialog" onClose={cancel}>
      <header>
        <h2 id="scan-title">{title}</h2>
        <button onClick={cancel}>Cancel</button>
      </header>
      {scanning ? (
        <>
          <Camera review={review} />
          <button
            onClick={() => {
              setScanning(false);
              setManual(true);
            }}
          >
            Enter manually
          </button>
        </>
      ) : (
        <>
          {shot && (
            <>
              <canvas ref={preview} aria-label="Captured cards" />
              <p>
                {shot.unavailable
                  ? 'Card reader unavailable. Check your connection, retake the photo or enter cards below.'
                  : !shot.found.length
                    ? 'No clear cards. Move closer, reduce glare or enter them below.'
                    : target === 'play'
                      ? 'Tap only new cards in play order. Skip cards already recorded.'
                      : target === 'hand' && shot.found.length < limit
                        ? 'Some cards may be missing. Tap the correct detections and add the rest manually.'
                        : 'Check the cards. Tap to select or remove a detection.'}
              </p>
              {shot.found.some((d) => d.uncertain) && (
                <p>
                  Check each card marked ? before selecting it. Wizards and Jesters are estimates.
                </p>
              )}
              <div className="live-chips">
                {shot.found.map(({ code, uncertain }, index) => {
                  const position = selected.findIndex((c) => c.index === index);
                  return (
                    <button
                      key={index}
                      aria-pressed={position >= 0}
                      disabled={target === 'play' ? full || position >= 0 : full && position < 0}
                      onClick={() => {
                        if (position < 0) pick({ code, index });
                        else {
                          setSelected(selected.filter((c) => c.index !== index));
                          setError('');
                        }
                      }}
                    >
                      {position >= 0 && '✓ '}
                      {index + 1}.{uncertain && ' ? '}
                      <Label code={code} />
                    </button>
                  );
                })}
              </div>
            </>
          )}
          <strong aria-live="polite">
            {full ? 'Ready to confirm' : prompt} · {selected.length}/{limit}
          </strong>
          <div className="live-chips">
            {selected.map(({ code }, i) => (
              <Label key={i} code={code} />
            ))}
            {!!selected.length && (
              <button
                onClick={() => {
                  setSelected(selected.slice(0, -1));
                  setError('');
                }}
              >
                Undo
              </button>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          {!full &&
            (target === 'play' && next.turn === 0 ? (
              <div className="live-chips">
                {next.options.map((code, i) => (
                  <button key={i} onClick={() => pick({ code })}>
                    <Label code={code} />
                  </button>
                ))}
              </div>
            ) : manual ? (
              <ManualPicker options={next.options} pick={(code) => pick({ code })} />
            ) : (
              <button onClick={() => setManual(true)}>Add manually</button>
            ))}
          <div className="live-actions">
            {shot && (
              <button
                onClick={() => {
                  setShot(undefined);
                  setSelected([]);
                  setScanning(true);
                  setError('');
                }}
              >
                Retake
              </button>
            )}
            <button
              className="button--primary"
              disabled={!selected.length}
              onClick={() => confirm(draft)}
            >
              Confirm {selected.length || ''}
            </button>
          </div>
        </>
      )}
    </AccessibleDialog>
  );
}
