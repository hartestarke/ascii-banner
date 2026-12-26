// blackhole: a black hole and its accretion disc, seen from just above the
// disc. Light is traced backwards from the eye along the paths it takes around
// the hole (Schwarzschild geodesics), which is all it takes for the far side of
// the disc to arch over the shadow and its underside to show below it. Lengths
// are in Schwarzschild radii, r = 1 at the horizon.
//
// The camera stands still, so every sample's rays are traced once and only the
// disc's texture moves.
import { TAU, beside, frac, rnd } from "./util.mjs";

const SHADOW = 2.598; // apparent radius of the hole's shadow: impact parameter 3√3/2
const CAM = 40; // camera distance; far enough that the view is close to parallel
const NEAR = 24; // rays run straight until this close to the hole, and end when back out
const CAPTURED = 1.01;
const MAX_STEPS = 900;
// A third crossing of the disc's plane is the photon ring proper, thinner than a sample.
const MAX_HITS = 2;
const SS = 2; // rays per sample and axis
// The disc's own light hides what is behind it, up to this share.
const OPACITY = 0.75;
const OPACITY_GAIN = 1.6;

// Disc texture, one map per flow phase: value noise over (angle, log radius),
// long along the orbit. Per octave: cells around, cells per unit of log radius, weight.
const RINGS = 192, SPOKES = 2048;
const OCTAVES = [[5, 9, 0.5], [11, 22, 0.32], [23, 46, 0.18]];
const TRAIL = 0.35; // turns the streaks trail per unit of log radius
const EDGE_IN = 0.12, EDGE_OUT = 0.45; // share of the inner and outer radius the light fades over
const BASE = 0.25, STREAK = 1.3; // disc light under the texture, and the texture's own

// Stars sit on a jittered lattice of STAR_PITCH px.
const STAR_PITCH = 13;
const STAR_LIGHT = [0.1, 0.4]; // peak brightness, faintest to brightest: dots, never a letter

const smooth = (t) => t * t * (3 - 2 * t);

/**
 * RINGS × SPOKES texture in [0, 1], ring k at log radius k / RINGS × span: the
 * octaves' value noise, each periodic over its cells around.
 */
function texture(span, seed) {
  const map = new Float32Array(RINGS * SPOKES);
  OCTAVES.forEach(([around, across, weight], i) => {
    const lattice = Array.from({ length: Math.ceil(span * across) + 1 }, (_, b) =>
      Float32Array.from({ length: around }, (_, a) => rnd(seed, i, a, b)));
    for (let k = 0; k < RINGS; k++) {
      const q = (k / RINGS) * span;
      const y = q * across, j = Math.floor(y), v = smooth(y - j);
      const near = lattice[j], far = lattice[j + 1];
      for (let s = 0; s < SPOKES; s++) {
        const x = frac(s / SPOKES + TRAIL * q) * around, a = Math.floor(x), u = smooth(x - a), b = (a + 1) % around;
        const lo = near[a] + (near[b] - near[a]) * u, hi = far[a] + (far[b] - far[a]) * u;
        map[k * SPOKES + s] += weight * (lo + (hi - lo) * v);
      }
    }
  });
  return map;
}

/**
 * Tracer for a camera `tilt` above the disc's plane (y = 0): (a, b), the ray's
 * offset from the centre in radii at the hole's distance, right and up → the
 * disc crossings { r, phi, g } it meets, nearest first, g = the light's shift
 * (> 1 bluer and brighter: the side that comes towards the eye); and whether
 * it got away to the sky.
 */
