// jellyfish: a sea nettle swimming by whole pulses per loop. The bell is a thin
// shell in three dimensions, as bright as it is thick to look through; its arms
// and tentacles are chains towed through the water, so they trail along the way
// it came. A smaller one swims far off, specks drift past.
import { TAU, beside, clamp, dot, frac, mix, perFrame, rnd, smooth } from "./util.mjs";
import { GLYPH_SETS } from "../glyphsets.mjs";

// Lengths are in half widths of the bell at rest, times in loops.
const PITCH = 0.42; // radians the bell's top leans to the eye: its near wall and rim cover the roots of the arms
const TURN = 0.13; // radians its heading swings either way
const AHEAD = 1.15, MOUTH = 0.5; // from the middle of the whole animal to the bell, and from there back to its mouth
const STROKE = 0.3, LAG = 0.12; // share of a pulse in which the bell draws in; how much later its rim does
const OPEN = { wide: 1.06, high: 0.66 }, DRAWN = { wide: 0.68, high: 0.98 };
const CURL = 1.68; // radians from the bell's top to its rim: past a quarter turn, the rim curls in
const RINGS = 90, SPOKES = 288, STRIPES = 10, LAPPETS = 24; // the shell's points down and round it; its markings
const EXPOSURE = 0.35, BACK = 0.12; // how fast thickness turns to light; the far wall's share, seen through the near one
const SPEED = 4.2, SINK = 0.5; // it swims per loop, and what trails behind sinks
const NODES = 34, ARMS = 4, ARM = 3.1, TENTACLE = 4.4; // links and length of the chains
const STEPS = 320, WARM = 3; // steps per loop the chains are towed in, and loops before the film
const FADE = 0.15; // share of the loop over which the chains' last places pass into their first
const FAR = [ // the others: place from the bell of the first, size, light, heading, phase
  { x: 1.5, y: 0.85, size: 0.28, light: 0.7, tilt: 0, phase: 0.6 },
  { x: -2.6, y: -0.5, size: 0.2, light: 0.45, tilt: 10, phase: 0.25 },
];

const squeeze = (t) => {
  const p = frac(t);
  return p < STROKE ? smooth(0, STROKE, p) : 1 - smooth(STROKE, 1, p);
};

