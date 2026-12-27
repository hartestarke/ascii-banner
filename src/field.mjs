// Field: a brightness sampler (a preset from src/fields/, or the user's
// field.sample) pushed through a glyph ramp, sampled once per flipbook frame.
// Output is plain data — per frame, per row, one glyph and one colour band per
// cell; svg.mjs turns it into markup.
import { ConfigError, NO_FIELD, parseRamp } from "./config.mjs";
import { FIELD_PRESETS } from "./fields/index.mjs";
import { jitter } from "./jitter.mjs";
import { SX as SHAPE_SX, SY as SHAPE_SY, despeckle, shapeCells } from "./shape.mjs";

/**
 * Split ramp levels 1..L into n runs { lo, hi, rep, a }, one fill each: glyph
 * weight already carries most of the gradient. `a` places the run on
 * field.alpha lo → hi: 3 or more runs at their middle level (9 levels: 1–3 as
 * 2, 4–6 as 5, 7–9 as 8), 2 runs at lo and hi, 1 run at hi. n must not exceed
 * L (resolveConfig caps field.bands), or some runs hold no level.
 */
function bands(levels, n) {
  const L = levels - 1;
  return Array.from({ length: n }, (_, b) => {
    const lo = 1 + Math.floor((b * L) / n);
    const hi = Math.floor(((b + 1) * L) / n);
    const rep = Math.round((lo + hi) / 2);
    return { lo, hi, rep, a: n >= 3 ? rep / L : n === 1 ? 1 : b / (n - 1) };
  });
}

/** Normalised n × n Bayer threshold matrix (n a power of two), values in [0, 1). */
export function bayer(n) {
  let m = [[0]];
  while (m.length < n) {
    const s = m.length;
    m = Array.from({ length: 2 * s }, (_, y) =>
      Array.from({ length: 2 * s }, (_, x) => 4 * m[y % s][x % s] + [0, 2, 3, 1][(y >= s) * 2 + (x >= s)]));
  }
  return m.map((r) => r.map((v) => v / (n * n)));
}

// field.cells modes that split a cell into SX × SY samples, row-major within
// the cell. "half" sets bit k of the index into its glyphs by sample k.
const CELLS = {
  half: { SX: 1, SY: 2, glyphs: " ▀▄█", bake: bakeBlocks },
  shape: { SX: SHAPE_SX, SY: SHAPE_SY, bake: bakeShapes },
};

/** The grid a sampler sees: the cell grid, or its samples when field.cells splits the cells. */
function sampleGrid(cfg, g) {
  const m = CELLS[cfg.field.cells];
  return m ? { ...g, PX: g.PX / m.SX, PY: g.PY / m.SY, COLS: g.COLS * m.SX, ROWS: g.ROWS * m.SY } : g;
}

// Rows of slack when counting whole rows: H / rowPitch of a whole number of float rows
// (554.4 / 18.48) can land a hair under it, and flooring that would lose a row.
const ROW_EPS = 1e-9;
/** Whole field rows in a canvas `H` px tall at `rowPitch`. */
export const gridRows = (H, rowPitch) => Math.floor(H / rowPitch + ROW_EPS);

/** Grid geometry of the field: no cells and no frames for NO_FIELD, one frame for fps 0. */
export function fieldGrid(cfg) {
  const { width: W, height: H } = cfg.size;
  const f = cfg.field;
  const on = f.preset !== NO_FIELD;
  const PX = f.fontSize * cfg.font.advance; // column pitch = the font's advance
  const ROWS = on ? gridRows(H, f.rowPitch) : 0;
  const NF = !on ? 0 : f.fps ? f.fps * f.loopSeconds : 1;
  return {
    PX,
    PY: f.rowPitch,
    COLS: on ? Math.ceil(W / PX) : 0,
    ROWS,
    NF,
    STILL: on && f.fps ? Math.round(f.stillAt * f.fps) % NF : 0,
    y0: (H - ROWS * f.rowPitch) / 2,
    W,
    H,
  };
}

