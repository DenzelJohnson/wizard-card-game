import { useEffect, useRef, useState } from 'react';
import { RulesDialog } from './RulesDialog';

export type Destination = 'home' | 'ai' | 'friends' | 'assistant';

function mobileDevice() {
  return /iPhone|iPod|iPad|Android.*Mobile/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent)) ||
    (navigator.maxTouchPoints > 0 && window.matchMedia?.('(pointer: coarse) and (max-width: 600px)').matches);
}

export function SiteMenu({ navigate }: { navigate: (page: Destination) => void }) {
  const [open, setOpen] = useState(false);
  const [rules, setRules] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: Event) => {
      if (!nav.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const go = (page: Destination) => {
    setOpen(false);
    toggle.current?.focus();
    navigate(page);
  };

  return (
    <>
      <nav ref={nav} className="site-menu" aria-label="Main navigation">
        <button
          ref={toggle}
          type="button"
          className="site-menu__toggle"
          aria-label="Menu"
          aria-expanded={open}
          aria-controls={open ? 'site-links' : undefined}
          onClick={() => setOpen(!open)}
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d={open ? 'M5 5l14 14M19 5 5 19' : 'M3 5h18M3 12h18M3 19h18'} />
          </svg>
        </button>
        {open && (
          <div id="site-links" className="site-menu__links">
            <button type="button" onClick={() => go('home')}>
              Home
            </button>
            <button type="button" onClick={() => go('ai')}>
              Play vs AI
            </button>
            <button type="button" onClick={() => go('friends')}>
              Play vs Friends
            </button>
            {mobileDevice() && (
              <button type="button" onClick={() => go('assistant')}>
                Live AI Assistant
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setRules(true);
              }}
            >
              Read the Rules
            </button>
          </div>
        )}
      </nav>
      <RulesDialog open={rules} onClose={() => setRules(false)} returnFocusRef={toggle} />
    </>
  );
}
