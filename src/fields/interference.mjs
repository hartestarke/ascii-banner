// interference: two ring gratings whose centres orbit the middle in mirror
// image; their product beats into moiré bands that open as the centres part
// and close as they meet.
import { TAU, beside, space } from "./util.mjs";
import { GLYPH_SETS } from "../glyphsets.mjs";

export default {
  defaults: {
    x: null, // centre, fractions of the banner's width and height; null = where the text is not
    y: null,
    spacing: 0.08, // ring spacing, banner widths
    orbit: 0.15, // orbit radius, banner widths
    cycles: 1, // orbits per loop
  },
  inside: { spacing: 0.05, orbit: 0.3 },
  ramp: GLYPH_SETS.classic,
  bands: 3,
  validate(o, v) {
    v.spot();
    v.positive("spacing");
    v.nonNeg("orbit");
    v.int("cycles", null, "orbits per loop");
  },
  place: beside(0.76, 0.5),
  focus: (g, o) => ({ x: o.x * g.W, y: o.y * g.H, radius: 0.04 * g.W, squash: 0.35, cos: 1, sin: 0, spin: 1 }),
  make(g, o) {
    const sp = space(g);
    const { cx, cy } = sp.at(o);
    return (col, row, f) => {
      const x = sp.x(col), y = sp.y(row), t = f / g.NF;
      const a = TAU * o.cycles * t;
      // a flat ellipse for a wide, short banner; mirrored across the vertical
      // axis, so the gap swings 0 → 2·orbit → 0
      const dx = o.orbit * Math.cos(a), dy = o.orbit * 0.35 * Math.sin(a);
      const r1 = Math.hypot(x - (cx + dx), y - (cy + dy));
      const r2 = Math.hypot(x - (cx - dx), y - (cy + dy));
      // positive lobes only, narrowed: fewer lit cells, a lighter file
      return Math.max(0, Math.cos((TAU * r1) / o.spacing) * Math.cos((TAU * r2) / o.spacing)) ** 1.4;
    };
  },
};
