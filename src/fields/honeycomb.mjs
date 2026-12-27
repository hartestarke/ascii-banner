// honeycomb: hexagons over the whole banner. Light runs along their walls, and
// now and then a cell fills and empties again.
import { STROKES } from "./looks.mjs";
import { TAU, noise, pen, perFrame, rnd, smooth } from "./util.mjs";

const WALL = 3; // px
const DIM = 0.2; // brightness of a wall between two waves of light
const WAVE = { x: 1.6, y: 0.9 }; // the light: cycles per banner width
const RAGGED = 0.38; // how far its front strays from a straight line, in cycles
const FILL = 0.56; // brightness of a full cell; from 0.58 on shape cells draw in solid blocks (BAND_CURVE in src/shape.mjs)

export default {
  defaults: {
    size: 0.036, // half a cell's height, fraction of the banner width
    light: 1, // waves of light per loop, an integer; below 0 = the other way
    glow: 0.3, // share of the cells that fill up once a loop
    seed: 5,
  },
  inside: { size: 0.03 },
  ramp: ".: -~ += *o O0 #@",
  bands: 3,
  gamma: 1,
  look: STROKES,
  validate(o, v) {
    v.check(o.size >= 0.01 && o.size <= 1, "size", `must be from 0.01 to 1, got ${o.size}`);
    v.int("light", null, "a part of a wave jumps at the loop seam");
    v.unit("glow");
    v.int("seed");
  },
  make(g, o) {
    const { COLS, ROWS, PX, PY, W, y0 } = g;
    const R = o.size * W, across = R * Math.sqrt(3), down = 1.5 * R, wall = pen(g, WALL);
    const hexes = [], known = new Map();
    const hex = (i, j, x, y) => {
      const key = `${i} ${j}`;
      if (!known.has(key)) {
        known.set(key, hexes.length);
        hexes.push({
          at: (WAVE.x * x + WAVE.y * y) / W + RAGGED * noise((5 * x) / W, (5 * y) / W, o.seed),
          full: rnd(o.seed, i, j), fills: rnd(o.seed + 1, i, j) < o.glow,
        });
      }
      return known.get(key);
    };
    // What stands still: the hexagon each sample is in, and how much wall and inside it holds.
    const of = new Int32Array(COLS * ROWS), walls = new Float32Array(COLS * ROWS), insides = new Float32Array(COLS * ROWS);
    for (let row = 0, k = 0; row < ROWS; row++)
      for (let col = 0; col < COLS; col++, k++) {
        const x = (col + 0.5) * PX, y = y0 + (row + 0.5) * PY, near = Math.round(y / down);
        let first = null, second = Infinity;
        for (let j = near - 1; j <= near + 1; j++) {
          const shift = j & 1 ? across / 2 : 0, mid = Math.round((x - shift) / across);
          for (let i = mid - 1; i <= mid + 1; i++) {
            const hx = i * across + shift, hy = j * down, far = (x - hx) ** 2 + (y - hy) ** 2;
            if (!first || far < first.far) {
              second = first?.far ?? Infinity;
              first = { far, i, j, hx, hy };
            } else if (far < second) second = far;
          }
        }
        const edge = (second - first.far) / (2 * across); // px to the wall between the two nearest middles
        of[k] = hex(first.i, first.j, first.hx, first.hy);
        walls[k] = wall(edge);
        insides[k] = smooth(WALL, WALL + 3, edge);
      }
    return perFrame(g, (t) => {
      const lit = hexes.map(({ at, full, fills }) => {
        const wave = 0.5 + 0.5 * Math.sin(TAU * (at - o.light * t));
        return { wall: DIM + (1 - DIM) * wave ** 1.5, inside: fills ? FILL * Math.max(0, Math.cos(TAU * (t - full))) ** 6 * (0.4 + 0.6 * wave) : 0 };
      });
      return Float32Array.from(of, (h, k) => Math.max(walls[k] * lit[h].wall, insides[k] * lit[h].inside));
    });
  },
};