export default {
  defaults: {
    x: null, // the middle of it, tentacles and all, fractions of the banner's width and height; null = where the text is not
    y: null,
    size: 0.64, // width of the bell as a fraction of the banner's height
    tilt: 66, // degrees its heading leans off straight up; what it trails points towards the text
    pulses: 3, // whole strokes per loop
    tentacles: 14,
    others: 1, // smaller ones far off, 0 to 2
    snow: 120, // specks drifting by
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
  scene: true,
  place(text) {
    const at = beside(0.73)(text);
    return { ...at, y: Math.max(at.y, 0.47) }; // its bell is above its middle, and must stay in the banner
  },
  /** Letters are drawn up its trail to the mouth, under the rim. */
  focus: (g, o) => ({ ...bellAt(g, o, AHEAD - MOUTH), radius: 0.08 * o.size * g.H, squash: 0.45, cos: 1, sin: 0, spin: 1 }),
  make(g, o, cfg) {
    const { COLS, ROWS, PX, PY, y0, W, H, NF } = g;
    const half = (o.size * H) / 2;
    const at = bellAt(g, o);
    const phases = cfg.field.fps ? Array.from({ length: NF + 1 }, (_, f) => f / NF) : [cfg.field.stillAt / cfg.field.loopSeconds];
    const swimmers = [{ ...at, r: half, light: 1, tilt: o.tilt, phase: 0, key: 0, strands: o.tentacles },
      ...FAR.slice(0, o.others).map((far, k) => ({
        ...far, x: at.x + far.x * half, y: at.y + far.y * half, r: far.size * half, tilt: o.tilt + far.tilt, key: k + 1, strands: Math.ceil(o.tentacles / 3),
      }))].map((s) => ({ ...s, pose: pose(s, o), film: null }));

    const water = (buf, t) => {
      const [ax, ay] = axes(o.tilt, 0).up;
      for (let k = 0; k < o.snow; k++) {
        const r = (slot) => rnd(o.seed, 99, k, slot);
        const near = 0.35 + 0.65 * r(1), p = frac(r(2) + t * (2 + (k % 2))), gone = (p - 0.5) * SPEED * half * near * 0.5;
        dot(buf, g, r(3) * W - ax * gone, r(4) * H - ay * gone, 0, Math.sin(Math.PI * p) * mix(0.1, 0.34, near * r(5)));
      }
    };

    return perFrame(g, (t) => {
      const lines = new Float32Array(COLS * ROWS), depth = new Float32Array(COLS * ROWS);
      water(lines, t);
      for (const s of [...swimmers].reverse()) {
        s.film ??= tow(s, o, phases);
        const chains = s.film(t), px = (p) => s.x + p[0] * s.r, py = (p) => s.y + p[1] * s.r;
        chains.forEach(({ arm, at: P }, k) => {
          for (let n = 0; n < NODES - 1; n++) {
            const x = px(P[n]), y = py(P[n]), dx = px(P[n + 1]) - x, dy = py(P[n + 1]) - y;
            const parts = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (0.7 * Math.min(PX, PY))));
            for (let m = 0; m < parts; m++) {
              const q = (n + m / parts) / (NODES - 1), a = m / parts;
              if (arm) { // a ruffled ribbon: thick and thin along its length, frayed at the edge
                const fold = Math.sin(q * 62 + k * 2.1 - TAU * o.pulses * t), wide = 0.13 * (1 - q) ** 0.6 * (0.68 + 0.32 * fold) * smooth(0, 0.08, q + 0.03);
                dot(lines, g, x + dx * a, y + dy * a, wide * s.r, s.light * mix(1, 0.42, q) * (0.72 + 0.28 * fold));
              } else dot(lines, g, x + dx * a, y + dy * a, 0.012 * s.r, s.light * mix(0.92, 0.3, q ** 0.8));
            }
          }
        });
        shell(depth, s, t);
      }
      for (let i = 0; i < lines.length; i++) lines[i] = Math.max(lines[i] * (1 - Math.min(1, 1.6 * depth[i])), 1 - Math.exp(-EXPOSURE * depth[i]));
      return lines;
    });

    /** Adds a bell's thickness along the line of sight, sample by sample, to `depth`. */
    function shell(depth, s, t) {
      const { up, side, out } = s.pose(t).axes;
      const rings = s.key ? RINGS / 3 : RINGS, spokes = s.key ? SPOKES / 3 : SPOKES;
      for (let i = 0; i < rings; i++) {
        const d = (i + 0.5) / rings, [wide, high] = profile(s.pose(t).beat, d);
        for (let j = 0; j < spokes; j++) {
          const phi = (TAU * (j + 0.5 * (i & 1))) / spokes, cos = Math.cos(phi), sin = Math.sin(phi);
          const down = high - (d > 0.9 ? 0.045 * (1 + Math.cos(LAPPETS * phi)) * ((d - 0.9) / 0.1) : 0);
          const X = wide * cos, Z = wide * sin, near = Math.sin(d * CURL) * (sin * out[2] + cos * side[2]) + Math.cos(d * CURL) * up[2] > 0;
          const x = (s.x + (X * side[0] + down * up[0] + Z * out[0]) * s.r) / PX - 0.5, y = (s.y + (X * side[1] + down * up[1] + Z * out[1]) * s.r - y0) / PY - 0.5;
          const c = Math.floor(x), r = Math.floor(y);
          if (c < 0 || r < 0 || c >= COLS - 1 || r >= ROWS - 1) continue;
          const stripe = Math.abs(Math.cos((STRIPES / 2) * phi)) ** 10 * smooth(0.2, 0.5, d);
          const mass = s.light * (near ? 1 : BACK) * (0.5 + 0.9 * smooth(0.4, 0, d) + 2.4 * stripe + 9 * smooth(0.94, 1, d)) * (wide * s.r * s.r * TAU * 1.5) / (rings * spokes * PX * PY);
          const a = x - c, b = y - r, k = r * COLS + c;
          depth[k] += mass * (1 - a) * (1 - b); depth[k + 1] += mass * a * (1 - b);
          depth[k + COLS] += mass * (1 - a) * b; depth[k + COLS + 1] += mass * a * b;
        }
      }
    }
  },
};

/** The bell's centre in banner px: ahead of (x, y) along its heading. */
function bellAt(g, o, ahead = AHEAD) {
  const { up } = axes(o.tilt, 0), half = (o.size * g.H) / 2;
  return { x: o.x * g.W + ahead * up[0] * half, y: o.y * g.H + ahead * up[1] * half };
}

