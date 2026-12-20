import type { Detection } from './vision';

let worker: Worker | undefined;
let cancel: (() => void) | undefined;

export function closeScanner() {
  cancel?.();
  worker?.terminate();
  worker = undefined;
}

export function scan(image: ImageData): Promise<Detection[]> {
  cancel?.();
  return new Promise((resolve, reject) => {
    worker ??= new Worker(new URL('./reader.worker.ts', import.meta.url), { type: 'module' });
    const active = worker;
    const timer = window.setTimeout(fail, 45000);
    function clear() {
      window.clearTimeout(timer);
      active.onmessage = null;
      active.onerror = null;
      cancel = undefined;
    }
    function fail() {
      clear();
      active.terminate();
      worker = undefined;
      reject(Error('Card reader unavailable'));
    }
    cancel = fail;
    active.onerror = fail;
    active.onmessage = ({ data }) => {
      if (data.error) return fail();
      clear();
      resolve(data.found);
    };
    const base = new URL(import.meta.env.BASE_URL + 'cards-v13/', location.origin).href;
    active.postMessage({ image, base }, [image.data.buffer]);
  });
}

export function cancelScan() {
  cancel?.();
}
