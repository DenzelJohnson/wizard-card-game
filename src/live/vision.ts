import { J, W } from '../ai/engine/rules';
import { suitSymbol } from '../components/PlayingCard';
import { SUITS } from '../game/types';
import { ranks } from './game';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Mask {
  data: Uint8Array;
  width: number;
  height: number;
}
export interface Detection {
  code: number;
  x: number;
  y: number;
}
interface Template {
  code: number;
  bits: Uint8Array;
  aspect: number;
}
const width = 18,
  height = 24;

// Local contrast keeps dark ink and red ink under uneven table lighting.
function threshold(image: ImageData): Mask {
  const { width: w, height: h, data } = image;
  const gray = new Uint8Array(w * h);
  const stride = w + 1;
  const sums = new Uint32Array(stride * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      gray[i] = (data[4 * i] + 2 * data[4 * i + 1] + data[4 * i + 2]) / 4;
      row += gray[i];
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + row;
    }
  }
  const radius = Math.max(24, Math.round(Math.max(w, h) / 42));
  for (let y = 0; y < h; y++) {
    const top = Math.max(0, y - radius),
      bottom = Math.min(h, y + radius + 1);
    for (let x = 0; x < w; x++) {
      const left = Math.max(0, x - radius),
        right = Math.min(w, x + radius + 1);
      const sum =
        sums[bottom * stride + right] -
        sums[top * stride + right] -
        sums[bottom * stride + left] +
        sums[top * stride + left];
      const mean = sum / ((bottom - top) * (right - left));
      const i = y * w + x;
      gray[i] = +(gray[i] < mean * 0.81 - 14);
    }
  }
  return { width: w, height: h, data: gray };
}

// Find connected ink components, excluding borders, artwork and camera noise.
function components(mask: Mask): Box[] {
  const { width: w, height: h, data } = mask;
  const seen = data.slice();
  const queue = new Int32Array(w * h);
  const boxes: Box[] = [];
  const min = Math.max(7, Math.max(w, h) / 180);
  for (let i = 0; i < seen.length; i++) {
    if (!seen[i]) continue;
    let left = w,
      right = 0,
      top = h,
      bottom = 0,
      end = 1;
    queue[0] = i;
    seen[i] = 0;
    for (let pos = 0; pos < end; pos++) {
      const index = queue[pos],
        x = index % w,
        y = Math.floor(index / w);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const next = index + dx + dy * w;
          if (seen[next] && x + dx >= 0 && x + dx < w) {
            seen[next] = 0;
            queue[end++] = next;
          }
        }
      }
    }
    const bw = right - left + 1,
      bh = bottom - top + 1,
      density = end / (bw * bh);
    if (
      bh >= min &&
      bh < h * 0.46 &&
      bw >= 3 &&
      bw / bh > 0.16 &&
      bw / bh < 1.9 &&
      density > 0.12 &&
      density < 0.94 &&
      left > 0 &&
      top > 0 &&
      right < w - 1 &&
      bottom < h - 1
    )
      boxes.push({ x: left, y: top, w: bw, h: bh });
  }
  return boxes;
}

function sample(mask: Mask, box: Box, angle = 0) {
  const bits = new Uint8Array(width * height);
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const cx = box.x + box.w / 2,
    cy = box.y + box.h / 2;
  // Locate the tight bounds again after straightening tilted indices.
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (let y = box.y; y < box.y + box.h; y++) {
    for (let x = box.x; x < box.x + box.w; x++) {
      if (!mask.data[y * mask.width + x]) continue;
      const u = (x - cx) * cos - (y - cy) * sin,
        v = (x - cx) * sin + (y - cy) * cos;
      x0 = Math.min(x0, u);
      x1 = Math.max(x1, u);
      y0 = Math.min(y0, v);
      y1 = Math.max(y1, v);
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x0 + ((x + 0.5) * (x1 - x0 + 1)) / width - 0.5,
        v = y0 + ((y + 0.5) * (y1 - y0 + 1)) / height - 0.5;
      const sx = Math.round(cx + u * cos + v * sin),
        sy = Math.round(cy - u * sin + v * cos);
      if (sx >= box.x && sx < box.x + box.w && sy >= box.y && sy < box.y + box.h)
        bits[y * width + x] = mask.data[sy * mask.width + sx];
    }
  }
  return { bits, aspect: (x1 - x0 + 1) / (y1 - y0 + 1) };
}

function templates(symbols: string[]): Template[] {
  const canvas = document.createElement('canvas');
  canvas.width = 120;
  canvas.height = 92;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const samples: Template[] = [];
  for (const font of ['Arial', 'Georgia', 'Times New Roman', 'Verdana', 'Courier New', 'Impact']) {
    for (const weight of [400, 700]) {
      symbols.forEach((symbol, code) => {
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, 120, 92);
        ctx.fillStyle = 'black';
        ctx.font = weight + ' 56px "' + font + '"';
        ctx.textAlign = 'center';
        ctx.fillText(symbol, 60, 66);
        const mask = threshold(ctx.getImageData(0, 0, 120, 92));
        samples.push({ code, ...sample(mask, { x: 0, y: 0, w: 120, h: 92 }) });
      });
    }
  }
  return samples;
}