/** Screen directions, x right, y down, z to the eye, of a swimmer heading `tilt` degrees off up plus `turn` radians. */
function axes(tilt, turn) {
  const a = (tilt * TAU) / 360 + turn, sin = Math.sin(a), cos = Math.cos(a), p = Math.cos(PITCH), q = Math.sin(PITCH);
  return { up: [sin * p, -cos * p, q], side: [cos, sin, 0], out: [-sin * q, cos * q, p] };
}

/** How a swimmer is held at loop time t: its axes, and how far into its pulse it is. */
const pose = (s, o) => (t) => ({ beat: o.pulses * t + s.phase, axes: axes(s.tilt, TURN * Math.sin(TAU * (t + s.phase))) });

/** [radius, height] of the shell at d of the way from its top to its rim. */
function profile(beat, d) {
  const drawn = squeeze(beat - LAG * d) * mix(0.55, 1, d), a = d * CURL;
  return [mix(OPEN.wide, DRAWN.wide, drawn) * Math.sin(a), mix(OPEN.high, DRAWN.high, drawn) * Math.cos(a)];
}

/** Tows the arms and tentacles through the water: t → [{ arm, at: NODES × [x, y] from the bell's centre }]. */
function tow(s, o, phases) {
  const r = (k, slot) => rnd(o.seed, 7, s.key, k, slot);
  const chains = [
    ...Array.from({ length: ARMS }, (_, k) => ({ arm: true, phi: TAU * (k + 0.5) / ARMS, link: (ARM * (0.8 + 0.4 * r(k, 1))) / (NODES - 1) })),
    ...Array.from({ length: s.strands }, (_, k) => ({ arm: false, phi: TAU * (k + 0.3 * r(k, 2)) / s.strands, link: (TENTACLE * (0.65 + 0.5 * r(k, 3))) / (NODES - 1) })),
  ].map((c) => ({ ...c, at: null }));
  const root = ({ arm, phi }, { beat, axes: { up, side, out } }) => {
    const [wide, high] = arm ? [0.3, 0.12] : profile(beat, 0.97);
    const X = wide * Math.cos(phi), Z = wide * Math.sin(phi);
    return [0, 1, 2].map((i) => X * side[i] + high * up[i] + Z * out[i]);
  };
  const film = new Map(), key = (t) => Math.round(t * STEPS), wanted = new Set(phases.flatMap((t) => [key(t), key(t) + STEPS]));
  for (let n = -WARM * STEPS; n <= 2 * STEPS; n++) {
    const t = n / STEPS, now = s.pose(t), { up } = now.axes;
    const push = SPEED * (0.45 + 1.5 * squeeze(now.beat - 0.12)) / STEPS;
    for (const [k, c] of chains.entries()) {
      const top = root(c, now);
      c.at ??= Array.from({ length: NODES }, (_, i) => top.map((v, a) => v - up[a] * c.link * i));
      c.at[0] = top;
      for (let i = 1; i < NODES; i++) {
        const p = c.at[i], q = i / NODES;
        const eddy = 0.9 * q * Math.sin(TAU * (0.33 * (p[0] * 0.6 + p[1]) + 2 * t + r(k, 4)));
        for (let a = 0; a < 3; a++) p[a] -= up[a] * push;
        p[0] += (0.35 * eddy) / STEPS;
        p[1] += (SINK * (c.arm ? 1 : 0.7) + eddy) / STEPS;
        // a link gives in length to nothing, and to bending only a little
        const u = c.at[i - 1], v = c.at[Math.max(0, i - 2)];
        if (i > 1) for (let a = 0; a < 3; a++) p[a] += 0.04 * (2 * u[a] - v[a] - p[a]);
        const far = Math.hypot(p[0] - u[0], p[1] - u[1], p[2] - u[2]) || 1;
        for (let a = 0; a < 3; a++) p[a] = u[a] + ((p[a] - u[a]) * c.link) / far;
      }
    }
    if (wanted.has(n)) film.set(n, chains.map((c) => c.at.map(([x, y]) => [x, y])));
  }
  return (t) => {
    const a = film.get(key(t)), b = film.get(key(t) + STEPS), share = clamp(t / FADE);
    return chains.map(({ arm }, k) => ({ arm, at: a[k].map((p, i) => [mix(b[k][i][0], p[0], share), mix(b[k][i][1], p[1], share)]) }));
  };
}
