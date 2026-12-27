// fire: hot gas simulated on a grid as wide as the fire (src/gas.mjs). Flames are
// not drawn: they are what rises, curls and cools. Sparks ride the same flow. Towards the end of the loop the
// fire is given the fuel and the eddies it had before the start: what burns by
// then rises out of sight, and the last moment is the first one again.
import { gas, glow } from "../gas.mjs";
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
const MAX_WIDTH = 2; // of the banner's
const MAX_COLS = 640; // of the solver, whose time goes by them: a wider fire repeats itself
const ENDS = 1.8; // slopes from its end over which a fire differs from its middle

/**
 * A fire `half` cells wide to either side, out of one the solver can hold: that
 * one, and its middle mirrored over and over beside it → { half, copies, from(x),
 * to(x, m) }: half = the simulated one's, from = the cell of it that shows x
 * cells off the middle, to = where copy m (-copies..copies) of it shows x, or null.
 */
function mirrored(half) {
  const ends = ENDS * SLOPE * ROWS_SIM, most = MAX_COLS / 2 - ASIDE * ROWS_SIM;
  const n = half <= most ? 0 : Math.ceil((half - most) / (2 * (most - ends)));
  if (!n) return { half, copies: 0, from: (x) => x, to: (x) => x };
  const part = (half + 2 * n * ends) / (2 * n + 1), fold = part - ends; // the middle goes from -fold to fold
  const turn = (m) => (m % 2 ? -1 : 1);
  return {
    half: part, copies: n,
    from(x) {
      const m = Math.max(-n, Math.min(n, Math.round(x / (2 * fold))));
      return turn(m) * (x - 2 * m * fold);
    },
    to(x, m) {
      const at = turn(m) * x;
      return Math.abs(at) <= fold || (m === n && at > 0) || (m === -n && at < 0) ? 2 * m * fold + at : null;
    },
  };
}

/**
 * Burns until the last of the wanted steps (ascending), which repeat after
 * `loop`: step → { heat: Float32Array of cols × ROWS_SIM, sparks: [{ k, x, y, px, py, age }] }.
 */
function burn(cols, steps, o, loop) {
  const N = cols * ROWS_SIM, C = cols, seed = o.seed * 64, dt = 1 / RATE;
  const cells = ROWS_SIM * dt; // per step, of a speed of one height per second
  const half = cols / 2 - ASIDE * ROWS_SIM, slope = Math.min(0.55 * half, SLOPE * ROWS_SIM), depth = Math.round(BED * ROWS_SIM);
  const across = (i, from, to) => smooth(from * slope, to * slope, half - Math.abs(i + 0.5 - cols / 2)); // 0 outside the fire, 1 in it
  const flux = new Float32Array(cols);
  for (let i = 1; i < cols; i++) flux[i] = flux[i - 1] + (DRAUGHT + JET * across(i, 0, 1.27)) * cells;
  const air = gas(cols, ROWS_SIM, flux);

  const wide = HEARTH * ROWS_SIM, eddy = EDDY * ROWS_SIM;
  const bed = Float32Array.from({ length: cols }, (_, i) => across(i, -0.09, 0.91));
  const cooler = Float32Array.from({ length: cols }, (_, i) => mix(1.5, 1, across(i, 0, 1.8))); // the flames are highest in the middle
  const lift = LIFT * ROWS_SIM * dt * dt * 0.5, gust = GUST * dt * dt, drag = Math.exp(-DRAG * dt);
  const cool = (i, spin) => ((COOL * cooler[i] + STIR * Math.min(1, Math.abs(spin))) * dt) / o.size;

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
      for (let j = ROWS_SIM - depth; j < ROWS_SIM; j++) air.heat[j * C + i] = Math.max(air.heat[j * C + i], fuel);
    }
    air.step({ lift, gust, eddy, at: (turn > 0.5 ? t0 : t) * 8, seed: seed + 2, drag, cool });
    const { heat, spin, u, v, pick } = air;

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
    if (n > -close && n <= 0) start.set(n + loop, { spin: spin.slice(), ...now() });
    const goal = start.get(n);
    if (goal) { // eddies first: the heat then follows them by itself, but for a little at the end
      const eddies = back ** 2, rest = back ** 12;
      for (let k = 0; k < N; k++) {
        spin[k] += (goal.spin[k] - spin[k]) * eddies;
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
  inside: { width: 1.4, core: 1, sparks: 60 },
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
    const { half, copies, from, to } = mirrored((o.width * W) / cell / 2);
    const cols = Math.ceil(2 * half + 2 * ASIDE * ROWS_SIM);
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
          const x = from(((col + 0.5) * PX - o.x * W) / cell) + cols / 2 - 0.5, y = (y0 + (row + 0.5) * PY) / cell - 0.5;
          if (x < 0 || x >= cols - 1) continue;
          const v = heat(x, y), front = glow(v, Math.hypot(heat(x + 1, y) - heat(x - 1, y), heat(x, y + 1) - heat(x, y - 1)));
          buf[row * COLS + col] = o.core ? mix(front, v, o.core) : front;
        }
      const X = (x, m) => { const at = to(x - cols / 2 + 0.5, m); return at === null ? null : at * cell + o.x * W; }, Y = (y) => (y + 0.5) * cell;
      for (const { k, x, y, px, py, age } of sparks) {
        const light = Math.min(1, 1.7 * (1 - age)) * mix(0.6, 1, rnd(o.seed, 77, k, 5));
        for (let m = -copies; m <= copies; m++) {
          const now = X(x, m), then = X(px, m);
          if (now === null || then === null) continue;
          for (let k = 0; k < 3; k++) dot(buf, g, mix(now, then, k), mix(Y(y), Y(py), k), 0.005 * H, light * (1 - 0.3 * k)); // a short streak
        }
      }
      return buf;
    });
  },
};