/**
 * Where a preset with a place draws its subject: { options, flip, grid }, the
 * options left null filled in. `cfg.scene` = { stage: { w, h }, text: { x, y }
 * or null } in banner px, from buildBanner: the room the taglines share with
 * the subject, and their centre; without it the banner and tagline.x, y. A
 * `scene` preset has the stage for its whole banner: grid is cut down to it.
 */
export function placeField(cfg, g) {
  const { options, flip, preset, sample } = cfg.field;
  const p = FIELD_PRESETS[preset];
  if (sample || !p?.place) return { options, flip: flip ?? false, grid: g };
  const { stage, text } = cfg.scene ??
    { stage: { w: g.W, h: g.H }, text: cfg.taglines.length ? { x: cfg.tagline.x * g.W, y: cfg.tagline.y * g.H } : null };
  const whole = stage.w === g.W && stage.h === g.H;
  const grid = whole || !p.scene ? g : {
    ...g, W: stage.w, H: stage.h,
    COLS: stage.w === g.W ? g.COLS : Math.round(stage.w / g.PX), ROWS: Math.min(g.ROWS, Math.round((stage.h - g.y0) / g.PY)),
  };
  const at = p.place(text && { x: text.x / stage.w, y: text.y / stage.h });
  const own = { ...options };
  // in fractions of the grid the preset draws on
  if (Object.hasOwn(own, "x")) own.x ??= at.x * (stage.w / grid.W);
  if (Object.hasOwn(own, "y")) own.y ??= at.y * (stage.h / grid.H);
  return { options: own, flip: flip ?? Boolean(text && own.x < text.x / grid.W), grid };
}

/**
 * placeField() as the preset draws it. A flipped field reads its columns
 * backwards, so a preset with a place draws it where the grid, whose last
 * column can reach past the banner, puts options.x once mirrored.
 */
function drawnField(cfg, g) {
  const { options, flip, grid } = placeField(cfg, g);
  return { flip, grid, options: flip && FIELD_PRESETS[cfg.field.preset].place ? { ...options, x: (grid.COLS * grid.PX) / grid.W - options.x } : options };
}

/** The point the field is drawn around, in banner px, if its preset has one (fields/index.mjs), else null. */
export function fieldFocus(cfg, g) {
  const { sample, preset } = cfg.field;
  if (sample || !FIELD_PRESETS[preset]?.focus) return null;
  const { options, flip, grid } = drawnField(cfg, g);
  const at = FIELD_PRESETS[preset].focus(grid, options);
  return flip ? { ...at, x: grid.COLS * grid.PX - at.x, sin: -at.sin, spin: -at.spin } : at;
}

/**
 * Brightness sampler for cell (col, row) at frame f, in [0, 1] before dither.
 * A preset's sampler (see src/fields/index.mjs) gets field.gamma applied on
 * top; a user `field.sample` gets the cell centre in banner px (the field
 * starts at x=0 and is centred vertically, offset y0) and seconds instead, and
 * its value is used as is. At fps 0 the one frame is the loop at stillAt.
 */
export function fieldSampler(cfg, g) {
  const { gamma, sample, fps, preset, flip, stillAt, loopSeconds } = cfg.field;
  if (sample)
    return (col, row, f) => {
      const x = flip ? g.W - (col + 0.5) * g.PX : (col + 0.5) * g.PX;
      const y = g.y0 + (row + 0.5) * g.PY;
      let v;
      try {
        v = sample(x, y, fps ? f / fps : stillAt);
      } catch (e) {
        throw new ConfigError(`field.sample threw: ${e?.message ?? e}`);
      }
      if (!Number.isFinite(v)) throw new ConfigError(`field.sample returned ${v} at x=${x}, y=${y}; expected a number in [0, 1]`);
      return v;
    };
  const { options, flip: turned, grid } = drawnField(cfg, g);
  const drawn = FIELD_PRESETS[preset].make(grid, options, cfg);
  const mirrored = turned ? (col, row, f) => drawn(grid.COLS - 1 - col, row, f) : drawn;
  const raw = grid === g ? mirrored : (col, row, f) => (col < grid.COLS && row < grid.ROWS ? mirrored(col, row, f) : 0);
  // Presets read the loop phase as f / NF, and NF is 1 at fps 0, so there f
  // carries the phase itself.
  const still = fps ? null : stillAt / loopSeconds;
  return (col, row, f) => Math.pow(Math.min(1, Math.max(0, raw(col, row, still ?? f))), gamma);
}