function tracer(tilt, o) {
  const c = Math.cos(tilt), s = Math.sin(tilt);
  return (a, b) => {
    // camera at (0, CAM s, -CAM c), looking at the hole
    const len = Math.hypot(CAM, a, b);
    let vx = a / len, vy = (-s * CAM + c * b) / len, vz = (c * CAM + s * b) / len;
    const run = CAM - NEAR;
    let x = vx * run, y = CAM * s + vy * run, z = -CAM * c + vz * run;
    const h2 = (y * vz - z * vy) ** 2 + (z * vx - x * vz) ** 2 + (x * vy - y * vx) ** 2;
    const hits = [];
    for (let n = 0; n < MAX_STEPS; n++) {
      const r2 = x * x + y * y + z * z, r = Math.sqrt(r2);
      if (r < CAPTURED) return { hits, sky: false };
      if (r > NEAR && x * vx + y * vy + z * vz > 0) break;
      // leapfrog on the light's orbit equation, a = -1.5 h² x / r⁵
      const dt = Math.min(0.35, 0.045 * r * Math.max(0.35, r - 0.9));
      const k = (-0.75 * h2 * dt) / (r2 * r2 * r);
      vx += k * x; vy += k * y; vz += k * z;
      const nx = x + vx * dt, ny = y + vy * dt, nz = z + vz * dt;
      const n2 = nx * nx + ny * ny + nz * nz, m = (-0.75 * h2 * dt) / (n2 * n2 * Math.sqrt(n2));
      vx += m * nx; vy += m * ny; vz += m * nz;
      if (y * ny < 0) {
        const t = y / (y - ny), px = x + (nx - x) * t, pz = z + (nz - z) * t, d = Math.hypot(px, pz);
        if (d > o.inner && d < o.outer) {
          // circular orbit speed seen on the spot, and how much of it is towards the eye
          const v = Math.sqrt(0.5 / (d - 1));
          const towards = (o.spin * (pz * vx - px * vz)) / (d * Math.hypot(vx, vy, vz));
          hits.push({ r: d, phi: Math.atan2(pz, px), g: (Math.sqrt(1 - 1 / d) * Math.sqrt(1 - v * v)) / (1 - v * towards) });
          if (hits.length === MAX_HITS) return { hits, sky: false };
        }
      }
      x = nx; y = ny; z = nz;
    }
    return { hits, sky: !hits.length };
  };
}

/** The view in banner px: centre, px per radius, and the roll's cosine and sine. */
function view(g, o) {
  const roll = (o.roll * TAU) / 360;
  return { x: o.x * g.W, y: o.y * g.H, scale: (o.size * g.H) / 2 / SHADOW, cos: Math.cos(roll), sin: Math.sin(roll) };
}

