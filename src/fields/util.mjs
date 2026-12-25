// Helpers shared by the field presets. A preset is a pure function of
// (col, row, frame) whose only randomness is `jitter`, so a config
// always bakes the same SVG.
import { jitter } from "../jitter.mjs";

export const TAU = Math.PI * 2;

/** jitter() keyed by several integers (seed, item, slot…) → [0, 1) in 1/1024 steps. */
export const rnd = (...parts) => {
  let h = 0x811c9dc5;
  for (const p of parts) h = Math.imul(h ^ (p | 0), 0x01000193);
  // jitter() multiplies in doubles: below 2^20 its first product stays under
  // 2^53, so the low 32 bits its mixing uses survive
  return jitter((h >>> 0) % (1 << 20));
};

/**
 * preset.place of a preset with one subject (index.mjs): the middle when there
 * is no text; beside text at the left at fraction `x` of the width, and as far
 * on the other side of text at the right; at `behind` when the text is in the
 * middle, and above or below text that is centred but moved up or down.
 */
export const beside = (x, behind = x) => (text) => {
  const at = { x: 0.5, y: 0.5 };
  if (!text) return at;
  if (text.x !== 0.5) at.x = text.x < 0.5 ? x : 1 - x;
  else if (text.y !== 0.5) at.y = text.y < 0.5 ? 0.5 + ASIDE_Y : 0.5 - ASIDE_Y;
  else at.x = behind;
  return at;
};
const ASIDE_Y = 0.12;

export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const mix = (a, b, t) => a + (b - a) * t;
/** 0 below a, 1 above b, eased between; a > b turns it round. */
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Value noise in [0, 1) on the integer lattice; a period (whole cells) makes that axis wrap, 0 = it does not. */
export function noise(x, y, seed, periodX = 0, periodY = 0) {
  const i = Math.floor(x), j = Math.floor(y);
  const u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  const wrap = (k, n) => (n ? ((k % n) + n) % n : k);
  const i0 = wrap(i, periodX), i1 = wrap(i + 1, periodX), j0 = wrap(j, periodY), j1 = wrap(j + 1, periodY);
  return mix(mix(rnd(seed, i0, j0), rnd(seed, i1, j0), u), mix(rnd(seed, i0, j1), rnd(seed, i1, j1), u), v);
}

/** Fractional part, always in [0, 1). */
export const frac = (v) => v - Math.floor(v);

/**
 * Cell centre in banner widths on both axes, so circles stay round: x in
 * [0, 1], y in [0, H/W] including the y0 offset. cx, cy = the banner centre.
 */
export const space = (g) => ({
  x: (col) => ((col + 0.5) * g.PX) / g.W,
  y: (row) => (g.y0 + (row + 0.5) * g.PY) / g.W,
  cx: 0.5,
  cy: g.H / (2 * g.W),
  /** The centre of a preset placed by its options x and y. */
  at: (o) => ({ cx: o.x, cy: (o.y * g.H) / g.W }),
});

/**
 * Sampler over per-frame buffers: build(t, f) returns COLS × ROWS cells
 * (row-major), cached by frame. Frame NF is built from its own t = 1, not
 * aliased to frame 0, or the seam check would always read 0.
 */
export function perFrame(g, build) {
  const cache = new Map();
  return (col, row, f) => {
    let buf = cache.get(f);
    if (!buf) cache.set(f, (buf = build(f / g.NF, f)));
    return buf[row * g.COLS + col];
  };
}
