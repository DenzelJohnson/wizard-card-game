import type { RoundFormat } from '../game/types';

export const ROUND_FORMAT_KEY = 'wizard-card-game/solo-round-format';

export function readRoundFormat(): RoundFormat {
  try {
    return window.localStorage.getItem(ROUND_FORMAT_KEY) === 'classic' ? 'classic' : 'seven';
  } catch {
    return 'seven';
  }
}

export function saveRoundFormat(format: RoundFormat): void {
  try {
    window.localStorage.setItem(ROUND_FORMAT_KEY, format);
  } catch {
    // The picker still works when browser storage is unavailable.
  }
}
