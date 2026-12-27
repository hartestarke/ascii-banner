// strings: straight strings between turning rings. Each ring is turned against
// the next, so the strings cross over to a waist halfway.
import { STROKES } from "./looks.mjs";
import { TAU, perFrame, stroke } from "./util.mjs";

const LINE = 2; // px
const REACH = 0.92; // of the rings, of the height
const FAR = 0.14; // brightness of a string at the back, 1 in front

export default {
  defaults: {
    spans: 4, // from ring to ring over the width
    strings: 12,
    twist: 0.33, // turns from one ring to the next: 0 = a tube, 0.5 = the strings meet in one point
    speed: 3, // strings that pass per loop, an integer; below 0 = the other way
  },
  inside: { spans: 8 },
  ramp: ".: -~ += *o O0 #@",
  bands: 3,
  gamma: 1,
  look: STROKES,
  validate(o, v) {
    v.posInt("spans");
    v.int("strings", 2);
    v.check(o.twist >= -0.5 && o.twist <= 0.5, "twist", `must be from -0.5 to 0.5, got ${o.twist}`);
    v.int("speed", null, "a part of a string jumps at the loop seam");
  },
  make(g, o) {
    const long = g.W / o.spans, mid = g.H / 2, r = (REACH * g.H) / 2;
    const light = (a) => FAR + (1 - FAR) * (0.5 + 0.5 * Math.cos(a)) ** 2.2;
    return perFrame(g, (t) => {
      const cells = new Float32Array(g.COLS * g.ROWS);
      for (let span = 0; span < o.spans; span++)
        for (let i = 0; i < o.strings; i++) {
          const a = TAU * ((i + o.speed * t) / o.strings + span * o.twist), b = a + TAU * o.twist;
          stroke(cells, g, span * long, mid + r * Math.sin(a), (span + 1) * long, mid + r * Math.sin(b), LINE, light(a), light(b));
        }
      return cells;
    });
  },
};
