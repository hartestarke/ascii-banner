// fire: hot gas simulated on a grid as wide as the fire. Flames are not drawn:
// they are what rises, curls and cools. The solver keeps the flow's vorticity
// and finds the velocity from a stream function, so gas is neither made nor
// lost on the way. Sparks ride the same flow. Towards the end of the loop the
// fire is given the fuel and the eddies it had before the start: what burns by
// then rises out of sight, and the last moment is the first one again.
import { beside, clamp, dot, mix, noise, perFrame, rnd, smooth } from "./util.mjs";
import { GLYPH_SETS } from "../glyphsets.mjs";

const ROWS_SIM = 88; // cells of the solver in the banner's height
const RATE = 40; // solver steps per second of the fire's time
const PACE = 0.6; // of its time to the banner's: few frames show a slow fire better
const WARM = 4; // s it burns before the film starts
const CLOSE = 0.6, CLOSE_MAX = 1.6; // share of the loop, and s at most, over which its end returns to its start
const FLIGHT = 1.2; // s the longest-lived spark is in the air
// Lengths in banner heights, times in seconds.
const ASIDE = 0.4; // still air on either side of the fire
const BED = 0.045; // depth of the burning fuel
const SLOPE = 0.42; // over which the fire falls off to its sides, at most about half its half
const DRAUGHT = 0.7, JET = 0.55; // speed of the air everywhere, and what the fuel adds to it
const LIFT = 22; // how hard heat pulls the gas up
const GUST = 1300, EDDY = 0.055; // stray eddies in it, and their size
const DRAG = 5; // how fast an eddy dies
const COOL = 1.3, STIR = 1.3; // heat lost, and what the strongest eddies add to that
const HEARTH = 0.08, LOGS = 0.65; // how wide a tongue's root is, and how much the fuel is parted into them: 0 = one bed
const MAX_WIDTH = 2; // of the banner's: the solver's grid is as wide as the fire
const SWEEPS = 18, OVER = 1.8; // of the relaxation, which starts from the step before

/**
 * Burns until the last of the wanted steps (ascending), which repeat after
 * `loop`: step → { heat: Float32Array of cols × ROWS_SIM, sparks: [{ k, x, y, px, py, age }] }.
 */
