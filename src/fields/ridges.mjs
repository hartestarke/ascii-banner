// ridges: the skyline of hills behind hills, coming closer as if one flew over them.
import { STROKES } from "./looks.mjs";
import { mix, noise, pen, perFrame, smooth } from "./util.mjs";

const LINE = 2; // px
const HORIZON = 0.3, FOOT = 1.04; // where the farthest and the nearest line stand, of the height
const DEEP = 6; // hills from the horizon to the eye

export default {
  defaults: {
    lines: 11,
    height: 0.42, // of the highest hill, of the banner's
    speed: 1, // times the land passes per loop, an integer; below 0 = backwards
    seed: 11,
  },
  inside: { lines: 7 },
  ramp: ".: -~ += *o O0 #@",
  bands: 3,
  gamma: 1,
  look: STROKES,
  validate(o, v) {
    v.int("lines", 2);
    v.fraction("height");
    v.int("speed", null, "a part of the way jumps at the loop seam");
    v.int("seed");
  },
  make(g, o) {
    const { COLS, ROWS, PX, PY, W, H, y0 } = g, ink = pen(g, LINE);
    /** The height, 0 to 1, of the land at x (banner widths off the middle) on line `id`, which are the same every `lines`. */
    const land = (x, id) => {
      const z = (id * DEEP) / o.lines;
      return smooth(0.22, 0.95, 0.75 * noise(7 * x + 43.5, z, o.seed, 0, DEEP) + 0.25 * noise(17 * x + 15.5, 2 * z, o.seed + 1, 0, 2 * DEEP));
    };
    // Where a line stands and how high its hills may be, `near` being 0 at the horizon and 1 at the foot of the picture.
    const foot = (near) => H * mix(HORIZON, FOOT, near ** 1.25), highest = (near) => H * o.height * mix(0.55, 1, near);
    let past = 1; // from here on not even the highest hill is in the picture
    while (foot(past) - highest(past) < H + LINE) past += 0.05;
    return perFrame(g, (t) => {
      const cells = new Float32Array(COLS * ROWS), hidden = new Float32Array(COLS).fill(Infinity); // y from which on the hills in front cover each column
      const gone = o.speed * t * o.lines, first = Math.floor(gone + 1e-9), part = Math.max(0, gone - first);
      for (let j = Math.ceil(past * o.lines); j >= 0; j--) { // the nearest first
        const near = (j + part) / o.lines, base = foot(near), light = smooth(0, 0.12, near) * mix(0.3, 1, Math.min(1, near));
        const tall = highest(near), wide = near < 1 ? mix(1.5, 0.8, near) : 0.8 / near; // the far ones are seen wider apart
        const top = (col) => base - tall * land((((col + 0.5) * PX) / W - 0.5) * wide, j - first);
        let before = top(-1);
        for (let col = 0; col < COLS; col++) {
          const y = top(col), high = Math.min(y, before), low = Math.max(y, before);
          for (let row = Math.max(0, Math.floor((high - LINE - y0) / PY)); row < ROWS; row++) {
            const at = y0 + (row + 0.5) * PY;
            if (at > low + LINE || at > hidden[col]) break;
            const v = light * ink(at < high ? high - at : at > low ? at - low : 0), k = row * COLS + col;
            if (v > cells[k]) cells[k] = v;
          }
          hidden[col] = Math.min(hidden[col], y - LINE);
          before = y;
        }
      }
      return cells;
    });
  },
};
