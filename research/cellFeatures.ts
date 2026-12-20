// Integer summaries for a fast rollout policy. The predictor receives only
// the acting seat's current cards and public information from this trick.
import { J, W, suit } from '../src/ai/engine/rules.ts';

export type Row = Int16Array;
export const BID_WIDTH = 19;
export const PLAY_WIDTH = 35;

export function bidRow(x: Row, hand: number[], trump: number, position: number) {
  x.fill(0);
  x[0] = hand.length;
  x[1] = position;
  x[2] = +(trump < 0);
  x[3] = 13;
  for (const c of hand) {
    if (c === W) x[4]++;
    else if (c === J) x[5]++;
    else {
      const s = suit(c),
        r = c % 13;
      if (s === trump) {
        x[3] = Math.min(x[3], r);
        x[6]++;
        x[7] += r;
        x[8] = Math.max(x[8], r + 1);
        x[9] += +(r >= 10);
      } else {
        x[10] += +(r === 12);
        x[11] += +(r === 11);
        x[12] += +(r >= 9);
        x[13] += r;
        x[14] = Math.max(x[14], r + 1);
        x[15 + s]++;
      }
    }
  }
  x[15] = Math.max(x[15], x[16], x[17], x[18]);
  x[16] = x[4] + x[6];
  x[17] = 20 * x[4] + 8 * x[6] + x[7] + 6 * x[10] + 3 * x[11] + x[12];
  x[18] = x[7] + 8 * x[6];
}

// The best card on the table so far, with -1 for an empty table.
export function beats(c: number, top: number, trump: number) {
  if (top === W) return false;
  if (c === W || top < 0) return true;
  if (c === J) return false;
  return top === J || (suit(c) === suit(top) ? c > top : suit(c) === trump);
}

function describe(x: Row, start: number, c: number, hand: number[], trump: number, top: number) {
  const s = suit(c);
  let count = 0,
    high = 0;
  for (const b of hand)
    if (suit(b) === s) {
      count++;
      high += +(b > c);
    }
  x[start] = c >= J ? (c === W ? 26 : -1) : (c % 13) + 13 * +(s === trump);
  x[start + 1] = +beats(c, top, trump);
  x[start + 2] = count;
  x[start + 3] = high;
  x[start + 4] = +(top >= 0 && suit(top) === s);
  x[start + 5] = +(s === trump);
  x[start + 6] = c >= J ? -1 : c % 13;
  x[start + 7] = +(c === W);
  x[start + 8] = +(c === J);
}

// Compare two legal cards in ascending card order, independent of input order.
export function playRow(
  x: Row,
  hand: number[],
  trump: number,
  position: number,
  top: number,
  need: number,
  chasing: number,
  remaining: number,
  a: number,
  b: number,
) {
  let w = 0,
    j = 0,
    t = 0,
    aces = 0;
  for (const c of hand) {
    if (c === W) w++;
    else if (c === J) j++;
    else if (suit(c) === trump) t++;
    else if (c % 13 === 12) aces++;
  }
  x[0] = hand.length;
  x[1] = position;
  x[2] = need;
  x[3] = hand.length - need;
  x[4] = w;
  x[5] = j;
  x[6] = t;
  x[7] = aces;
  x[8] = need - w;
  x[9] = need - w - t;
  x[10] = chasing;
  x[11] = remaining;
  x[12] = +(trump < 0);
  x[13] = +(top === W);
  x[14] = +(top >= 0 && suit(top) === trump);
  x[15] = top < 0 || top >= J ? -1 : top % 13;
  x[16] = +(suit(a) === suit(b));
  describe(x, 17, a, hand, trump, top);
  describe(x, 26, b, hand, trump, top);
}
