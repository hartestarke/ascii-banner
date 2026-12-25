// tornado: a funnel under a turning cloud, debris round it and dust at its
// foot. Its streaks are a texture on the funnel's surface that makes whole
// turns per loop, so the film closes.
import { TAU, beside, clamp, frac, mix, noise, rnd, smooth } from "./util.mjs";
import { GLYPH_SETS } from "../glyphsets.mjs";

// Lengths in 1/240 of the banner's height; y down from its top.
const GROUND = 214;
const FOOT = 13, MOUTH = 150, FLARE = 2.1; // half the funnel's width at the ground, what the cloud adds, how late it opens
const CLOUD = 34, BULGE = 26; // depth of the cloud, and how much more over the funnel
const DUST = { rx: 105, ry: 26 };

export default {
  defaults: {
    x: null, // where it stands, a fraction of the banner's width; null = where the text is not
    size: 1, // width of the funnel
    bend: 1, // how far it leans and sways; 0 = upright and still
    turns: 4, // whole turns per loop
    debris: 110, // pieces flying round it
    cloud: 1, // brightness of the cloud it hangs from; 0 = none
    seed: 1,
  },
  ramp: GLYPH_SETS.classic,
  bands: 3,
  gamma: 1,
  validate(o, v) {
    v.spot();
    v.positive("size");
    v.nonNeg("bend");
    v.posInt("turns");
    v.int("debris", 0);
    v.unit("cloud");
    v.int("seed");
  },
  place: beside(0.76),
  /** Letters are caught by the funnel where it is narrow and carried round it. */
  focus(g, o) {
    const unit = g.H / 240;
    return { x: o.x * g.W + 14 * o.bend * unit, y: 150 * unit, radius: 20 * o.size * unit, squash: 0.2, cos: 1, sin: 0, spin: 1 };
  },
  make(g, o) {
    const { COLS, ROWS, PX, PY, y0, W, H, NF } = g;
    const unit = H / 240, foot = o.x * W / unit;
    const n = (k) => o.seed * 64 + k;
    const axis = (y, t) => foot + o.bend * (46 * Math.sin((y / 240) * 2.6 - 0.5) - 30 +
      (12 * Math.sin(TAU * t + y / 46) + 7 * Math.sin(TAU * 2 * t - y / 27)) * smooth(20, 120, y));
    const radius = (y) => o.size * (FOOT + MOUTH * clamp(1 - y / (GROUND + 6)) ** FLARE + 4 * Math.sin(y / 13));

    // Debris circles faster the lower it flies; behind the funnel it is hidden.
    const pieces = Array.from({ length: o.debris }, (_, k) => {
      const r = (slot) => rnd(n(1), k, slot);
      const y = GROUND - 4 - 150 * r(0) ** 2.2;
      return { y, R: radius(y) * 1.15 + 14 + 70 * r(1) ** 2, laps: o.turns - 1 + Math.floor(r(2) * 4), phase: r(3), light: 0.45 + 0.5 * r(4), size: 1.1 + 0.9 * r(5) };
    });
    let at = null, lit = null;
    const fly = (f) => {
      const buf = new Float32Array(COLS * ROWS), t = f / NF;
      for (const p of pieces) {
        const a = TAU * (p.phase + p.laps * t), depth = Math.sin(a), side = p.R * Math.cos(a);
        if (depth < 0 && Math.abs(side) < radius(p.y)) continue;
        const cx = (axis(p.y, t) + side) * unit, cy = (p.y + p.R * 0.2 * depth) * unit, r = p.size * unit;
        for (let row = Math.max(0, Math.round((cy - r - y0) / PY - 0.5)); row < ROWS && y0 + (row + 0.5) * PY <= cy + Math.max(r, PY / 2); row++)
          for (let col = Math.max(0, Math.round((cx - r) / PX - 0.5)); col < COLS && (col + 0.5) * PX <= cx + Math.max(r, PX / 2); col++)
            buf[row * COLS + col] = p.light;
      }
      return buf;
    };

    return (col, row, f) => {
      if (f !== at) [at, lit] = [f, fly(f)];
      const t = f / NF, x = ((col + 0.5) * PX) / unit, y = (y0 + (row + 0.5) * PY) / unit;
      let v = lit[row * COLS + col];
      const u = (x - axis(y, t)) / radius(y);
      if (y < GROUND && Math.abs(u) < 1.05) {
        // streaks wind down the funnel; the side towards the text takes the light
        const a = frac(Math.asin(clamp(u, -1, 1)) / TAU - o.turns * t + y * 0.0062);
        const streak = 0.55 * noise(a * 7, y / 21, n(2), 7) + 0.45 * noise(a * 17, y / 9, n(3), 17);
        const light = 0.35 + 0.65 * smooth(0.75, -0.9, u);
        v = Math.max(v, (0.24 + 1.1 * smooth(0.32, 0.72, streak)) * light * smooth(1.05, 0.86, Math.abs(u)) * mix(0.75, 1.1, y / GROUND) +
          0.35 * Math.exp(-(((u + 0.93) / 0.09) ** 2)));
      }
      if (o.cloud) {
        const depth = CLOUD + BULGE * Math.exp(-(((x - axis(0, t)) / 170) ** 2));
        const near = smooth(depth + 16, depth - 22, y) * smooth(480, 140, Math.abs(x - foot));
        if (near > 0) {
          const w = W / unit, drift = frac(x / w + t); // once round per loop
          const billow = 0.6 * noise(drift * 9, y / 22, n(4), 9) + 0.4 * noise(drift * 22, y / 11, n(5), 22);
          v = Math.max(v, o.cloud * 0.85 * near * smooth(0.38, 0.7, 0.65 * billow + 0.35 * noise(x / 60, y / 14, n(6))));
        }
      }
      const dx = x - axis(GROUND, t), swirl = Math.hypot(dx / DUST.rx, (y - GROUND + 2) / DUST.ry);
      if (swirl < 1.05) {
        const puff = noise(dx / 26, (y - GROUND) / 16, n(7));
        const wave = 0.5 + 0.5 * Math.sin(TAU * o.turns * t + dx / 11 + 5 * puff);
        v = Math.max(v, smooth(1.05, 0.2, swirl) * (0.35 + 0.75 * wave * smooth(0.3, 0.6, puff)) * smooth(GROUND + 16, GROUND + 6, y));
      }
      const ground = smooth(GROUND + 5, GROUND + 9, y) * 0.22 * noise(x / 9, y / 3, n(8)) * smooth(540, 240, Math.abs(x - foot));
      return Math.max(v, ground);
    };
  },
};
