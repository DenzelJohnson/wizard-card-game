// Browser adaptation of StackyKit's Engine.kt (MIT, Tristan, 2026).
// See public/cards-v13/StackyKit-LICENSE.txt and tools/pack-card-models.py.
import { InferenceSession, Tensor, env } from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import type { Detection } from './vision';

env.wasm.numThreads = 1;
env.wasm.wasmPaths = { wasm: new URL(wasm, import.meta.url).href };

const size = 576;
const edge = 96;
type Box = { left: number; top: number; width: number; height: number; score: number };

export async function loadReader(base: string) {
  const files = await Promise.all(
    ['detector', 'reader', 'check'].map(async (name) => {
      const response = await fetch(base + name + '.onnx');
      if (!response.ok) throw Error('Model unavailable');
      return response.arrayBuffer();
    }),
  );
  const sessions: InferenceSession[] = [];
  for (const file of files)
    sessions.push(await InferenceSession.create(file, { executionProviders: ['wasm'] }));
  const [detector, reader, check] = sessions;
  return async (image: ImageData) => {
    const canvas = new OffscreenCanvas(image.width, image.height);
    canvas.getContext('2d')!.putImageData(image, 0, 0);
    const boxes = await detect(canvas, detector);
    const found: Detection[] = [];
    // Bound activation memory on phones even when both ends of a hand are visible.
    for (let i = 0; i < boxes.length; i += 8) {
      const batch = boxes.slice(i, i + 8);
      const input = new Float32Array(batch.length * 4 * edge * edge).fill(230 / 127.5 - 1);
      batch.forEach((box, j) => crop(canvas, box, input, j));
      const x = new Tensor('float32', input, [batch.length, 4, edge, edge]);
      const { corner } = await check.run({ x });
      const { rank, suit_logits } = await reader.run({ x });
      batch.forEach((b, j) => {
        const quality = Number(corner.data[j]);
        if (quality < 0.5) return;
        const ranks = (rank.data as Float32Array).subarray(j * 13, j * 13 + 13);
        const logits = (suit_logits.data as Float32Array).subarray(j * 4, j * 4 + 4);
        const bestRank = Math.max(...ranks),
          bestSuit = Math.max(...logits);
        const prob = 1 / logits.reduce((sum, n) => sum + Math.exp(n - bestSuit), 0);
        const confidence = Math.min(bestRank, prob);
        if (!(confidence >= 0.7)) return;
        // Stacky starts ranks at ace. The game engine starts at two.
        const code = logits.indexOf(bestSuit) * 13 + ((ranks.indexOf(bestRank) + 12) % 13);
        const result = {
          code,
          x: (b.left + b.width / 2) / image.width,
          y: (b.top + b.height / 2) / image.height,
          confidence,
          uncertain: confidence < 0.85 || quality < 0.75 || b.score < 0.3,
        };
        // Each ordinary card occurs just once even if both corners show.
        const prev = found.findIndex((d) => d.code === code);
        if (prev < 0) found.push(result);
        else if (
          (found[prev].uncertain && !result.uncertain) ||
          (found[prev].uncertain === result.uncertain && confidence > (found[prev].confidence ?? 0))
        )
          found[prev] = result;
      });
      for (const tensor of [x, corner, rank, suit_logits]) tensor.dispose();
    }
    return found.sort((a, b) => a.x - b.x);
  };
}

async function detect(photo: OffscreenCanvas, model: InferenceSession) {
  const plane = size * size;
  const side = Math.max(photo.width, photo.height);
  const ctx = new OffscreenCanvas(size, size).getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    photo,
    0,
    0,
    Math.round((photo.width * size) / side),
    Math.round((photo.height * size) / side),
  );
  const { data } = ctx.getImageData(0, 0, size, size);
  const input = new Float32Array(plane * 3);
  for (let i = 0; i < plane; i++) {
    input[i] = data[i * 4] / 255;
    input[plane + i] = data[i * 4 + 1] / 255;
    input[2 * plane + i] = data[i * 4 + 2] / 255;
  }
  const image = new Tensor('float32', input, [1, 3, size, size]);
  const { peaks, boxes } = await model.run({ image });
  const scores = peaks.data as Float32Array,
    coords = boxes.data as Float32Array;
  const n = scores.length;
  const found: Box[] = [];
  for (let i = 0; i < n; i++) {
    if (scores[i] < 0.15) continue;
    const left = Math.max(0, coords[i] * side),
      top = Math.max(0, coords[n + i] * side);
    const width = Math.min(photo.width, coords[2 * n + i] * side) - left;
    const height = Math.min(photo.height, coords[3 * n + i] * side) - top;
    if (width > 2 && height > 2) found.push({ left, top, width, height, score: scores[i] });
  }
  image.dispose();
  peaks.dispose();
  boxes.dispose();
  return found.sort((a, b) => b.score - a.score).slice(0, 32);
}

// Fit each index into a light square with 8% context. Normalize paper color
// using the median RGB of the brightest fifth, then pack [gray,R,G,B].
function crop(photo: OffscreenCanvas, box: Box, output: Float32Array, index: number) {
  const pad = 0.08 * Math.max(box.width, box.height);
  const left = Math.max(0, Math.floor(box.left - pad)),
    top = Math.max(0, Math.floor(box.top - pad));
  const w = Math.min(photo.width, Math.ceil(box.left + box.width + pad)) - left;
  const h = Math.min(photo.height, Math.ceil(box.top + box.height + pad)) - top;
  const scale = edge / Math.max(w, h);
  const width = Math.max(1, Math.round(w * scale)),
    height = Math.max(1, Math.round(h * scale));
  const ctx = new OffscreenCanvas(width, height).getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, left, top, w, h, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  const sums = new Uint16Array(width * height);
  for (let i = 0; i < sums.length; i++) sums[i] = data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2];
  const cutoff = sums.slice().sort()[Math.floor(0.8 * (sums.length - 1))];
  const white = [0, 1, 2].map((channel) => {
    const values = [];
    for (let i = 0; i < sums.length; i++) if (sums[i] >= cutoff) values.push(data[4 * i + channel]);
    return Math.max(38, values.sort((a, b) => a - b)[values.length >> 1]);
  });
  if (white[0] + white[1] + white[2] <= 306) white.fill(255);
  const plane = edge * edge;
  const offset = index * 4 * plane + ((edge - height) >> 1) * edge + ((edge - width) >> 1);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4,
        dest = offset + y * edge + x;
      const r = Math.min(1, data[i] / white[0]),
        g = Math.min(1, data[i + 1] / white[1]),
        b = Math.min(1, data[i + 2] / white[2]);
      output[dest] = 2 * (0.299 * r + 0.587 * g + 0.114 * b) - 1;
      output[dest + plane] = 2 * r - 1;
      output[dest + plane * 2] = 2 * g - 1;
      output[dest + plane * 3] = 2 * b - 1;
    }
}
