// eye: a reptile's eye that watches the text. Once a loop it turns to the
// letters, its pupil draws tight, it turns back and blinks. Without text it
// looks to one side and then to the other.
import { TAU, beside, clamp, mix, noise, rnd, smooth } from "./util.mjs";
import { GLYPH_SETS } from "../glyphsets.mjs";

// The eye in units of 1/240 of the banner's height at size 1, x right and y
// down from its centre: half the width of the opening, how far the lids part
// up and down, the iris, how much the corner by the text hangs.
const HALF = 270, UP = 133, DOWN = 107, IRIS = 116, LEAN = 20;
const REST = 14, GAZE = 55; // how far the iris stands off the middle at rest, and turns to the text
const TURN = [0.16, 0.22], BACK = [0.72, 0.78]; // the loop's share when it turns to the text, and back
const BLINK = { at: 0.94, reach: 0.045 }; // the lid falls and rises within this much of the loop either side
const SCALES = { near: 24, far: 54, reach: 150 }; // size of the skin's scales at the lids and away from them
const GLINT = { x: -50, y: -46, rx: 17, ry: 13 }; // the light caught in the cornea, off the eye's centre

/** Which way the text lies from the eye, as make() draws it: at the left (field.flip turns it), or above or below; null = no text. */
function textSide({ taglines, tagline }) {
  if (!taglines.length) return null;
  return tagline.x === 0.5 && tagline.width === "full" && tagline.y !== 0.5 ? { x: 0, y: tagline.y < 0.5 ? -0.5 : 0.5 } : { x: -1, y: 0 };
}