/**
 * The field's brightness per cell: (col, row, f) → [0, 1], gamma applied as
 * the bake applies it, f taken modulo the loop. Where field.cells splits the
 * cells it is the mean of the cell's samples. NO_FIELD has no cells: always 0.
 */
export function cellBrightness(cfg, g) {
  if (cfg.field.preset === NO_FIELD) return () => 0;
  const { SX, SY } = CELLS[cfg.field.cells] ?? { SX: 1, SY: 1 };
  const at = fieldSampler(cfg, sampleGrid(cfg, g));
  const clamp = (v) => Math.min(1, Math.max(0, v));
  return (col, row, f) => {
    const ff = ((f % g.NF) + g.NF) % g.NF;
    let sum = 0;
    for (let k = 0; k < SX * SY; k++) sum += clamp(at(col * SX + (k % SX), row * SY + Math.floor(k / SX), ff));
    return sum / (SX * SY);
  };
}

/**
 * Bake the flipbook: frames[f] = [{ row, chars, bands }] for the non-empty
 * rows, chars = one glyph per column (" " for blank), bands = each cell's
 * colour band (-1 for blank), both right-trimmed; split cells also left-trim
 * to `start`, the row's first drawn column. Also `seam`: the largest
 * brightness jump between frame 0 and one full loop later (0 for an exactly
 * periodic sampler, and for a still field, which never wraps).
 */
export function bakeField(cfg, g) {
  if (cfg.field.preset === NO_FIELD) return { frames: [], ramp: [], bands: [], seam: 0 };
  const sg = sampleGrid(cfg, g);
  const at = fieldSampler(cfg, sg);
  const baked = (CELLS[cfg.field.cells]?.bake ?? bakeRamp)(cfg, g, at);
  let seam = 0;
  if (cfg.field.fps)
    for (let row = 0; row < sg.ROWS; row++)
      for (let col = 0; col < sg.COLS; col++) seam = Math.max(seam, Math.abs(at(col, row, sg.NF) - at(col, row, 0)));
  return { ...baked, seam };
}

/** field.cells "ramp": one ramp glyph per cell. */
function bakeRamp(cfg, g, at) {
  const RAMP = parseRamp(cfg.field.ramp);
  const N = RAMP.length;
  const BANDS = bands(N, cfg.field.bands);
  const bandOf = RAMP.map((_, lv) => BANDS.findIndex((b) => lv >= b.lo && lv <= b.hi));
  const { COLS, ROWS, NF } = g;
  const D = cfg.field.dither;
  const BAYER = D ? bayer(D) : null;
  const frames = [];
  for (let f = 0; f < NF; f++) {
    const out = [];
    for (let row = 0; row < ROWS; row++) {
      const chars = [];
      const cellBands = [];
      let end = 0;
      for (let col = 0; col < COLS; col++) {
        const i = row * COLS + col;
        const v = at(col, row, f);
        // A Bayer threshold turns a gradient into a regular pattern; without
        // dither, ±0.05 of per-cell jitter keeps level boundaries from drawing
        // hard contour lines.
        const x = BAYER ? v * N + BAYER[row % D][col % D] : (v + jitter(i) * 0.1 - 0.05) * N;
        const lv = Math.min(N - 1, Math.max(0, Math.floor(x)));
        const band = bandOf[lv];
        if (band < 0) {
          chars.push(" ");
          cellBands.push(-1);
          continue;
        }
        const glyphs = RAMP[lv];
        chars.push(glyphs[Math.floor(jitter(i * 3 + 1) * glyphs.length)]);
        cellBands.push(band);
        end = col + 1;
      }
      if (end) out.push({ row, chars: chars.slice(0, end), bands: cellBands.slice(0, end) });
    }
    frames.push(out);
  }
  return { frames, ramp: RAMP, bands: BANDS };
}

