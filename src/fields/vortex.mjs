// vortex: a polar spiral, sin(angle·arms + ln(r)·twist − 2π·cycles·t),
// turning about its centre.
import { TAU, beside, space } from "./util.mjs";
import { GLYPH_SETS } from "../glyphsets.mjs";

// Banner widths: closer to the centre the arms wind tighter than the grid can
// draw, so they fade to dark there instead of aliasing into noise.
const CORE = 0.06;

export default {
  defaults: {
    x: null, // centre, fractions of the banner's width and height; null = where the text is not
    y: null,
    arms: 3, // integer, or the arms tear along one angle
    twist: 5, // radians of phase per e-fold of radius; 0 = straight spokes
    cycles: 1, // turns per loop
  },
  ramp: GLYPH_SETS.classic,
  bands: 3,
  validate(o, v) {
    v.spot();
    v.posInt("arms");
    v.check(Number.isFinite(o.twist), "twist", `must be a finite number, got ${o.twist}`);
    v.int("cycles", null, "turns per loop");
  },
  place: beside(0.76, 0.5),
  /** Letters swirl the way the arms turn, in the banner's plane. */
  focus: (g, o) => ({ x: o.x * g.W, y: o.y * g.H, radius: CORE * g.W, squash: 1, cos: 1, sin: 0, spin: o.cycles < 0 ? 1 : -1 }),
  make(g, o) {
    const sp = space(g);
    const { cx, cy } = sp.at(o);
    return (col, row, f) => {
      const x = sp.x(col) - cx, y = sp.y(row) - cy, t = f / g.NF;
      const r = Math.hypot(x, y);
      const core = Math.min(1, r / CORE);
      const a = Math.atan2(y, x);
      const s = Math.sin(a * o.arms + Math.log(Math.max(r, 1e-6)) * o.twist - TAU * o.cycles * t);
      // arms only, narrowed so the gaps stay blank; the swirl fades out
      // towards the banner ends
      return Math.max(0, s) ** 2 * core * core * Math.exp(-((r / 0.3) ** 2));
    };
  },
};
