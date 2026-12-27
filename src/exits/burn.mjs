// Burn: the letters go like candles. The line catches at one end, the fire runs
// along the tops and eats its way down behind a ragged front. What burns is fuel
// for the gas of src/gas.mjs, so the flames on it are the ones of field "fire";
// sparks ride the same air. The fire comes from above and not from below because
// a flame in front of a letter of its own colour cannot be seen.
import { clamp, mix, noise, rnd, smooth } from "../fields/util.mjs";
import { gas, glow } from "../gas.mjs";
import { grainsOf, matterExit, matterGrid, matterRows } from "../matter.mjs";

// Shares of the exit.
const CATCHES = 0.02, RUNS = 0.16; // the first grain burns; the fire has run along the line
const SPENT = 0.76; // the last grain burns
const SPEEDUP = 0.8; // below 1 the front gets faster as it goes
const RAGGED = 0.35, BAY = 6; // share of the front's way that is noise; columns its bays are wide
const OUT = 0.84; // the fire goes out from here on
const SMOKE = 0.17; // light under which gas is not worth its bytes
const EDGE = 20; // px under the banner's top over which it fades, rather than being cut off

// The air: ROWS_SIM cells to the banner's height, `RATE` steps to a second. Lengths in heights, times in s.
const ROWS_SIM = 64, RATE = 34;
const ASIDE = 0.25; // still air beside the line
const FEEDS = 0.17; // how long a grain feeds the flames
const DRAUGHT = 0.55, LIFT = 20, GUST = 1100, EDDY = 0.06, DRAG = 5;
const COOL = 2.3, STIR = 1.6; // heat lost, and what the strongest eddies add to that
const LICK = 0.035, FLARES = 7; // how wide the root of a tongue is, and how often it flares up in a second
const SPARK = { life: [0.25, 0.7], up: 0.35, hot: 0.55, ash: 0.35 }; // s in the air; own speed; share of its life it glows for; light after that

/** [least, most] of what `of` gives for the items, of which a big line has more than a call takes arguments. */
const range = (items, of) => items.reduce(([a, b], item) => [Math.min(a, of(item)), Math.max(b, of(item))], [Infinity, -Infinity]);

const FROM = { top: { down: true }, left: {}, right: { turn: true } };

/** When each grain burns: a list of grains with `burns`, a share of the exit, the least of them on their cell. */
function light(ctx, o, p, cells) {
  const { TPX } = ctx.layout, { down, turn } = FROM[o.from], seed = p * 64 + 5;
  const tops = new Map(); // of the letters: each burns from its own
  for (const c of cells) tops.set(c.letter, Math.min(tops.get(c.letter) ?? Infinity, c.y));
  const [a, b] = range(cells, (c) => c.x), width = b - a || 1;
  const tall = range(cells, (c) => c.y - tops.get(c.letter))[1] || 1;
  return cells.flatMap((cell) => {
    const grains = grainsOf(ctx, p, cell).map((g) => {
      const along = clamp((turn ? b - g.x : g.x - a) / width);
      const n = 0.65 * noise(g.x / (BAY * TPX), g.y / (BAY * TPX), seed) + 0.35 * noise(g.x / (2 * TPX), g.y / (2 * TPX), seed + 1);
      const way = clamp(mix(down ? (g.y - tops.get(cell.letter)) / tall : along, smooth(0.15, 0.85, n), RAGGED)) ** SPEEDUP;
      const catches = CATCHES + (down ? RUNS * along : 0);
      return { ...g, burns: mix(catches, SPENT, way) };
    });
    cell.burns = Math.min(...grains.map((g) => g.burns));
    cell.grains = grains;
    return grains;
  });
}

