// fire: hot gas simulated on a grid as wide as the fire. Flames are not drawn:
// they are what rises, curls and cools. The solver keeps the flow's vorticity
// and finds the velocity from a stream function, so gas is neither made nor
// lost on the way. The film runs on past the loop and its end fades into its
// start.
import { TAU, beside, clamp, dot, frac, mix, noise, perFrame, rnd, smooth } from "./util.mjs";
import { GLYPH_SETS } from "../glyphsets.mjs";

const ROWS_SIM = 64; // cells of the solver in the banner's height
const ASIDE = 26; // cells of still air on either side of the fire
const RATE = 32; // solver steps per second
const WARM = 5; // s it burns before the film starts
const FADE = 0.2; // share of the loop over which the end fades into the start, at most FADE_MAX s
const FADE_MAX = 2;
const BED = 3; // rows of burning fuel
const SLOPE = 27; // cells over which the fire falls off to its sides, at most about half its half
// Per step, in cells: the draught everywhere and the fuel's own speed, how hard
// heat pulls the gas up, stray eddies in it, and how much of an eddy is left.
const DRAUGHT = 1.4, JET = 1.1, LIFT = 0.9, GUST = 0.8, DRAG = 0.85;
const COOL = 0.026, STIR = 0.04; // heat lost per step, and what the strongest eddies add to that
const LOGS = 0.7; // how much the fuel is parted into separate hearths: 0 = one bed
const SWEEPS = 22, OVER = 1.8; // of the relaxation, which starts from the step before
const REACH = 0.7, GLOW = 0.95, FRONT = 2; // cells the edge is felt over; light of the hot gas, and of the flame's front

/** Temperatures of the gas, [0, 1] per cell, at the given step numbers (ascending): step → Float32Array of cols × ROWS_SIM. */
function burn(cols, steps, size, seed) {
  const N = cols * ROWS_SIM, C = cols;
  const half = cols / 2 - ASIDE;
  let w = new Float32Array(N), heat = new Float32Array(N), w2 = new Float32Array(N), heat2 = new Float32Array(N);
  const psi = new Float32Array(N), u = new Float32Array(N), v = new Float32Array(N);
  const slope = Math.min(0.55 * half, SLOPE);
  const across = (i, from, to) => smooth(from * slope, to * slope, half - Math.abs(i + 0.5 - cols / 2)); // 0 outside the fire, 1 in it
  const flux = new Float32Array(cols); // through the floor, summed from the left
  for (let i = 1; i < cols; i++) flux[i] = flux[i - 1] + DRAUGHT + JET * across(i, 0, 1.27);
  for (let j = 0; j < ROWS_SIM; j++) psi[j * C + C - 1] = flux[C - 1]; // the walls; the top is open
  psi.set(flux, N - C);

  const pick = (f, x, y) => {
    x = x < 0 ? 0 : x > C - 1.001 ? C - 1.001 : x;
    y = y < 0 ? 0 : y > ROWS_SIM - 1.001 ? ROWS_SIM - 1.001 : y;
    const i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * C + i;
    return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + C] * (1 - a) + f[k + C + 1] * a) * b;
  };
  const bed = Float32Array.from({ length: cols }, (_, i) => across(i, -0.09, 0.91) * mix(1, smooth(0.25, 0.65, noise(i / 4.5, 0.5, seed + 3)), LOGS));
  const film = new Map(), last = steps.at(-1), wanted = new Set(steps);
  for (let n = -WARM * RATE; n <= last; n++) {
    const t = n / RATE;
    for (let i = 0; i < C; i++) {
      const fuel = bed[i] * smooth(0.1, 0.5, 0.55 * noise(i / 7, t * 3, seed) + 0.45 * noise(i / 2.6, t * 5, seed + 1));
      for (let j = ROWS_SIM - BED; j < ROWS_SIM; j++) heat[j * C + i] = Math.max(heat[j * C + i], fuel);
    }
    for (let j = 1; j < ROWS_SIM - 1; j++)
      for (let i = 1; i < C - 1; i++) {
        const k = j * C + i;
        w[k] -= LIFT * (heat[k + 1] - heat[k - 1]) * 0.5;
        if (heat[k] > 0.05) w[k] += GUST * (noise(i / 5, j / 5 + t * 8, seed + 2) - 0.5) * heat[k];
      }
    for (let sweep = 0; sweep < SWEEPS; sweep++)
      for (let j = 1; j < ROWS_SIM - 1; j++)
        for (let i = 1, k = j * C + 1; i < C - 1; i++, k++)
          psi[k] += OVER * ((psi[k - 1] + psi[k + 1] + (j === 1 ? psi[k] : psi[k - C]) + psi[k + C] + w[k]) / 4 - psi[k]);
    for (let j = 1; j < ROWS_SIM - 1; j++)
      for (let i = 1, k = j * C + 1; i < C - 1; i++, k++) {
        u[k] = (psi[k + C] - (j === 1 ? psi[k] : psi[k - C])) / 2;
        v[k] = (psi[k - 1] - psi[k + 1]) / 2;
      }
    u.copyWithin(0, C, 2 * C);
    v.copyWithin(0, C, 2 * C);
    v.copyWithin(N - C, N - 2 * C, N - C);
    for (let j = 0, k = 0; j < ROWS_SIM; j++)
      for (let i = 0; i < C; i++, k++) {
        const x = i - u[k], y = j - v[k];
        w2[k] = pick(w, x, y) * DRAG;
        heat2[k] = Math.max(0, pick(heat, x, y) - (COOL + STIR * Math.min(1, Math.abs(w2[k]))) / size);
      }
    [w, w2, heat, heat2] = [w2, w, heat2, heat];
    if (wanted.has(n)) film.set(n, heat.slice());
  }
  return film;
}

