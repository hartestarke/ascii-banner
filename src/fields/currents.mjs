// currents: strokes carried along by a slow stream, each on a path of its own
// that it runs down once a loop.
import { STROKES } from "./looks.mjs";
import { frac, mix, noise, perFrame, rnd, stroke } from "./util.mjs";

const LINE = 2.1; // px
const STEPS = 64, STEP = 0.016; // of a path, and how long one is where the stream runs at full speed, in banner heights
const TALL = 240; // px: strokes are LINE wide on any banner, so one taller than this needs more of them to look as full
const SLOW = 0.25; // added to its speed, so a stroke gets on in still water too

export default {
  defaults: {
    strokes: 230, // on a banner 880 × 240; a larger one gets more
    length: 0.6, // of a stroke, of its path
    swirl: 1, // how much smaller the eddies are, 0.5 = twice as wide
    seed: 4,
  },
  inside: { strokes: 420, swirl: 1.5 },
  ramp: ".: -~ += *o O0 #@",
  bands: 3,
  gamma: 1,
  look: STROKES,
  validate(o, v) {
    v.posInt("strokes");
    v.fraction("length");
    v.positive("swirl");
    v.int("seed");
  },
  make(g, o) {
    const { W, H } = g, wide = W / H, tail = o.length * STEPS;
    // The stream follows the lines of equal height of this, so it neither parts nor piles up; the last term is its way on.
    const height = (x, y) => 1.6 * noise(1.15 * o.swirl * x, 1.5 * o.swirl * y, o.seed) + 0.45 * noise(2.6 * o.swirl * x + 9, 2.8 * o.swirl * y, o.seed + 3) - 0.55 * y;
    const slope = (x, y, dx, dy) => (height(x + dx, y + dy) - height(x - dx, y - dy)) / 0.02;
    const paths = Array.from({ length: Math.max(1, Math.round(((o.strokes * wide * 3) / 11) * Math.max(1, H / TALL))) }, (_, k) => {
      let x = mix(-0.5, wide + 0.1, rnd(o.seed, 1, k)), y = mix(-0.05, 1.05, rnd(o.seed, 2, k));
      const points = [[x * H, y * H]];
      for (let n = 0; n < STEPS; n++) {
        const u = -slope(x, y, 0, 0.01), v = slope(x, y, 0.01, 0), by = STEP / (SLOW + Math.hypot(u, v));
        x += u * by;
        y += v * by;
        points.push([x * H, y * H]);
      }
      return { points, start: rnd(o.seed, 3, k), light: mix(0.45, 1, rnd(o.seed, 4, k)) };
    });
    return perFrame(g, (t) => {
      const cells = new Float32Array(g.COLS * g.ROWS);
      for (const { points, start, light } of paths) {
        const head = frac(t + start) * (STEPS + tail);
        for (let n = Math.max(0, Math.ceil(head - tail)); n < Math.min(STEPS, head); n++) // brightest at its head, and faint where the path begins and ends
          stroke(cells, g, ...points[n], ...points[n + 1], LINE, light * Math.sqrt(1 - (head - n) / tail) * Math.sin((Math.PI * (n + 1)) / (STEPS + 1)) ** 0.4);
      }
      return cells;
    });
  },
};
