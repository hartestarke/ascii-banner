// jellyfish: a moon jelly swimming by whole pulses per loop. The bell is a thin
// shell that glows where it is seen edge on; arms and tentacles trail behind
// it, a wave running down them with every pulse. Smaller ones swim far off.
import { TAU, beside, clamp, dot, frac, mix, perFrame, rnd, smooth } from "./util.mjs";
import { GLYPH_SETS } from "../glyphsets.mjs";

// Lengths in units of the bell's half width at rest, x right and y down from
// the middle of its opening, before the tilt.
const DOME = 0.84; // height of the bell
const SQUEEZE = { wide: 1.06, narrow: 0.76, low: 0.84, high: 1.14 }; // the bell's width and height, open and drawn in
const STROKE = 0.32; // share of a pulse the bell takes to draw in; it opens over the rest
const LOBES = 9; // scallops of the rim across the bell
const ORGANS = [[-0.47, -0.3, 0.2], [-0.02, -0.52, 0.25], [0.45, -0.3, 0.2]]; // x, y and radius of the rings in it
const ARMS = 3;
const STEP = 0.016; // distance between the dots a strand is drawn from
const FAR = [ // the others: place from the first one in its half widths, size, brightness, tilt, phase
  { x: 1.62, y: -0.42, size: 0.36, light: 0.55, tilt: 0.3, phase: 0.7 },
  { x: -1.75, y: 0.95, size: 0.24, light: 0.4, tilt: 0.55, phase: 0.35 },
  { x: 1.4, y: 1.0, size: 0.2, light: 0.36, tilt: 0.1, phase: 0.15 },
];

const pulse = (t) => {
  const p = frac(t);
  return p < STROKE ? smooth(0, STROKE, p) : 1 - smooth(STROKE, 1, p);
};