export default {
  defaults: {
    x: null, // centre, fractions of the banner's width and height; null = where the text is not
    y: null,
    size: 0.5, // diameter of the shadow as a fraction of the height
    tilt: 7, // degrees the eye stands above the disc's plane: 0 = edge on
    roll: 7.5, // degrees the disc leans, its left end down
    spin: 1, // 1 = the left side comes towards the eye and shines, -1 = the right side
    inner: 3, // the disc's edges, in Schwarzschild radii; matter orbits stably from 3 out
    outer: 21,
    falloff: 1.2, // how fast the disc dims outwards
    beaming: 3.2, // how much brighter the side coming towards the eye is; 0 = not at all
    contrast: 4.8, // of the streaks in the disc
    gain: 1.2, // brightness of the disc
    turns: 1.2, // orbits the inner edge makes per loop and flow
    flows: 1, // times per loop the streaks are drawn out and replaced
    stars: 0.35, // share of the sky's lattice points that hold a star
    seed: 1,
  },
  ramp: ".` :- ~= +* ?7 25 %0 &# 8@",
  bands: 3,
  gamma: 1.15,
  validate(o, v) {
    v.spot();
    v.positive("size");
    v.check(o.tilt > 0 && o.tilt < 90, "tilt", `must be within (0, 90) degrees, got ${o.tilt}`);
    v.oneOf("spin", [1, -1]);
    v.check(o.inner >= 1.5, "inner", `must be >= 1.5 radii (no orbit is closer), got ${o.inner}`);
    v.check(o.outer > o.inner && o.outer < NEAR, "outer", `must be within (inner, ${NEAR}) radii, got ${o.outer}`);
    v.nonNeg("falloff");
    v.nonNeg("beaming");
    v.positive("contrast");
    v.positive("gain");
    v.nonNeg("turns");
    v.posInt("flows");
    v.unit("stars");
    v.int("seed");
  },
  scene: true,
  place: beside(0.78),
  /** Where reveal "infall" sends the letters: the hole in banner px, its shadow's radius, and how the disc lies. */
  focus(g, o) {
    const { x, y, scale, cos, sin } = view(g, o);
    return { x, y, radius: SHADOW * scale, squash: Math.sin((o.tilt * TAU) / 360), cos, sin, spin: o.spin };
  },
  make(g, o) {
    const { COLS, ROWS, PX, PY, y0, NF } = g;
    const { x: cx, y: cy, scale, cos, sin } = view(g, o);
    const trace = tracer((o.tilt * TAU) / 360, o);
    const span = Math.log(o.outer / o.inner);
    const maps = [texture(span, o.seed * 2), texture(span, o.seed * 2 + 1)];
    const omega = Float64Array.from({ length: RINGS }, (_, k) => Math.exp(-1.5 * (k / RINGS) * span)); // orbits per inner orbit

    // Every crossing of every ray: its cell in the textures and its strength.
    // Sample i holds rays rayAt[i]..rayAt[i + 1], ray k crossings hitAt[k]..hitAt[k + 1].
    const cells = [], powers = [], hitAt = [0], rayAt = [0], sky = [];
    for (let i = 0; i < COLS * ROWS; i++) {
      const col = i % COLS, row = (i - col) / COLS;
      sky.push(true);
      for (let k = 0; k < SS * SS; k++) {
        const dx = ((col + ((k % SS) + 0.5) / SS) * PX - cx) / scale;
        const dy = (y0 + (row + (Math.floor(k / SS) + 0.5) / SS) * PY - cy) / scale;
        const ray = trace(dx * cos - dy * sin, -(dx * sin + dy * cos));
        sky[i] &&= ray.sky;
        if (!ray.hits.length) continue;
        for (const { r, phi, g: shift } of ray.hits) {
          const ring = Math.min(RINGS - 1, Math.floor((Math.log(r / o.inner) / span) * RINGS));
          const fade = Math.min(1, (r - o.inner) / (EDGE_IN * o.inner), (o.outer - r) / (EDGE_OUT * o.outer));
          cells.push(ring * SPOKES + Math.floor(frac(phi / TAU) * SPOKES));
          powers.push(o.gain * fade * Math.pow(r / o.inner, -o.falloff) * Math.pow(shift, o.beaming));
        }
        hitAt.push(cells.length);
      }
      rayAt.push(hitAt.length - 1);
    }

    const stars = new Map();
    for (let j = 0; j * STAR_PITCH < g.H; j++)
      for (let i = 0; i * STAR_PITCH < g.W; i++) {
        const r = (slot) => rnd(o.seed, i, j, slot);
        if (r(0) >= o.stars) continue;
        const col = Math.floor(((i + r(1)) * STAR_PITCH) / PX), row = Math.floor(((j + r(2)) * STAR_PITCH - y0) / PY);
        if (col >= COLS || row < 0 || row >= ROWS || !sky[row * COLS + col]) continue;
        const [lo, hi] = STAR_LIGHT;
        stars.set(row * COLS + col, { peak: lo + (hi - lo) * r(3) ** 3, cycles: 1 + Math.floor(r(4) * 3), phase: r(5) });
      }

    // Matter nearer the hole laps the rest, so one texture would wind up without
    // end and never close the loop. Two take turns instead: each is drawn out
    // over a flow, unseen when it snaps back, half a flow apart.
    const [mapA, mapB] = maps;
    const shifts = maps.map(() => new Int32Array(RINGS));
    let at = null, a = 0, b = 0;
    const pose = (f) => {
      at = f;
      const blend = shifts.map((shift, k) => {
        const u = frac((f / NF) * o.flows + k / 2);
        for (let n = 0; n < RINGS; n++) shift[n] = Math.floor(frac(o.spin * omega[n] * o.turns * (u - 0.5)) * SPOKES);
        return 1 - Math.abs(2 * u - 1);
      });
      const norm = Math.hypot(...blend); // the mean of two textures is flatter than either
      [a, b] = blend.map((v) => (v / norm) * o.contrast);
    };
    const texel = (map, cell, shift) => {
      const spoke = cell % SPOKES, moved = spoke + shift[(cell - spoke) / SPOKES];
      return map[cell - spoke + (moved < SPOKES ? moved : moved - SPOKES)] - 0.5;
    };
    return (col, row, f) => {
      const i = row * COLS + col;
      const star = stars.get(i);
      if (star) return star.peak * (0.55 + 0.45 * Math.cos(TAU * ((star.cycles * f) / NF + star.phase)));
      if (rayAt[i] === rayAt[i + 1]) return 0;
      if (f !== at) pose(f);
      let sum = 0;
      for (let k = rayAt[i]; k < rayAt[i + 1]; k++) {
        let v = 0, through = 1;
        for (let h = hitAt[k]; h < hitAt[k + 1]; h++) {
          const t = a * texel(mapA, cells[h], shifts[0]) + b * texel(mapB, cells[h], shifts[1]);
          const e = powers[h] * (BASE + STREAK * Math.max(0, t + 0.5));
          v += through * e;
          through *= 1 - OPACITY * Math.min(1, e * OPACITY_GAIN);
        }
        sum += Math.min(1, v);
      }
      return sum / (SS * SS);
    };
  },
};