/**
 * Rows of split cells: draw(row, f) → its { chars, bands }, a blank cell's band
 * -1. Rows start at their first drawn column: block glyphs cost 3 bytes each,
 * and a field drawn off-centre would otherwise lead every row with blanks.
 */
function splitRows({ ROWS, NF }, draw) {
  return Array.from({ length: NF }, (_, f) => {
    const out = [];
    for (let row = 0; row < ROWS; row++) {
      const { chars, bands: cellBands } = draw(row, f);
      const start = cellBands.findIndex((b) => b >= 0);
      if (start < 0) continue;
      const end = cellBands.findLastIndex((b) => b >= 0) + 1;
      out.push({ row, start, chars: chars.slice(start, end), bands: cellBands.slice(start, end) });
    }
    return out;
  });
}

/** Alpha bands of split cells, spread evenly over field.alpha. */
const evenBands = (n) => Array.from({ length: n }, (_, b) => ({ a: n === 1 ? 1 : b / (n - 1) }));

/**
 * field.cells "half": every sample is thresholded on its own (Bayer on
 * the sample grid, else at 0.5) and the cell's lit samples pick its block
 * glyph. The band follows the mean of the cell's samples, so with field.bands
 * above 1 alpha carries the gradient on top of the dither.
 */
function bakeBlocks(cfg, g, at) {
  const { SX, SY, glyphs } = CELLS.half;
  const GLYPHS = [...glyphs];
  const S = SX * SY;
  const n = cfg.field.bands;
  const D = cfg.field.dither;
  const BAYER = D ? bayer(D) : null;
  const frames = splitRows(g, (row, f) => {
    const chars = [], cellBands = [];
    for (let col = 0; col < g.COLS; col++) {
      let bits = 0, sum = 0;
      for (let k = 0; k < S; k++) {
        const sc = col * SX + (k % SX), sr = row * SY + Math.floor(k / SX);
        const v = at(sc, sr, f);
        sum += v;
        if (v > (BAYER ? BAYER[sr % D][sc % D] + 0.5 / (D * D) : 0.5)) bits |= 1 << k;
      }
      chars.push(GLYPHS[bits]);
      cellBands.push(bits ? Math.min(n - 1, Math.floor((sum / S) * n)) : -1);
    }
    return { chars, bands: cellBands };
  });
  return { frames, ramp: [[], GLYPHS.slice(1)], bands: evenBands(n) };
}

/** field.cells "shape": the ramp's glyph whose ink lies most like the cell's samples (src/shape.mjs). */
function bakeShapes(cfg, g, at) {
  const { SX, SY } = CELLS.shape;
  const RAMP = parseRamp(cfg.field.ramp);
  const n = cfg.field.bands;
  const { bandOf, glyph } = shapeCells(RAMP.flat(), n);
  const S = SX * SY;
  const samples = Array.from({ length: g.COLS }, () => new Float64Array(S));
  const frames = splitRows(g, (row, f) => {
    samples.forEach((cell, col) => {
      for (let k = 0; k < S; k++) cell[k] = at(col * SX + (k % SX), row * SY + Math.floor(k / SX), f);
    });
    const cellBands = despeckle(samples.map(bandOf));
    const chars = samples.map((cell, col) => (cellBands[col] < 0 ? " " : glyph(cell, cellBands[col], row * g.COLS + col)));
    return { chars, bands: cellBands.map((b, col) => (chars[col] === " " ? -1 : b)) };
  });
  return { frames, ramp: RAMP, bands: evenBands(n) };
}