function burn(cols, steps, o, loop) {
  const N = cols * ROWS_SIM, C = cols, seed = o.seed * 64, dt = 1 / RATE;
  const cells = ROWS_SIM * dt; // per step, of a speed of one height per second
  const half = cols / 2 - ASIDE * ROWS_SIM, slope = Math.min(0.55 * half, SLOPE * ROWS_SIM), depth = Math.round(BED * ROWS_SIM);
  let w = new Float32Array(N), heat = new Float32Array(N), w2 = new Float32Array(N), heat2 = new Float32Array(N);
  const psi = new Float32Array(N), u = new Float32Array(N), v = new Float32Array(N);
  const across = (i, from, to) => smooth(from * slope, to * slope, half - Math.abs(i + 0.5 - cols / 2)); // 0 outside the fire, 1 in it
  const flux = new Float32Array(cols); // through the floor, summed from the left
  for (let i = 1; i < cols; i++) flux[i] = flux[i - 1] + (DRAUGHT + JET * across(i, 0, 1.27)) * cells;
  for (let j = 0; j < ROWS_SIM; j++) psi[j * C + C - 1] = flux[C - 1]; // the walls; the top is open
  psi.set(flux, N - C);

  const pick = (f, x, y) => {
    x = x < 0 ? 0 : x > C - 1.001 ? C - 1.001 : x;
    y = y < 0 ? 0 : y > ROWS_SIM - 1.001 ? ROWS_SIM - 1.001 : y;
    const i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * C + i;
    return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + C] * (1 - a) + f[k + C + 1] * a) * b;
  };
  const wide = HEARTH * ROWS_SIM, eddy = EDDY * ROWS_SIM;
  const bed = Float32Array.from({ length: cols }, (_, i) => across(i, -0.09, 0.91));
  const cooler = Float32Array.from({ length: cols }, (_, i) => mix(1.5, 1, across(i, 0, 1.8))); // the flames are highest in the middle
  const lift = LIFT * ROWS_SIM * dt * dt * 0.5, gust = GUST * dt * dt, drag = Math.exp(-DRAG * dt);

  const life = (k) => mix(0.45, 1, rnd(o.seed, 77, k, 1)) * FLIGHT * RATE;
  const flying = [];
  const close = Math.max(1, Math.round(Math.min(CLOSE * loop, CLOSE_MAX * RATE))), start = new Map(); // the steps up to the first, for the last ones to return to
  const film = new Map(), last = steps.at(-1), wanted = new Set(steps);
  for (let n = -WARM * RATE; n <= last; n++) {
    const back = clamp((n - loop) / close + 1), turn = smooth(0, 0.25, back), t = n * dt, t0 = (n - loop) * dt;
    const feed = (i, t) => // hearths drift, flare up and die down, each in its own time
      mix(1, smooth(0.26, 0.57, noise(i / wide + 0.35 * t, 0.9 * t, seed + 3)), LOGS) * smooth(0.05, 0.45, noise(i / (0.4 * wide), t * 5, seed + 1));
    for (let i = 0; i < C; i++) {
      const fuel = bed[i] * (back ? mix(feed(i, t), feed(i, t0), turn) : feed(i, t));
      for (let j = ROWS_SIM - depth; j < ROWS_SIM; j++) heat[j * C + i] = Math.max(heat[j * C + i], fuel);
    }
    for (let j = 1; j < ROWS_SIM - 1; j++)
      for (let i = 1; i < C - 1; i++) {
        const k = j * C + i;
        w[k] -= lift * (heat[k + 1] - heat[k - 1]);
        if (heat[k] > 0.05) w[k] += gust * (noise(i / eddy, j / eddy + (turn > 0.5 ? t0 : t) * 8, seed + 2) - 0.5) * heat[k];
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
        w2[k] = pick(w, x, y) * drag;
        heat2[k] = Math.max(0, pick(heat, x, y) - ((COOL * cooler[i] + STIR * Math.min(1, Math.abs(w2[k]))) * dt) / o.size);
      }
    [w, w2, heat, heat2] = [w2, w, heat2, heat];

    for (let s = flying.length - 1; s >= 0; s--) {
      const p = flying[s];
      if (n - p.born >= life(p.k)) { flying.splice(s, 1); continue; }
      p.age = (n - p.born) / life(p.k);
      [p.px, p.py] = [p.x, p.y];
      p.x += 1.25 * pick(u, p.x, p.y);
      p.y += 1.1 * pick(v, p.x, p.y);
    }
    for (let k = 0; k < o.sparks; k++)
      if ((n - Math.floor(rnd(o.seed, 77, k, 2) * loop)) % loop === 0) {
        const x = cols / 2 + (rnd(o.seed, 77, k, 3) - 0.5) * 1.8 * half, y = ROWS_SIM * mix(0.45, 0.95, rnd(o.seed, 77, k, 4));
        flying.push({ k, born: n, x, y, px: x, py: y, age: 0 });
      }
    const now = () => ({ heat: heat.slice(), sparks: flying.map((p) => ({ ...p })) });
    if (n > -close && n <= 0) start.set(n + loop, { w: w.slice(), ...now() });
    const goal = start.get(n);
    if (goal) { // eddies first: the heat then follows them by itself, but for a little at the end
      const eddies = back ** 2, rest = back ** 12;
      for (let k = 0; k < N; k++) {
        w[k] += (goal.w[k] - w[k]) * eddies;
        heat[k] += (goal.heat[k] - heat[k]) * rest;
      }
      for (const p of flying) {
        const q = goal.sparks.find((q) => q.k === p.k && q.born === p.born - loop);
        if (q) for (const a of ["x", "y", "px", "py"]) p[a] += (q[a] - p[a]) * rest;
      }
    }
    if (wanted.has(n)) film.set(n, now());
  }
  return film;
}

