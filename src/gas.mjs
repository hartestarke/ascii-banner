// Hot gas on a grid of cols × rows square cells: fire's flames, and those on
// burning letters. The solver keeps the flow's vorticity and finds the velocity
// from a stream function, so gas is neither made nor lost on the way.
import { clamp, noise, smooth } from "./fields/util.mjs";

const SWEEPS = 18, OVER = 1.8; // of the relaxation, which starts from the step before
const ABREAST = 4; // rows of it that go at once: one call of cell() in relax() for each

/**
 * One sweep of the stream function `psi` towards the spin `w`. A cell wants the new
 * values of the cells left of it and above, so a row alone is one long chain of
 * additions, each waiting for the last. Rows go ABREAST, each a cell behind the one
 * above it: the same numbers, in less than half the time.
 */
function relax(psi, w, C, rows) {
  const cell = (k, up) => {
    const was = psi[k];
    psi[k] = was + OVER * ((psi[k - 1] + psi[k + 1] + psi[k - up] + psi[k + C] + w[k]) / 4 - was);
  };
  const next = C - 1; // from a cell to the one that goes with it in the row below
  for (let j = 1; j < rows - 1; j += ABREAST) {
    const up = j === 1 ? 0 : C, n = Math.min(ABREAST, rows - 1 - j); // the top is open: above it is what is in it
    for (let i = 1; i < C - 2 + n; i++) {
      const k = j * C + i;
      if (n === ABREAST && i >= ABREAST && i < C - 1) {
        cell(k, up);
        cell(k + next, C);
        cell(k + 2 * next, C);
        cell(k + 3 * next, C);
      } else for (let r = 0; r < n; r++) if (i > r && i - r < C - 1) cell(k + r * next, r ? C : up);
    }
  }
}

/**
 * `flux` = what flows up through the floor, summed from the left, in cells per
 * step: Float32Array of cols; the walls let nothing through, the top is open.
 * → { heat, spin, u, v, pick, step }: heat and spin are the arrays of now and may
 * be written to between steps; u, v = the velocity, right and up, in cells per
 * step; pick(f, x, y) = an array's value between its cells.
 */
export function gas(cols, rows, flux) {
  const C = cols, N = cols * rows;
  let w = new Float32Array(N), heat = new Float32Array(N), w2 = new Float32Array(N), heat2 = new Float32Array(N);
  const psi = new Float32Array(N), u = new Float32Array(N), v = new Float32Array(N);
  for (let j = 0; j < rows; j++) psi[j * C + C - 1] = flux[C - 1];
  psi.set(flux, N - C);

  const pick = (f, x, y) => {
    x = x < 0 ? 0 : x > C - 1.001 ? C - 1.001 : x;
    y = y < 0 ? 0 : y > rows - 1.001 ? rows - 1.001 : y;
    const i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * C + i;
    return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + C] * (1 - a) + f[k + C + 1] * a) * b;
  };

  /**
   * `lift` = how hard heat pulls the gas up, `gust` and `eddy` = strength and size of
   * stray eddies in it, `at` = their place in time, `seed` theirs; `drag` = the share
   * of the spin that is left, cool(i, spin) = the heat lost in column i.
   */
  function step({ lift, gust, eddy, at, seed, drag, cool }) {
    for (let j = 1; j < rows - 1; j++)
      for (let i = 1; i < C - 1; i++) {
        const k = j * C + i;
        w[k] -= lift * (heat[k + 1] - heat[k - 1]);
        if (heat[k] > 0.05) w[k] += gust * (noise(i / eddy, j / eddy + at, seed) - 0.5) * heat[k];
      }
    for (let sweep = 0; sweep < SWEEPS; sweep++) relax(psi, w, C, rows);
    for (let j = 1; j < rows - 1; j++)
      for (let i = 1, k = j * C + 1; i < C - 1; i++, k++) {
        u[k] = (psi[k + C] - (j === 1 ? psi[k] : psi[k - C])) / 2;
        v[k] = (psi[k - 1] - psi[k + 1]) / 2;
      }
    u.copyWithin(0, C, 2 * C);
    v.copyWithin(0, C, 2 * C);
    v.copyWithin(N - C, N - 2 * C, N - C);
    for (let j = 0, k = 0; j < rows; j++)
      for (let i = 0; i < C; i++, k++) {
        const x = i - u[k], y = j - v[k];
        w2[k] = pick(w, x, y) * drag;
        heat2[k] = Math.max(0, pick(heat, x, y) - cool(i, w2[k]));
      }
    [w, w2, heat, heat2] = [w2, w, heat2, heat];
  }

  return { get heat() { return heat; }, get spin() { return w; }, u, v, pick, step };
}

/** Light of gas of heat `v` whose heat changes by `edge` across it: it burns where it meets the air, so a flame is brightest along its front, dark over the fuel, dim where it has cooled. */
export const glow = (v, edge) => clamp(0.16 * smooth(0.03, 0.08, v) + 0.34 * smooth(0.15, 0.35, v) + 0.47 * smooth(0.42, 0.7, v) - 0.7 * smooth(0.78, 0.98, v) + 0.6 * edge * Math.min(1, 2.5 * v));
