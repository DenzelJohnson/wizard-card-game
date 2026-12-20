import { J, W } from '../ai/engine/rules';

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
  uncertain: boolean;
  confidence?: number;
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
  const canvas = new OffscreenCanvas(120, 92);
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
    if (ratio < 0.6 || ratio > 1.55) continue;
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

let specials: Template[];
const center = (b: Box) => b.x + b.w / 2;

// Stacky reads the 52 ordinary cards. Only propose isolated W/J markings
// outside those corners. Never silently turn a suited jack into a jester.
export function recognizeSpecials(image: ImageData, ordinary: Detection[]): Detection[] {
  specials ??= templates(['W', 'J']);
  const mask = threshold(image);
  const boxes = components(mask)
    .sort((a, b) => b.h - a.h)
    .slice(0, 500);
  const found: Detection[] = [];
  for (const box of boxes) {
    if (box.h < 13 || box.w / box.h < 0.35) continue;
    const x = center(box),
      y = box.y + box.h / 2;
    if (
      ordinary.some(
        (c) =>
          Math.abs(c.x * image.width - x) < box.h && Math.abs(c.y * image.height - y) < box.h * 1.5,
      )
    )
      continue;
    let best = closest(sample(mask, box), specials);
    if (best.error > 0.1)
      for (const tilt of [-0.32, -0.17, -0.08, 0.08, 0.17, 0.32]) {
        const candidate = closest(sample(mask, box, tilt), specials);
        if (candidate.error < best.error) best = candidate;
      }
    if (best.error > 0.15) continue;
    if (
      best.code === 1 &&
      boxes.some(
        (pip) =>
          pip.y > box.y + box.h * 0.7 &&
          pip.y < box.y + box.h * 2.25 &&
          Math.abs(center(pip) - x) < box.h * 0.8 &&
          pip.h > box.h * 0.36 &&
          pip.h < box.h * 1.6,
      )
    )
      continue;
    found.push({
      x: x / image.width,
      y: y / image.height,
      code: best.code === 0 ? W : J,
      uncertain: true,
    });
    if (found.length === 8) break;
  }
  return found;
}