export default {
  defaults: {
    x: null, // its middle, a fraction of the banner's width; null = where the text is not
    width: 0.42, // of the fire at its foot, as a fraction of the banner's width; 1 = a wall of it, more = its ends are out of sight
    size: 1, // how high the flames reach: they cool that much slower
    sparks: 160, // thrown up per loop
    core: 0, // how bright the gas is behind the flames' fronts: 0 = dark over the fuel, as flames are, 1 = as hot as it is
    seed: 1,
  },
  ramp: GLYPH_SETS.classic,
  bands: 3,
  gamma: 1,
  validate(o, v) {
    v.spot();
    v.positive("width");
    v.check(o.width <= MAX_WIDTH, "width", `must be at most ${MAX_WIDTH}, got ${o.width}`);
    v.positive("size");
    v.int("sparks", 0);
    v.unit("core");
    v.int("seed");
  },
  scene: true,
  place: beside(0.74),
  /** Letters are drawn into the foot of the fire. */
  focus: (g, o) => ({ x: o.x * g.W, y: 0.8 * g.H, radius: 0.1 * g.H, squash: 0.3, cos: 1, sin: 0, spin: 1 }),
  make(g, o, cfg) {
    const { COLS, ROWS, PX, PY, y0, W, H, NF } = g;
    const cell = H / ROWS_SIM;
    const cols = Math.ceil((o.width * W) / cell + 2 * ASIDE * ROWS_SIM);
    const loop = Math.max(1, Math.round(cfg.field.loopSeconds * PACE * RATE));
    let film = null;
    const at = (t) => Math.round(t * loop);
    const phases = cfg.field.fps ? Array.from({ length: NF + 1 }, (_, f) => f / NF) : [cfg.field.stillAt / cfg.field.loopSeconds];

    return perFrame(g, (t) => {
      film ??= burn(cols, phases.map(at), o, loop);
      const { heat: gas, sparks } = film.get(at(t));
      const buf = new Float32Array(COLS * ROWS);
      const heat = (x, y) => {
        x = Math.min(cols - 1.001, Math.max(0, x));
        const i = Math.floor(x), j = Math.min(ROWS_SIM - 2, Math.max(0, Math.floor(y))), a = x - i, b = Math.min(1, Math.max(0, y - j)), k = j * cols + i;
        return mix(mix(gas[k], gas[k + 1], a), mix(gas[k + cols], gas[k + cols + 1], a), b);
      };
      for (let row = 0; row < ROWS; row++)
        for (let col = 0; col < COLS; col++) {
          const x = ((col + 0.5) * PX - o.x * W) / cell + cols / 2 - 0.5, y = (y0 + (row + 0.5) * PY) / cell - 0.5;
          if (x < 0 || x >= cols - 1) continue;
          const v = heat(x, y), front = glow(v, Math.hypot(heat(x + 1, y) - heat(x - 1, y), heat(x, y + 1) - heat(x, y - 1)));
          buf[row * COLS + col] = o.core ? mix(front, v, o.core) : front;
        }
      const X = (x) => (x - cols / 2 + 0.5) * cell + o.x * W, Y = (y) => (y + 0.5) * cell;
      for (const { k, x, y, px, py, age } of sparks) {
        const light = Math.min(1, 1.7 * (1 - age)) * mix(0.6, 1, rnd(o.seed, 77, k, 5));
        for (let m = 0; m < 3; m++) dot(buf, g, mix(X(x), X(px), m), mix(Y(y), Y(py), m), 0.005 * H, light * (1 - 0.3 * m)); // a short streak
      }
      return buf;
    });
  },
};

/** Gas burns where it meets the air: a flame is brightest along its front, dark over the fuel, dim where it has cooled. */
const glow = (v, edge) => clamp(0.16 * smooth(0.03, 0.08, v) + 0.34 * smooth(0.15, 0.35, v) + 0.47 * smooth(0.42, 0.7, v) - 0.7 * smooth(0.78, 0.98, v) + 0.6 * edge * Math.min(1, 2.5 * v));