export default {
  defaults: {
    x: null, // its middle, a fraction of the banner's width; null = where the text is not
    width: 0.42, // of the fire at its foot, as a fraction of the banner's width; 1 = a wall of it
    size: 1, // how high the flames reach: they cool that much slower
    sparks: 90,
    seed: 1,
  },
  ramp: GLYPH_SETS.classic,
  bands: 3,
  gamma: 1,
  validate(o, v) {
    v.spot();
    v.fraction("width");
    v.positive("size");
    v.int("sparks", 0);
    v.int("seed");
  },
  place: beside(0.74),
  /** Letters are drawn into the foot of the fire. */
  focus: (g, o) => ({ x: o.x * g.W, y: 0.8 * g.H, radius: 0.1 * g.H, squash: 0.3, cos: 1, sin: 0, spin: 1 }),
  make(g, o, cfg) {
    const { COLS, ROWS, PX, PY, y0, W, H, NF } = g;
    const cell = H / ROWS_SIM;
    const cols = Math.ceil((o.width * W) / cell) + 2 * ASIDE;
    const loop = Math.round(cfg.field.loopSeconds * RATE), fade = Math.round(Math.min(FADE * loop, FADE_MAX * RATE));
    let film = null;
    const at = (t) => Math.round(t * loop);
    const phases = cfg.field.fps ? Array.from({ length: NF + 1 }, (_, f) => f / NF) : [cfg.field.stillAt / cfg.field.loopSeconds];

    return perFrame(g, (t) => {
      film ??= burn(cols, [...new Set(phases.flatMap((p) => (at(p) < fade ? [at(p), at(p) + loop] : [at(p)])))].sort((a, b) => a - b), o.size, o.seed * 64);
      const n = at(t), now = film.get(n), over = n < fade ? film.get(n + loop) : null, share = n / fade;
      const buf = new Float32Array(COLS * ROWS);
      const heat = (f, x, y) => {
        x = Math.min(cols - 1.001, Math.max(0, x));
        const i = Math.floor(x), j = Math.min(ROWS_SIM - 2, Math.max(0, Math.floor(y))), a = x - i, b = Math.min(1, Math.max(0, y - j)), k = j * cols + i;
        return mix(mix(f[k], f[k + 1], a), mix(f[k + cols], f[k + cols + 1], a), b);
      };
      for (let row = 0; row < ROWS; row++)
        for (let col = 0; col < COLS; col++) {
          const x = ((col + 0.5) * PX - o.x * W) / cell + cols / 2 - 0.5, y = (y0 + (row + 0.5) * PY) / cell - 0.5;
          if (x < 0 || x >= cols - 1) continue;
          // Gas burns where it meets the air, so a flame is brightest along its edge
          const at = (dx, dy) => (over ? mix(heat(over, x + dx, y + dy), heat(now, x + dx, y + dy), share) : heat(now, x + dx, y + dy));
          const v = at(0, 0), edge = Math.hypot(at(REACH, 0) - at(-REACH, 0), at(0, REACH) - at(0, -REACH));
          buf[row * COLS + col] = clamp(GLOW * v ** 1.9 + FRONT * edge * Math.min(1, 2.5 * v));
        }
      for (let k = 0; k < o.sparks; k++) {
        const r = (slot) => rnd(o.seed, 77, k, slot);
        const p = frac(r(0) + t * Math.max(1, Math.round(cfg.field.loopSeconds / 4)) * (1 + (k % 2))); // up in 4 s or 2
        const x = o.x * W + (r(1) - 0.5) * o.width * W * mix(0.8, 1.5, p) + 0.05 * H * Math.sin(TAU * (2 * p + r(2)));
        dot(buf, g, x, H * (0.92 - p * (0.35 + 0.65 * r(3))), 0.004 * H, Math.min(1, 1.6 * (1 - p)) * mix(0.35, 1, r(4)));
      }
      return buf;
    });
  },
};