export default {
  defaults: {
    x: null, // centre of the bell, fractions of the banner's width and height; null = where the text is not
    y: null,
    size: 0.92, // width of the bell as a fraction of the banner's height
    tilt: 24, // degrees it leans; its tentacles trail towards the text
    pulses: 2, // whole strokes per loop
    tentacles: 11,
    others: 1, // smaller ones far off, 0 to 3
    snow: 160, // specks sinking through the water
    seed: 1,
  },
  ramp: GLYPH_SETS.classic,
  bands: 3,
  gamma: 1,
  validate(o, v) {
    v.spot();
    v.positive("size");
    v.posInt("pulses");
    v.int("tentacles", 0);
    v.check(Number.isInteger(o.others) && o.others >= 0 && o.others <= FAR.length, "others", `must be an integer from 0 to ${FAR.length}, got ${o.others}`);
    v.int("snow", 0);
    v.int("seed");
  },
  place: beside(0.76),
  /** Letters go up its tentacles into the bell. */
  focus: (g, o) => ({ x: o.x * g.W, y: o.y * g.H, radius: 0.09 * o.size * g.H, squash: 0.45, cos: 1, sin: 0, spin: 1 }),
  make(g, o) {
    const { COLS, ROWS, PX, PY, y0, W, H, NF } = g;
    const half = (o.size * H) / 2;

    function draw(buf, t, { cx, cy, r, light, tilt, phase, key, strands }) {
      const beat = o.pulses * t + phase, p = pulse(beat);
      const a = mix(SQUEEZE.wide, SQUEEZE.narrow, p), b = DOME * mix(SQUEEZE.low, SQUEEZE.high, p);
      const cos = Math.cos(tilt), sin = Math.sin(tilt);
      const rise = 0.08 * Math.sin(TAU * beat + 1); // each stroke carries it forward, then it sinks back
      const put = (x, y, width, v) => {
        const yy = y + rise;
        dot(buf, g, cx + (x * cos - yy * sin) * r, cy + (x * sin + yy * cos) * r, width * r, v * light);
      };

      for (let k = 0; k < strands; k++) {
        const u = ((k + 0.5) / strands) * 2 - 1, long = 1.5 + 1.1 * rnd(o.seed, key, k, 1), lag = 0.35 * rnd(o.seed, key, k, 2);
        let x = u * a * 0.94, y = 0.1 * (1 - u * u);
        for (let s = 0; s < long; s += STEP) {
          const q = s / long;
          x += STEP * (0.6 * q * Math.sin(TAU * (1.4 * q - beat + lag)) + u * mix(0.12, -0.24, p) * (1 - q));
          y += STEP * (0.94 - 0.2 * p * (1 - q));
          put(x, y, mix(0.02, 0.012, q), 1 - 0.62 * q);
        }
      }
      for (let k = 0; k < ARMS; k++) { // frilled arms, broad above and pointed below
        const u = (2 * k) / (ARMS - 1) - 1;
        let x = u * a * 0.2, y = -0.1;
        for (let s = 0; s < 1.45; s += STEP) {
          const q = s / 1.45;
          x += STEP * (0.75 * q * Math.sin(TAU * (1.1 * q - beat + k * 0.13)) + u * 0.1);
          y += STEP;
          const frill = 0.085 * Math.sin(Math.PI * Math.min(1, 1.1 * q + 0.15)) * (0.7 + 0.3 * Math.sin(q * 34 + k * 1.7 - TAU * beat));
          put(x, y, frill, 0.62 * (1 - 0.7 * q));
        }
      }

      const reach = 1.3 * r;
      const from = (v, unit, off) => Math.max(0, Math.floor((v - reach - off) / unit)), to = (v, unit, off, n) => Math.min(n - 1, Math.ceil((v + reach - off) / unit));
      for (let row = from(cy, PY, y0); row <= to(cy, PY, y0, ROWS); row++)
        for (let col = from(cx, PX, 0); col <= to(cx, PX, 0, COLS); col++) {
          const dx = ((col + 0.5) * PX - cx) / r, dy = (y0 + (row + 0.5) * PY - cy) / r;
          const x = dx * cos + dy * sin, y = -dx * sin + dy * cos - rise;
          const u = x / a;
          if (Math.abs(u) >= 1) continue;
          const round = Math.asin(u); // round the bell, from its middle
          const lip = b * (0.15 * (1 - u * u) + 0.035 * Math.cos(round * 2 * LOBES));
          const v = y < 0 ? y / b : (0.35 * y) / b;
          const d = u * u + v * v;
          if (y > lip || d >= 1) continue;
          const shell = Math.min(1, 0.15 / Math.sqrt(1 - d + 0.008));
          const canal = Math.abs(Math.cos(Math.asin(clamp(u / Math.sqrt(1 - Math.min(0.999, v * v)), -1, 1)) * LOBES)) ** 14 * mix(0.1, 0.42, smooth(-1, 0, v));
          let organ = 0;
          for (const [ox, oy, or] of ORGANS) organ = Math.max(organ, Math.exp(-(((Math.hypot(u - ox, (v - oy) * 1.25) - or * 0.75) / 0.045) ** 2)));
          const rim = Math.exp(-(((lip - y) / 0.05) ** 2));
          const i = row * COLS + col;
          // the shell lets a little of what is behind it through
          buf[i] = Math.max(0.35 * buf[i], light * clamp(0.16 + 1.05 * shell + canal + 0.85 * organ + rim));
        }
    }

    const tilt = (o.tilt * TAU) / 360;
    const cx = o.x * W, cy = o.y * H - 0.12 * half; // the whole of it, tentacles too, sits round (x, y)
    return perFrame(g, (t) => {
      const buf = new Float32Array(COLS * ROWS);
      for (let k = 0; k < o.snow; k++) {
        const r = (slot) => rnd(o.seed, 99, k, slot);
        const y = frac(r(1) + t * (1 + (k % 2))), x = r(2) * W + 6 * Math.sin(TAU * (t + r(3)));
        dot(buf, g, x, y * H, 0, 0.1 + 0.24 * r(4) ** 3);
      }
      FAR.slice(0, o.others).forEach((far, k) => draw(buf, t, {
        ...far, cx: cx + far.x * half, cy: cy + far.y * half, r: far.size * half, key: k + 1, strands: Math.ceil(o.tentacles / 3),
      }));
      draw(buf, t, { cx, cy, r: half, light: 1, tilt, phase: 0, key: 0, strands: o.tentacles });
      return buf;
    });
  },
};