function closest(shape: ReturnType<typeof sample>, bank: Template[]) {
  let code = -1,
    error = Infinity;
  for (const t of bank) {
    const ratio = shape.aspect / t.aspect;
    if (ratio < 0.48 || ratio > 1.85) continue;
    let diff = 0;
    for (let i = 0; i < t.bits.length; i++) diff += t.bits[i] ^ shape.bits[i];
    const distance = diff / t.bits.length + 0.07 * Math.abs(Math.log(ratio));
    if (distance < error) {
      error = distance;
      code = t.code;
    }
  }
  return { code, error };
}

let letters: Template[], suits: Template[], specials: Template[];
const center = (b: Box) => b.x + b.w / 2;

export function recognize(image: ImageData): Detection[] {
  letters ??= templates([...ranks, 'W']);
  suits ??= templates(SUITS.map(suitSymbol));
  specials ??= letters.filter((t) => t.code === 13 || t.code === 9);
  const mask = threshold(image);
  // Limit work on patterned surfaces. A clear view of seven corners needs
  // fewer than twenty components, even when all the tens are split.
  const boxes = components(mask)
    .sort((a, b) => b.h - a.h)
    .slice(0, 750);
  const candidates: (Detection & { error: number; box: Box; pip?: Box })[] = [];
  // A ten often consists of two separate components. Test their union too.
  const indices = [...boxes];
  for (const a of boxes) {
    if (a.w > 0.83 * a.h) continue;
    for (const b of boxes) {
      if (
        b.x <= a.x + a.w ||
        b.x > a.x + a.w + a.h * 0.36 ||
        Math.abs(b.y - a.y) > 0.23 * a.h ||
        Math.abs(b.h - a.h) > 0.25 * a.h
      )
        continue;
      const y = Math.min(a.y, b.y);
      indices.push({ x: a.x, y, w: b.x + b.w - a.x, h: Math.max(a.y + a.h, b.y + b.h) - y });
    }
  }
  for (const box of indices) {
    const x = center(box),
      y = box.y + box.h / 2;
    const pos = { x: x / image.width, y: y / image.height, box };
    let upright = closest(sample(mask, box), specials);
    if (upright.error > 0.12) {
      for (const tilt of [-0.18, -0.09, 0.09, 0.18]) {
        const adjusted = closest(sample(mask, box, tilt), specials);
        if (adjusted.error < upright.error) upright = adjusted;
      }
    }
    if (upright.error < 0.195)
      candidates.push({ ...pos, code: upright.code === 13 ? W : J, error: upright.error + 0.24 });
    for (const pip of boxes) {
      const gap = pip.y - box.y - box.h,
        dx = center(pip) - x;
      if (
        gap < -0.13 * box.h ||
        gap > 0.85 * box.h ||
        Math.abs(dx) > 0.54 * box.h ||
        pip.h < 0.42 * box.h ||
        pip.h > 1.5 * box.h ||
        pip.w < 0.43 * pip.h
      )
        continue;
      const angle = Math.atan2(dx, pip.y + pip.h / 2 - y);
      const symbol = closest(sample(mask, pip, angle), suits);
      if (symbol.error > 0.2) continue;
      const rank = closest(sample(mask, box, angle), letters);
      if (rank.error > 0.26 || rank.code === 13 || (box.w > 1.48 * box.h && rank.code !== 8))
        continue;
      candidates.push({
        ...pos,
        code: symbol.code * 13 + rank.code,
        pip,
        error: rank.error + symbol.error,
      });
    }
  }
  const used = new Set<Box>();
  const found: Detection[] = [];
  for (const c of candidates.sort((a, b) => a.error - b.error)) {
    if (used.has(c.box) || (c.pip && used.has(c.pip))) continue;
    // A merged ten and its individual digits can compete for the same spot.
    if (
      found.some(
        (d) =>
          Math.abs((d.x - c.x) * image.width) < c.box.w * 0.55 &&
          Math.abs((d.y - c.y) * image.height) < c.box.h * 0.5,
      )
    )
      continue;
    for (const b of boxes) {
      if (
        center(b) >= c.box.x &&
        center(b) <= c.box.x + c.box.w &&
        b.y + b.h / 2 >= c.box.y &&
        b.y + b.h / 2 <= c.box.y + c.box.h
      )
        used.add(b);
    }
    if (c.pip) used.add(c.pip);
    found.push({ x: c.x, y: c.y, code: c.code });
    if (found.length === 20) break;
  }
  return found.sort((a, b) => a.x - b.x);
}
