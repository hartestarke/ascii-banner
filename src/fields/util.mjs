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

/** rnd() of three integers without its loop: a field asks for millions. */
const lattice = (a, b, c) => {
  const h = Math.imul(Math.imul(Math.imul(0x811c9dc5 ^ a, 0x01000193) ^ b, 0x01000193) ^ c, 0x01000193);
  return jitter((h >>> 0) % (1 << 20));
};

/** Value noise in [0, 1) on the integer lattice; a period (whole cells) makes that axis wrap, 0 = it does not. */
export function noise(x, y, seed, periodX = 0, periodY = 0) {
  const i = Math.floor(x), j = Math.floor(y);
  const u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  const wrap = (k, n) => (n ? ((k % n) + n) % n : k);
  const i0 = wrap(i, periodX), i1 = wrap(i + 1, periodX), j0 = wrap(j, periodY), j1 = wrap(j + 1, periodY);
  return mix(mix(lattice(seed, i0, j0), lattice(seed, i1, j0), u), mix(lattice(seed, i0, j1), lattice(seed, i1, j1), u), v);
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
 * Draws a round dot of radius r at (x, y), all in banner px, into a buffer of
 * COLS × ROWS samples, brighter light winning. Its edge fades over a sample,
 * and a dot smaller than one still lights the sample it is in.
 */
export function dot(buf, g, x, y, r, light) {
  const { PX, PY, COLS, ROWS, y0 } = g;
  const col0 = Math.floor(x / PX), row0 = Math.floor((y - y0) / PY);
  const across = Math.ceil(r / PX), down = Math.ceil(r / PY);
  for (let row = Math.max(0, row0 - down); row <= Math.min(ROWS - 1, row0 + down); row++)
    for (let col = Math.max(0, col0 - across); col <= Math.min(COLS - 1, col0 + across); col++) {
      const far = Math.hypot((col + 0.5) * PX - x, y0 + (row + 0.5) * PY - y);
      const share = col === col0 && row === row0 ? 1 : clamp((r - far) / Math.min(PX, PY) + 0.5);
      const i = row * COLS + col;
      if (share * light > buf[i]) buf[i] = share * light;
    }
}

/**
 * (far) => how much of a line `width` px wide is in a sample whose middle is `far`
 * px off the line's: 0 to 1, soft over one sample.
 */
export const pen = (g, width) => {
  const soft = Math.min(g.PX, g.PY);
  return (far) => clamp((width / 2 - Math.abs(far)) / soft + 0.5);
};

/** Draws a straight line `width` px wide from (x0, y0) to (x1, y1), all in banner px, into a buffer like dot()'s, its light going from `light0` to `light1`; brighter light wins. */
export function stroke(buf, g, x0, y0, x1, y1, width, light0, light1 = light0) {
  const { PX, PY, COLS, ROWS, y0: top } = g, ink = pen(g, width), reach = width / 2 + Math.max(PX, PY);
  const dx = x1 - x0, dy = y1 - y0, long = dx * dx + dy * dy || 1;
  const col0 = Math.max(0, Math.floor((Math.min(x0, x1) - reach) / PX)), col1 = Math.min(COLS - 1, Math.floor((Math.max(x0, x1) + reach) / PX));
  const row0 = Math.max(0, Math.floor((Math.min(y0, y1) - reach - top) / PY)), row1 = Math.min(ROWS - 1, Math.floor((Math.max(y0, y1) + reach - top) / PY));
  for (let row = row0; row <= row1; row++)
    for (let col = col0; col <= col1; col++) {
      const x = (col + 0.5) * PX - x0, y = top + (row + 0.5) * PY - y0, at = clamp((x * dx + y * dy) / long);
      const light = mix(light0, light1, at) * ink(Math.hypot(x - at * dx, y - at * dy)), i = row * COLS + col;
      if (light > buf[i]) buf[i] = light;
    }
}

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
