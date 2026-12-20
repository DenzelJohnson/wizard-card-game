export function mix(x) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}
export function key(v) {
  return (
    v.round * 1024 +
    ['trump', 'bid', 'play'].indexOf(v.phase) * 256 +
    v.history.length * 16 +
    v.table.length * 4 +
    v.seat
  );
}
