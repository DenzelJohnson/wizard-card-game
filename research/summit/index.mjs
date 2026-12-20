import { readFileSync } from 'node:fs';
import { ascent, loadSimulator } from '../ascent/runtime.ts';

let simulator;
export function summit(view, seed, samples = 64) {
  simulator ??= loadSimulator(readFileSync(new URL('./lookahead.wasm', import.meta.url)));
  return ascent(view, seed, samples, 3, simulator);
}

let trained;
export function contract(view, seed, samples = 64) {
  trained ??= loadSimulator(
    readFileSync(new URL('./contract.wasm', import.meta.url)),
    JSON.parse(readFileSync(new URL('../weights/summit.json', import.meta.url), 'utf8')),
  );
  return ascent(view, seed, samples, 3, trained);
}

let defense;
export function rival(view, seed, samples = 64) {
  defense ??= loadSimulator(readFileSync(new URL('./defense.wasm', import.meta.url)));
  return ascent(view, seed, samples, 3, defense);
}

let tree;
export function planner(view, seed, samples = 64) {
  tree ??= loadSimulator(readFileSync(new URL('./tree.wasm', import.meta.url)));
  return ascent(view, seed, samples, 3, tree);
}

let belief;
export function inferred(view, seed, samples = 64) {
  belief ??= loadSimulator(
    readFileSync(new URL('./inference.wasm', import.meta.url)),
    JSON.parse(readFileSync(new URL('../weights/summit-forecast.json', import.meta.url), 'utf8')).bid,
  );
  return ascent(view, seed, samples, 3, belief);
}
