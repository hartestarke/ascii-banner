// braid: ropes plaited across the banner, over and under each other, the strands
// of each laid at a slant.
import { STROKES } from "./looks.mjs";
import { TAU, frac, pen, perFrame, space } from "./util.mjs";

const EDGE = 3.4, GAP = 7; // px: a rope's outline, and what the rope above keeps clear beside it
const SWING = 0.66; // how far the ropes go, of half the height
const LAY = 23; // strands seen along one swing
const STRAND = 0.12; // how wide the line between two strands is, of their distance

/**
 * Whether rope i lies over rope k of n at `turn` (rope i swings at the angle turn + i/n of a turn).
 * The order of two ropes holds all through a crossing and changes, if it does, where they are farthest
 * apart, halfway to the next one. This order takes every rope over and under by turns.
 */
export function over(i, k, n, turn) {
  if (i < k) return !over(k, i, n, turn);
  const even = (i - k) % 2 === 0;
  return Math.sin(turn + (Math.PI * (i + k)) / n) > 0 || n % 2 ? even : !even;
}
/** The same as a depth, -1 to 1, that changes softly along a rope at angle `a` of its swing. */
const depth = (a, n) => -Math.cos(n * (a - Math.PI / 2)) * Math.cos(a);

export default {
  defaults: {
    ropes: 3,
    swings: 1.5, // of each over the width
    speed: 1, // swings per loop, an integer; below 0 = the other way
    size: 0.25, // how thick a rope is, of the height
  },
  inside: { swings: 2.5, size: 0.3 },
  ramp: ".: -~ += *o O0 #@",
  bands: 3,
  gamma: 1,
  look: STROKES,
  validate(o, v) {
    v.int("ropes", 2);
    v.positive("swings");
    v.int("speed", null, "a part of a swing jumps at the loop seam");
    v.fraction("size");
  },
  make(g, o) {
    const { COLS, ROWS, W, H } = g, at = space(g), outline = pen(g, EDGE), half = (o.size * H) / 2;
    const swing = (SWING * H) / 2, steep = (swing * TAU * o.swings) / W;
    return perFrame(g, (t) => {
      const cells = new Float32Array(COLS * ROWS);
      for (let col = 0; col < COLS; col++) {
        const turn = TAU * (o.swings * at.x(col) + o.speed * t);
        const ropes = Array.from({ length: o.ropes }, (_, i) => {
          const a = turn + (TAU * i) / o.ropes;
          return { i, mid: H / 2 + swing * Math.sin(a), lean: Math.hypot(1, steep * Math.cos(a)), near: depth(a, o.ropes), lay: (a / TAU) * LAY + i / o.ropes };
        });
        for (let row = 0; row < ROWS; row++) {
          const y = at.y(row) * W;
          let top = null; // the rope to see here
          for (const rope of ropes) if (Math.abs(y - rope.mid) <= (half + GAP) * rope.lean && (!top || over(rope.i, top.i, o.ropes, turn))) top = rope;
          if (!top) continue;
          const off = (y - top.mid) / top.lean, far = Math.abs(off), round = off / half, light = 0.5 + 0.5 * top.near;
          const strand = far < half ? Math.max(0, 1 - Math.abs(frac(top.lay + 0.9 * round + 0.25 * round ** 3) - 0.5) / STRAND) : 0;
          cells[row * COLS + col] = Math.max(outline(far - half) * (0.55 + 0.45 * light), Math.min(1, 2 * strand) * (0.18 + 0.5 * light) * (1 - 0.35 * round * round));
        }
      }
      return cells;
    });
  },
};