export default {
  defaults: {
    x: null, // centre, fractions of the banner's width and height; null = where the text is not
    y: null,
    size: 0.69, // height of the open eye as a fraction of the banner's
    slit: 1, // 1 = a reptile's slit, 0 = a round pupil
    pupil: 0.17, // half the pupil's width in the iris' radius at rest; it draws tight on the text
    look: 1, // how far it turns to the text; 0 = it stares ahead
    blinks: 1, // 1 = it blinks once a loop, 0 = never
    skin: 1, // brightness of the scales around it; 0 = the eye alone
    seed: 1,
  },
  ramp: GLYPH_SETS.classic,
  bands: 3,
  gamma: 1,
  validate(o, v) {
    v.spot();
    v.positive("size");
    v.unit("slit");
    v.check(o.pupil > 0 && o.pupil < 0.8, "pupil", `must be within (0, 0.8), got ${o.pupil}`);
    v.unit("look");
    v.oneOf("blinks", [0, 1]);
    v.unit("skin");
    v.int("seed");
  },
  scene: true,
  place: beside(0.75),
  /** Letters fall into the pupil. */
  focus: (g, o) => ({ x: o.x * g.W, y: o.y * g.H, radius: 0.06 * o.size * g.H, squash: 0.5, cos: 1, sin: 0, spin: 1 }),
  make(g, o, cfg) {
    const { COLS, ROWS, PX, PY, y0, W, H, NF } = g;
    const unit = (o.size * H) / 240;
    const side = textSide(cfg);
    const n = (k) => o.seed * 64 + k; // seeds of the noises

    // The skin does not move, so it is worked out once: per sample its light,
    // and its distance from the open eye's edge for the lids' rims.
    const X = (col) => ((col + 0.5) * PX - o.x * W) / unit;
    const Y = (col, row) => (y0 + (row + 0.5) * PY - o.y * H) / unit + (LEAN * X(col)) / HALF;
    const scale = (x, y) => { // Voronoi cells in offset rows: distance to the border, to the centre, and the cell's own number
      const i = Math.floor(x), j = Math.floor(y);
      let a = 9, b = 9, id = 0;
      for (let v = -1; v <= 1; v++)
        for (let u = -1; u <= 1; u++) {
          const p = i + u + 0.5 + 0.62 * (rnd(n(1), i + u, j + v) - 0.5) + ((j + v) & 1 ? 0.25 : -0.25);
          const d = Math.hypot(x - p, y - (j + v + 0.5 + 0.5 * (rnd(n(2), i + u, j + v) - 0.5)));
          if (d < a) [a, b, id] = [d, a, rnd(n(3), i + u, j + v)];
          else if (d < b) b = d;
        }
      return [b - a, a, id];
    };
    const skin = new Float32Array(COLS * ROWS);
    const reach = Math.min(HALF * 1.75, (o.x * W) / unit); // it fades out towards the text
    for (let row = 0; o.skin && row < ROWS; row++)
      for (let col = 0; col < COLS; col++) {
        const x = X(col), y = Y(col, row), u = Math.abs(x) / HALF;
        const lid = u < 1 ? (y < 0 ? UP * (1 - u * u) ** 0.72 : DOWN * (1 - u * u) ** 0.9) : 0;
        const off = u < 1 ? Math.max(0, Math.abs(y) - lid) : Math.hypot((u - 1) * HALF, y * 0.8);
        const size = mix(SCALES.near, SCALES.far, smooth(0, SCALES.reach, off));
        const [border, centre, id] = scale(x / size, (y * 1.15) / (size * 0.72));
        const bump = smooth(0.06, 0.16, border) * smooth(0.75, 0.05, centre) * (0.6 + 0.6 * id);
        const lit = 0.5 + 0.55 * smooth(90, -130, y); // from above
        skin[row * COLS + col] = o.skin * bump * lit * Math.exp(-off / 130) * smooth(reach, reach * 0.45, Math.abs(x));
      }

    const pose = (f) => {
      const t = f / NF, on = smooth(...TURN, t) - smooth(...BACK, t);
      const half = smooth(0.44, 0.5, t); // without text: one side, then the other
      const x = side ? mix(side.x ? REST : 0, side.x * GAZE, on * o.look) : on * o.look * mix(-GAZE, GAZE, half) * 0.8;
      return {
        x, y: side ? side.y * GAZE * on * o.look : 0,
        open: 1 - o.blinks * smooth(BLINK.reach, 0.005, Math.abs(t - BLINK.at)),
        pupil: IRIS * o.pupil * (1 - 0.5 * on * o.look + 0.07 * Math.sin(TAU * 3 * t)),
      };
    };
    let at = null, p = null;
    return (col, row, f) => {
      if (f !== at) [at, p] = [f, pose(f)];
      const x = X(col), y = Y(col, row), u = x / HALF;
      const e = Math.max(0, 1 - u * u);
      const low = DOWN * e ** 0.9;
      const top = e ** 0.72 * mix(DOWN * 0.6, -UP, p.open); // the upper lid comes down
      const inside = e > 0 && y > top && y < low;
      const edge = e > 0 ? Math.min(Math.abs(y - top), Math.abs(y - low)) : Math.hypot((Math.abs(u) - 1) * HALF, y);
      const rim = Math.exp(-((edge / 4.6) ** 2)) * (0.5 + 0.5 * e);
      if (!inside) {
        const fold = y < top && e > 0 ? 0.42 * e * Math.exp(-(((top - y - 22) / 4.5) ** 2)) : 0;
        return Math.min(1, Math.max(rim, fold, y > -UP * e ** 0.72 && e > 0 && y < 0 ? 0.3 * skin[row * COLS + col] + 0.12 : skin[row * COLS + col]));
      }
      const shade = smooth(0, 38, y - top) * smooth(0, 13, low - y); // of the lids
      const dx = x - p.x, dy = y - p.y, r = Math.hypot(dx, dy), q = r / IRIS;
      if (q >= 1) return Math.max(rim, 0.05 * noise(x / 23, y / 7, n(4)) * shade);
      const glint = ((x - p.x * 0.35 - GLINT.x) / GLINT.rx) ** 2 + ((y - GLINT.y) / GLINT.ry) ** 2;
      if (glint < 2.4 && p.open > 0.7) return glint < 1 ? 1 : 0; // in a dark ring, or it drowns in the iris
      // the pupil's edge at this height: a slit drawn out to 0.9 of the iris, or a circle
      const tall = mix(p.pupil * 1.6, IRIS * 0.9, o.slit);
      const wide = mix(p.pupil * 1.6, p.pupil, o.slit) * clamp(1 - (dy / tall) ** 2) ** mix(0.5, 0.6, o.slit);
      const out = o.slit > 0.5 ? Math.abs(dx) - wide : r - p.pupil * 1.6;
      if (out < 0) return 0;
      const a = Math.atan2(dy, dx) / TAU; // fibres run out from the pupil, whole ones round the iris
      const fibre = 0.6 * noise(a * 46, q * 2.2, n(5), 46) + 0.4 * noise(a * 104, q * 4, n(6), 104);
      const patch = smooth(0.35, 0.6, noise(a * 17, q * 3.2, n(7), 17));
      const light = mix(1.1, 0.72, smooth(0.15, 0.8, q)) * (0.5 + 0.95 * smooth(0.3, 0.6, fibre)) * (0.78 + 0.22 * patch);
      const ring = 0.45 * Math.exp(-(((q - 0.9) / 0.07) ** 2)); // round the iris, inside its dark edge
      return Math.max(rim, clamp((light + ring + 0.9 * Math.exp(-out / 7)) * (1 - 0.85 * smooth(0.95, 1, q))) * mix(0.35, 1, shade));
    };
  },
};
