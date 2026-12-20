type Layer = [number[][], number[]];
type Weights = { mean: number[]; scale: number[]; nets: (number[] | number[][])[][][] };

// Mean prediction across the independently initialized networks.
export function predictValue(weights: Weights, features: number[]) {
  const networks = weights.nets;
  if (features.length !== weights.mean.length) throw Error('Unexpected feature count');
  const x = features.map((v, i) =>
    Math.max(-5, Math.min(5, (v - weights.mean[i]) / weights.scale[i])),
  );
  let total = 0;
  for (const layers of networks) {
    let y = x;
    for (let i = 0; i < layers.length; i++) {
      const [w, b] = layers[i] as Layer;
      y = w.map((row, j) => {
        let sum = b[j];
        for (let k = 0; k < row.length; k++) sum += row[k] * y[k];
        return i === layers.length - 1 ? sum : Math.tanh(sum);
      });
    }
    total += y[0];
  }
  return total / networks.length;
}
