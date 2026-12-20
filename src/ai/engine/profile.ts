import { SEVEN_HANDS } from '../../game/format.ts';

export interface PublicResult {
  bids: number[];
  won: number[];
}

// One opponent's observable bidding and trick-taking record. Scale by sqrt(n)
// so a single miss carries less evidence than a persistent tendency.
export function profile(results: PublicResult[], seat: number) {
  const row = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < results.length; i++) {
    const n = SEVEN_HANDS[i];
    const b = results[i].bids[seat],
      w = results[i].won[seat],
      off = w - b;
    row[0]++;
    row[1] += Number(off === 0);
    row[2] += Number(off > 0);
    row[3] += Math.max(0, Math.abs(off) - 1);
    row[4] += Number(b === 0);
    row[5] += b - n / 4;
    row[6] += Number(b >= n / 2);
    row[7] += Number(b === 0 && off === 0);
    row[8] += Number(b >= 2 && off === 0);
    row[9] += Number(off === 0 && n >= 5);
    row[10] += Number(off > 0 && b === 0);
    row[11] += Number(b >= 2 && off < 0);
  }
  return row.map((x) => x / Math.sqrt(Math.max(1, results.length)));
}
