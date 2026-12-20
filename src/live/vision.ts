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
function components(mask: Mask, maxHeight = mask.height * 0.46): Box[] {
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
      bh < maxHeight &&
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
  return { bits, size: y1 - y0 + 1, aspect: (x1 - x0 + 1) / (y1 - y0 + 1) };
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

// The blue marks have slab serifs and a joined JE. Font rendering alone
// misses both. Model the strokes in units of one 34-pixel-high index.
function blueTemplates(): Template[] {
  const ctx = new OffscreenCanvas(40, 34).getContext('2d', { willReadFrequently: true })!;
  const bank: Template[] = [];
  function add(code: number, w: number) {
    const { data } = ctx.getImageData(0, 0, w, 34);
    const ink = new Uint8Array(w * 34);
    for (let i = 0; i < ink.length; i++) ink[i] = +(data[4 * i + 3] >= 105);
    const shape = sample({ width: w, height: 34, data: ink }, { x: 0, y: 0, w, h: 34 });
    bank.push({ code, ...shape });
  }
  ctx.lineWidth = 4;
  ctx.stroke(
    new Path2D('M0 2H11 M14 2H25 M28 2H39 M5 2L12 32L19.5 2L27 32L34 2 M8 32H16 M23 32H31'),
  );
  // The next card in a fan can cover the right serif.
  for (const w of [30, 32, 34, 36, 39]) add(W, w);
  ctx.clearRect(0, 0, 40, 34);
  ctx.stroke(
    new Path2D('M10 2H31V8 M15 2V26Q15 32 9 32Q2 32 2 25V21 M15 16H25 M24 11V21 M10 32H32V25'),
  );
  add(J, 34);
  return bank;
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

interface Mark {
  code: number;
  x: number;
  y: number;
  size: number;
  angle: number;
  error: number;
}

let logos: Template[];
function blueMarks(image: ImageData): Mark[] {
  logos ??= blueTemplates();
  const { width: w, height: h, data } = image;
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < ink.length; i++) {
    const b = data[4 * i + 2];
    ink[i] = +(b > 55 && b > data[4 * i] + 32 && b > data[4 * i + 1] + 12);
  }
  const mask = { width: w, height: h, data: ink };
  const boxes = components(mask, h)
    .filter((b) => b.h >= 12 && b.w / b.h > 0.6 && b.w / b.h < 1.6)
    .sort((a, b) => b.h - a.h)
    .slice(0, 120);
  const marks: Mark[] = [];
  for (const box of boxes) {
    let best: Mark | undefined;
    // A half turn reverses the normalized bit grid. Try both ends of
    // the card without resampling the source pixels twice.
    for (let step = -12; step < 12; step++) {
      const angle = (step * Math.PI) / 24;
      const shape = sample(mask, box, -angle);
      for (const rotation of [angle, angle + Math.PI]) {
        if (rotation !== angle) shape.bits.reverse();
        const match = closest(shape, logos);
        if (!best || match.error < best.error)
          best = {
            ...match,
            angle: rotation,
            size: shape.size,
            x: center(box),
            y: box.y + box.h / 2,
          };
      }
    }
    if (best && best.error < 0.265) marks.push(best);
  }
  return marks.sort((a, b) => a.error - b.error);
}

// A same-facing row of Wizards represents separate cards. Only join
// opposing marks with the spacing and direction of a card diagonal.
function pairCorners(marks: Mark[]): Mark[] {
  const pairs = [];
  for (let i = 0; i < marks.length; i++) {
    const a = marks[i];
    for (let j = i + 1; j < marks.length; j++) {
      const b = marks[j];
      if (a.code !== b.code || Math.cos(a.angle - b.angle) > -0.9) continue;
      if (Math.min(a.size, b.size) < 0.65 * Math.max(a.size, b.size)) continue;
      const scale = (a.size + b.size) / 2;
      const dx = (b.x - a.x) / scale,
        dy = (b.y - a.y) / scale;
      const angle = Math.atan2(
        Math.sin(a.angle) - Math.sin(b.angle),
        Math.cos(a.angle) - Math.cos(b.angle),
      );
      const across = dx * Math.cos(angle) + dy * Math.sin(angle);
      const down = dy * Math.cos(angle) - dx * Math.sin(angle);
      // Expected separation in units of the printed symbol height.
      const error = Math.hypot(across - (a.code === W ? 5 : 5.6), down - 8.7);
      if (error < 2.5) pairs.push({ i, j, error });
    }
  }
  const used = new Set<number>(),
    hidden = new Set<number>();
  for (const { i, j } of pairs.sort((a, b) => a.error - b.error)) {
    if (used.has(i) || used.has(j)) continue;
    used.add(i);
    used.add(j);
    hidden.add(marks[i].y < marks[j].y ? j : i);
  }
  return marks.filter((_, i) => !hidden.has(i));
}

// Stacky only knows suited cards and can misread the blue JE as a Jack.
// Resolve conflicts at the same corner before pairing or capping duplicates.
export function mergeCards(image: ImageData, ordinary: Detection[]): Detection[] {
  const blue = blueMarks(image);
  const overlaps = (d: Detection, m: Mark) =>
    Math.hypot(d.x * image.width - m.x, d.y * image.height - m.y) < m.size * 0.7;
  const suited = ordinary.filter((d) => !d.uncertain || !blue.some((m) => overlaps(d, m)));
  const marks = blue.filter((m) => !suited.some((d) => overlaps(d, m)));
  return [...suited, ...recognizeSpecials(image, suited, marks)].sort((a, b) => a.x - b.x);
}

// Only propose plain W/J markings outside recognized corners. Check for
// a suit below a plain J to avoid mistaking a jack for a jester.
function recognizeSpecials(image: ImageData, ordinary: Detection[], blue: Mark[]): Detection[] {
  specials ??= templates(['W', 'J']);
  const mask = threshold(image);
  const boxes = components(mask)
    .sort((a, b) => b.h - a.h)
    .slice(0, 500);
  const found: Detection[] = pairCorners(blue).map(({ code, x, y }) => ({
    code,
    x: x / image.width,
    y: y / image.height,
    uncertain: true,
  }));
  for (const box of boxes) {
    if (box.h < 13 || box.w / box.h < 0.35) continue;
    const x = center(box),
      y = box.y + box.h / 2;
    if (
      blue.some((m) => Math.hypot(m.x - x, m.y - y) < m.size * 0.7) ||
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
  }
  // A deck has four of each special. Prefer blue logos to font guesses.
  return [W, J].flatMap((code) => found.filter((d) => d.code === code).slice(0, 4));
}
