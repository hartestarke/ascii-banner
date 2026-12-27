// scales: rows of overlapping arcs, the Japanese seigaiha. Rings travel outwards
// in every scale, and light passes over them all.
import { STROKES } from "./looks.mjs";
import { TAU, clamp, frac, pen, perFrame, smooth } from "./util.mjs";

const RIM = 3.4, RING = 2.7; // px: the edge of a scale, and the rings in it
const LIGHT = { x: 1.1, y: -1.6 }; // cycles per banner width

export default {
  defaults: {
    size: 0.105, // how far a scale's rim is from its middle, fraction of the banner width
    rings: 3, // in each scale; 0 = none
    speed: 1, // rings that leave a scale per loop, an integer; below 0 = they come in
    light: 1, // waves of light per loop, an integer
  },
  inside: { size: 0.08, rings: 2 },
  ramp: ".: -~ += *o O0 #@",
  bands: 3,
  gamma: 1,
  look: STROKES,
  validate(o, v) {
    v.check(o.size >= 0.01 && o.size <= 1, "size", `must be from 0.01 to 1, got ${o.size}`);
    v.int("rings", 0);
    for (const key of ["speed", "light"]) v.int(key, null, "a part of one jumps at the loop seam");
  },
  make(g, o) {
    const { COLS, ROWS, PX, PY, W, y0 } = g, R = o.size * W, step = R / 2;
    const rim = pen(g, RIM), ring = pen(g, RING), N = COLS * ROWS;
    // What stands still: how far a sample is from the middle of its scale, its rim, and where the light finds the scale.
    const out = new Float32Array(N), rims = new Float32Array(N), at = new Float32Array(N);
    for (let row = 0, k = 0; row < ROWS; row++)
      for (let col = 0; col < COLS; col++, k++) {
        const x = (col + 0.5) * PX, y = y0 + (row + 0.5) * PY;
        // Each row of scales lies over the one above it, so the lowest that reaches up here is the one to see.
        for (let j = Math.floor(y / step) + 2; ; j--) {
          const shift = j & 1 ? R : 0, sx = 2 * R * Math.round((x - shift) / (2 * R)) + shift, sy = j * step, r = Math.hypot(x - sx, y - sy);
          if (r > R) continue;
          out[k] = r / R;
          rims[k] = rim(R - r);
          at[k] = (LIGHT.x * sx + LIGHT.y * sy) / W;
          break;
        }
      }
    return perFrame(g, (t) => {
      const cells = new Float32Array(N);
      for (let k = 0; k < N; k++) {
        const light = 0.5 + 0.5 * Math.sin(TAU * (at[k] - o.light * t)), r = out[k];
        let v = rims[k] * (0.3 + 0.7 * light);
        if (o.rings) {
          const phase = frac(r * o.rings - o.speed * t), far = (Math.min(phase, 1 - phase) * R) / o.rings;
          v = Math.max(v, ring(far) * (0.1 + 0.6 * light * light) * smooth(0.1, 0.25, r) * smooth(1, 0.86, r));
        }
        cells[k] = clamp(v);
      }
      return cells;
    });
  },
};
