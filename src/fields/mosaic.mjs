// mosaic: eight-pointed stars with crosses between them, the khatam tiling of
// Central Asia, a smaller star turning in each, and light passing over all of it.
import { STROKES } from "./looks.mjs";
import { TAU, pen, perFrame } from "./util.mjs";

const LINE = 2.8; // px
const STRAP = 0.12, INNER = 0.3; // half a tile = 1: how far inside the star its second line runs, and how big the star in it is
const LIGHT = { x: 0.09, y: 0.13 }; // cycles per tile
const TOUCH = Math.SQRT1_2 - 0.02; // half a side of the two squares a star is made of: its points all but meet those of the next

/** How far (x, y) is outside a star of two squares, half their side = `side`, in the measure of all three; below 0 = inside. */
const star = (x, y, side) => Math.min(Math.max(Math.abs(x), Math.abs(y)), (Math.abs(x) + Math.abs(y)) * Math.SQRT1_2) - side;

export default {
  defaults: {
    size: 0.165, // a tile, fraction of the banner width
    turns: 1, // eighths of a turn the inner stars make per loop, an integer; 0 = they stand still
    light: 1, // waves of light per loop, an integer; below 0 = the other way
  },
  inside: { size: 0.12 },
  ramp: ".: -~ += *o O0 #@",
  bands: 3,
  gamma: 1,
  look: STROKES,
  validate(o, v) {
    v.check(o.size >= 0.01 && o.size <= 1, "size", `must be from 0.01 to 1, got ${o.size}`);
    v.int("turns", null, "a star looks the same after whole eighths of a turn alone");
    v.int("light", null, "a part of a wave jumps at the loop seam");
  },
  make(g, o) {
    const { COLS, ROWS, PX, PY, W, H, y0 } = g, R = (o.size * W) / 2, line = pen(g, LINE), N = COLS * ROWS;
    const tiles = [], known = new Map();
    // What stands still: the tile of a sample, where in it it lies, and the two outlines there.
    const of = new Int32Array(N), xs = new Float32Array(N), ys = new Float32Array(N), outer = new Float32Array(N), strap = new Float32Array(N);
    for (let row = 0, k = 0; row < ROWS; row++)
      for (let col = 0; col < COLS; col++, k++) {
        const X = ((col + 0.5) * PX - W / 2) / R, Y = (y0 + (row + 0.5) * PY - H / 2) / R, i = Math.round(X / 2), j = Math.round(Y / 2);
        const key = `${i} ${j}`;
        if (!known.has(key)) {
          known.set(key, tiles.length);
          tiles.push({ at: LIGHT.x * i + LIGHT.y * j, way: (i + j) & 1 ? 1 : -1 });
        }
        of[k] = known.get(key);
        xs[k] = X - 2 * i;
        ys[k] = Y - 2 * j;
        const far = star(xs[k], ys[k], TOUCH);
        outer[k] = line(far * R);
        strap[k] = line((far + STRAP) * R);
      }
    return perFrame(g, (t) => {
      const angle = (TAU / 8) * o.turns * t, cos = Math.cos(angle), sin = Math.sin(angle);
      const lit = tiles.map(({ at }) => 0.5 + 0.5 * Math.sin(TAU * (at - o.light * t)));
      return Float32Array.from(of, (tile, k) => {
        const light = lit[tile], x = xs[k], y = ys[k], s = sin * tiles[tile].way;
        const inner = Math.max(Math.abs(x), Math.abs(y)) < 2 * INNER ? line(star(x * cos - y * s, x * s + y * cos, INNER) * R) : 0;
        return Math.max(outer[k] * (0.3 + 0.7 * light), strap[k] * (0.12 + 0.5 * light), inner * (0.15 + 0.85 * light * light));
      });
    });
  },
};
