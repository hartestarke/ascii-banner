// Shape cells (field.cells "shape"): a cell is sampled SX × SY times, and the
// glyph drawn is the one whose ink lies most like those samples, so an edge
// running through a cell comes out as a stroke along it. A ramp glyph only
// tells how bright a cell is; this one also tells where.
import { GLYPH_SHAPES } from "./glyphshapes.mjs";
import { jitter } from "./jitter.mjs";

export const SX = 2, SY = 4;
/** Digits of the coverage table, 0 to full. */
export const SHAPE_DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

const PARTS = SX * SY;
const COVERAGE = new Map();
{
  const chars = [...GLYPH_SHAPES];
  for (let i = 0; i < chars.length; i += 1 + PARTS)
    COVERAGE.set(chars[i], chars.slice(i + 1, i + 1 + PARTS).map((d) => SHAPE_DIGITS.indexOf(d) / (SHAPE_DIGITS.length - 1)));
}

/** Whether the shape of `c` is known: every glyph of the bundled font. */
export const hasShape = (c) => COVERAGE.has(c);
/** Ink of `c` in each of its cell's parts, row by row, 0 to 1; undefined if its shape is not known. */
export const inkOf = (c) => COVERAGE.get(c);

/** Block Elements: they ink a cell up to solid, letters a third of it at most. */
export const isBlock = (c) => c >= "▀" && c <= "▟";

// A part of the cell that no glyph of the set inks well (the corners, for
// letters) counts as full from this share of the best-inked part on.
const REACH = 0.6;
// Near ties go to a glyph that depends on the cell, up to this much squared
// distance: a flat area mixes its glyphs instead of repeating one. Blocks and
// blank are exempt, or a solid area would be dented and an empty one dusty.
const VARIETY = 0.09;
const SALTS = 64; // power of two

/**
 * (samples, cell) → glyph of `glyphs` closest to the PARTS samples, each in
 * [0, 1] from no ink to the set's fullest, or " " when blank is closest.
 * `cell` is any integer that names the cell, so its choice is stable in time;
 * with `variety` 0 it plays no part.
 */
export function shapePicker(glyphs, { variety = VARIETY } = {}) {
  const set = [...new Set([" ", ...glyphs])].map((c) => ({ c, v: COVERAGE.get(c) ?? new Array(PARTS).fill(0) }));
  const most = Array.from({ length: PARTS }, (_, i) => Math.max(...set.map((g) => g.v[i])));
  const floor = REACH * Math.max(...most);
  const n = set.length;
  const ink = new Float64Array(n * PARTS);
  set.forEach((g, k) => g.v.forEach((v, i) => (ink[k * PARTS + i] = v / Math.max(most[i], floor))));
  const salt = Float64Array.from({ length: SALTS }, (_, i) => variety * jitter(i * 7 + 3));
  const salted = set.map((g) => g.c !== " " && !isBlock(g.c));
  return (samples, cell) => {
    const at = Math.floor(jitter(cell) * SALTS);
    let best = 0, least = Infinity;
    for (let k = 0; k < n; k++) {
      let d = salted[k] ? salt[(at + k * 11) & (SALTS - 1)] : 0;
      for (let i = 0, o = k * PARTS; i < PARTS && d < least; i++) {
        const e = ink[o + i] - samples[i];
        d += e * e;
      }
      if (d < least) {
        least = d;
        best = k;
      }
    }
    return set[best].c;
  };
}

// Brightness up to which a cell belongs to band b of n: bands dimmer than an
// even split, since a dim band's glyphs still have to read as light.
const BAND_CURVE = 1.35;
const cut = (b, n) => Math.pow((b + 1) / n, BAND_CURVE);

// Runs of at most this many cells between two of one other band take that band:
// brightness wavers around a cut, and every change of band costs two tags.
const SPECK = 2;
// The last bit of Math.sin and the like differs between browsers and versions of V8.
// Rounded to this part it does not decide which of two blocks that fit equally well, ▜ or ▙, is drawn.
const GRAIN = 2 ** -20;

/** Band indices of one row (-1 = blank, which ends no run) with the specks taken over by the runs around them. */
export function despeckle(bands) {
  const runs = []; // { band, cells }
  bands.forEach((band, i) => {
    if (band < 0) return;
    if (runs.at(-1)?.band === band) return void runs.at(-1).cells.push(i);
    const [before, speck] = runs.slice(-2);
    if (speck && before.band === band && speck.cells.length <= SPECK) {
      before.cells.push(...speck.cells, i);
      runs.pop();
    } else runs.push({ band, cells: [i] });
  });
  const out = bands.slice();
  for (const { band, cells } of runs) for (const i of cells) out[i] = band;
  return out;
}

/**
 * Shape cells over `n` alpha bands. bandOf(samples) → the first band that
 * holds the brightest sample, -1 for none lit; glyph(samples, band, cell) →
 * the glyph for the samples read against that band's top, " " if blank is
 * closest. Block Elements serve the top band alone: a solid block at low alpha
 * reads as a slab, not as dim light.
 */
export function shapeCells(glyphs, n) {
  const letters = shapePicker(glyphs.filter((c) => !isBlock(c)));
  const all = shapePicker(glyphs);
  const top = Array.from({ length: n }, (_, b) => cut(b, n));
  const scaled = new Float64Array(PARTS);
  return {
    bandOf(samples) {
      const most = Math.max(...samples);
      return most > 0 ? Math.min(n - 1, top.findIndex((t) => most <= t || t === top[n - 1])) : -1;
    },
    glyph(samples, band, cell) {
      for (let i = 0; i < PARTS; i++) scaled[i] = Math.round(Math.min(1, samples[i] / top[band]) / GRAIN) * GRAIN;
      return (band === n - 1 ? all : letters)(scaled, cell);
    },
  };
}
