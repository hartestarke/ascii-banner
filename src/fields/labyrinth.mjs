// labyrinth: winding walls that close, open and join each other while light
// passes over them. They stand where a sum of plane waves of one length, in every
// direction, is zero.
import { STROKES } from "./looks.mjs";
import { TAU, clamp, pen, perFrame, rnd, space } from "./util.mjs";

const WAVES = 9;
const WALL = 3.4; // px
const DIM = 0.16; // brightness of a wall between two waves of light
const LIGHT = { x: 0.8, y: 1.1 }; // cycles per banner width

export default {
  defaults: {
    walls: 34, // across the width, about
    speed: 1, // how often a wave passes per loop, an integer; 0 = the walls stand still
    light: 1, // waves of light per loop, an integer; below 0 = the other way
    seed: 2,
  },
  inside: { walls: 40 },
  ramp: ".: -~ += *o O0 #@",
  bands: 3,
  gamma: 1,
  look: STROKES,
  validate(o, v) {
    v.check(o.walls >= 2, "walls", `must be at least 2, got ${o.walls}`);
    for (const key of ["speed", "light"]) v.int(key, null, "a part of a wave jumps at the loop seam");
    v.int("seed");
  },
  make(g, o) {
    const { COLS, ROWS, W } = g, at = space(g), wall = pen(g, WALL), turns = (TAU * o.walls) / 2;
    const waves = Array.from({ length: WAVES }, (_, i) => {
      const a = (Math.PI * (i + 0.7 * rnd(o.seed, i, 1))) / WAVES;
      return { fx: turns * Math.cos(a), fy: turns * Math.sin(a), phase: TAU * rnd(o.seed, i, 2), k: (Math.floor(3 * rnd(o.seed, i, 3)) - 1) * o.speed };
    });
    // sin and cos of a sum come out of those of its parts, one table by column and one by row.
    const table = (n, angle) => waves.map((w) => {
      const sin = new Float64Array(n), cos = new Float64Array(n);
      for (let i = 0; i < n; i++) [sin[i], cos[i]] = [Math.sin(angle(w, i)), Math.cos(angle(w, i))];
      return { sin, cos };
    });
    const cols = table(COLS, ({ fx }, col) => fx * at.x(col));
    return perFrame(g, (t) => {
      const rows = table(ROWS, ({ fy, phase, k }, row) => fy * at.y(row) + phase + TAU * k * t);
      const cells = new Float32Array(COLS * ROWS);
      for (let row = 0, i = 0; row < ROWS; row++)
        for (let col = 0; col < COLS; col++, i++) {
          let sum = 0, dx = 0, dy = 0;
          for (let w = 0; w < WAVES; w++) {
            const c = cols[w], r = rows[w], slope = c.cos[col] * r.cos[row] - c.sin[col] * r.sin[row];
            sum += c.sin[col] * r.cos[row] + c.cos[col] * r.sin[row];
            dx += slope * waves[w].fx;
            dy += slope * waves[w].fy;
          }
          const steep = Math.hypot(dx, dy); // where it is flat a wall would spread over all of it
          const lit = wall((sum / (steep + 2)) * W) * clamp(steep / turns);
          if (lit > 0) cells[i] = lit * (DIM + (1 - DIM) * (0.5 + 0.5 * Math.sin(TAU * (LIGHT.x * at.x(col) + LIGHT.y * at.y(row) - o.light * t))) ** 1.6);
        }
      return cells;
    });
  },
};
