/** Bayer matrix of size n, a power of two: ranks 0..n²-1, rows first, spread so that any share of them lies evenly over the tile. */
export function bayer(n) {
  let m = [[0]];
  while (m.length < n) {
    const s = m.length;
    m = Array.from({ length: 2 * s }, (_, y) =>
      Array.from({ length: 2 * s }, (_, x) => 4 * m[y % s][x % s] + [0, 2, 3, 1][(y >= s) * 2 + (x >= s)]));
  }
  return m;
}
/** The same as thresholds in [0, 1). */
export const bayerThresholds = (n) => bayer(n).map((r) => r.map((v) => v / (n * n)));