function film(ctx, p, times, cls) {
  const { o, H, exitSeconds, canvas } = ctx;
  const grid = matterGrid(ctx, p), { cells } = grid;
  const grains = light(ctx, o, p, cells);
  for (const g of grains) g.i = grid.at(g.x, g.y);

  const cell = H / ROWS_SIM, [west, east] = range(grains, (g) => g.x), x0 = west - ASIDE * H;
  const cols = Math.ceil((east + ASIDE * H - x0) / cell);
  const rows = Math.ceil(canvas.height / cell);
  const X = (x) => (x - x0) / cell - 0.5, Y = (y) => y / cell - 0.5;
  const dt = 1 / RATE, seed = p * 64 + 7;
  const air = gas(cols, rows, Float32Array.from({ length: cols }, (_, i) => i * DRAUGHT * ROWS_SIM * dt));
  const weather = {
    lift: LIFT * ROWS_SIM * dt * dt * 0.5, gust: GUST * dt * dt, eddy: EDDY * ROWS_SIM, seed, drag: Math.exp(-DRAG * dt),
    cool: (i, spin) => ((COOL + STIR * Math.min(1, Math.abs(spin))) * dt) / o.flames,
  };
  for (const g of grains) g.k = clamp(Math.round(Y(g.y)), 0, rows - 1) * cols + clamp(Math.round(X(g.x)), 0, cols - 1);

  const sparks = Array.from({ length: o.sparks }, (_, k) => {
    const r = (slot) => rnd(p, k, slot, 6), from = grains[Math.floor(r(1) * grains.length)];
    return { x: X(from.x), y: Y(from.y), born: from.burns * exitSeconds, life: mix(...SPARK.life, r(2)), up: SPARK.up * mix(0.4, 1.6, r(3)) };
  });

  let step = 0;
  /** Lets it burn until `t` s. */
  const burn = (t) => {
    for (; step * dt < t; step++) {
      const now = step * dt;
      for (const g of grains) {
        const age = now - g.burns * exitSeconds;
        if (age < 0 || age >= FEEDS) continue;
        const flare = smooth(0.2, 0.6, noise(g.x / (LICK * H), now * FLARES, seed + 2));
        air.heat[g.k] = Math.max(air.heat[g.k], g.ink * mix(0.35, 1, flare));
      }
      air.step({ ...weather, at: now * 8 });
      for (const s of sparks) {
        const age = now - s.born;
        if (age < 0 || age > s.life) continue;
        [s.px, s.py] = [s.x, s.y];
        s.x += 1.2 * air.pick(air.u, s.x, s.y);
        s.y += air.pick(air.v, s.x, s.y) - s.up * ROWS_SIM * dt;
      }
    }
  };

  const buffer = grid.light();
  return times.map((t) => {
    burn(t * exitSeconds);
    const { heat, pick } = air, left = 1 - smooth(OUT, 1, t);
    for (let i = 0; i < buffer.length; i++) {
      const [px, py] = grid.middle(i), x = X(px), y = Y(py);
      const v = x < 0 || x > cols - 1 ? 0 : pick(heat, x, y);
      const shine = v && left * smooth(0, EDGE, py) * glow(v, Math.hypot(pick(heat, x + 1, y) - pick(heat, x - 1, y), pick(heat, x, y + 1) - pick(heat, x, y - 1)));
      buffer[i] = shine > SMOKE ? shine : 0;
    }
    for (const c of cells) {
      if (t < c.burns) continue;
      for (const g of c.grains) if (g.i >= 0 && t < g.burns) buffer[g.i] = Math.max(buffer[g.i], g.ink);
    }
    for (const s of sparks) {
      const age = t * exitSeconds - s.born;
      if (age <= 0 || age > s.life || s.px === undefined) continue;
      for (const [x, y, dim] of [[s.x, s.y, 1], [s.px, s.py, 0.6]]) {
        const i = grid.at(x0 + (x + 0.5) * cell, (y + 0.5) * cell);
        if (i >= 0) buffer[i] = Math.max(buffer[i], dim * (age < SPARK.hot * s.life ? 1 : SPARK.ash) * (t > OUT ? 0.5 : 1));
      }
    }
    return matterRows(ctx, grid, buffer, (c) => t < c.burns, cls, { scattered: true });
  });
}

export default {
  defaults: {
    from: "top", // where the fire comes from: "top" of each letter, or "left" or "right" end of the line
    flames: 1, // how high they stand
    sparks: 90, // thrown up by a tagline
  },
  validate(o, v) {
    v.oneOf("from", Object.keys(FROM));
    v.positive("flames");
    v.int("sparks", 0);
  },
  render: matterExit("xb", 0.65, film),
};
