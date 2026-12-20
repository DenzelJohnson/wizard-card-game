import { recognizeSpecials } from './vision';
import { loadReader } from './stacky';

// A single worker per live session keeps the three networks warm between tricks.
let reader: ReturnType<typeof loadReader> | undefined;
self.onmessage = async ({ data }: MessageEvent<{ image: ImageData; base: string }>) => {
  try {
    reader ??= loadReader(data.base);
    const run = await reader;
    const cards = await run(data.image);
    const specials = recognizeSpecials(data.image, cards);
    self.postMessage({ found: [...cards, ...specials].sort((a, b) => a.x - b.x) });
  } catch {
    self.postMessage({ error: true });
  }
};
