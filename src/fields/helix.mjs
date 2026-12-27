// helix: a double helix turning across the whole banner, rungs between its strands.
import { STROKES } from "./looks.mjs";
import { TAU, frac, smooth, space } from "./util.mjs";

const STRAND = 0.022; // how thick a strand is, in banner widths
const FAR = 0.25; // brightness of a strand at its farthest, 1 at its nearest
const RUNG = 0.4; // of the rungs

export default {
  defaults: {
    turns: 2, // over the width
    speed: 2, // turns per loop, an integer; below 0 = the other way
    size: 0.8, // of the height
    rungs: 13, // to a turn; 0 = none
  },
  inside: { turns: 5 },
  ramp: ".: -~ += *o O0 #@",
  bands: 3,
  gamma: 1,
  look: { ...STROKES, fontSize: 10, rowPitch: 12 },
  validate(o, v) {
    v.positive("turns");
    v.int("speed", null, "a part of a turn jumps at the loop seam");
    v.fraction("size");
    v.int("rungs", 0);
  },
  make(g, o) {
    const at = space(g), reach = o.size * at.cy;
    const rungs = o.turns * o.rungs, thin = (rungs * g.PX) / g.W; // a rung is one sample wide
    return (col, row, f) => {
      const angle = TAU * (o.turns * at.x(col) + (o.speed * f) / g.NF), y = at.y(row) - at.cy;
      const strand = (a) => smooth(STRAND, 0, Math.abs(y - reach * Math.sin(a))) * (FAR + (1 - FAR) * (0.5 + 0.5 * Math.cos(a)));
      const rung = frac(rungs * at.x(col)) < thin && Math.abs(y) < reach * Math.abs(Math.sin(angle)) ? RUNG : 0;
      return Math.max(strand(angle), strand(angle + Math.PI), rung);
    };
  },
};
