// Letters as matter: the flipbook of a tagline that has come apart into grains
// and pieces, for whatever moves them (infall.mjs, exits crumble, burn, wind).
// A frame is baked on the tagline's own grid in shape glyphs, like field.cells
// "shape"; the letters that have not come loose are plain text.
import { GLYPH_SETS, SHAPE_SET } from "./glyphsets.mjs";
import { bandedRow } from "./rows.mjs";
import { animate, keyframes } from "./reveals/common.mjs";
import { SX, SY, despeckle, inkOf, isBlock, shapeCells } from "./shape.mjs";

const GLYPHS = [...GLYPH_SETS[SHAPE_SET].replaceAll(" ", "")];
// Alphas of the matter's bands, faint to full, as shares of the letters' own.
const ALPHAS = [0.4, 0.7, 1];
/** The band that is as bright as the letters themselves. */
export const FULL = ALPHAS.length - 1;
/** Parts of a cell, SX across and SY down: a grain is one of them. */
export const PARTS = SX * SY;

const BLOCKS = shapeCells(GLYPHS, ALPHAS.length);
const LETTERS = shapeCells(GLYPHS.filter((c) => !isBlock(c)), ALPHAS.length);

const FAINT = 0.15; // share of a glyph's fullest part under which a part of it is no grain

/** The glyphs matter is drawn with; the build checks them against the font. */
export const MATTER_GLYPHS = GLYPHS.join("");

/** Fills of the matter's bands, classes `${cls}0`, `${cls}1`, ... */
export const matterCss = (fill, cls) => ALPHAS.map((a, b) => `.${cls}${b}{${fill(a)}}`).join("");

/**
 * Tagline p's grid extended over the canvas, cards included, in the tagline's
 * own space (ctx.wrap): rows top..bottom, row 0 = the tagline's first. It holds
 * the whole tagline even where that is larger than its block. `cells` are its
 * inked ones { i, col, c, letter, x, y, fine }, letter = a number of the character it
 * belongs to, (x, y) = the middle in px, fine = it is of a line of strokes beside one of blocks; at(x, y) = the index of the part there
 * in a buffer from light(), middle(i) = the other way round, cellAt(x, y) = that of the cell, row by row, -1 off
 * the grid. `solid` = the line is drawn in blocks, so its grains may be too.
 */
export function matterGrid(ctx, p) {
  const { layout: { TPX, TPY, TROWS, rowY }, figs, left, lines } = ctx;
  const { width: CW, height: CH } = ctx.canvas;
  const top = -Math.max(0, Math.floor((rowY(0) - TPY / 2) / TPY));
  const bottom = TROWS + Math.max(0, Math.floor((CH - rowY(TROWS - 1) - TPY / 2) / TPY));
  const x0 = +left(p);
  const first = -Math.max(0, Math.floor(x0 / TPX));
  const ROWS = bottom - top, COLS = Math.max(figs[p][0].length, Math.floor((CW - x0) / TPX)) - first;
  const cells = [];
  const blocks = lines[p].map(({ from }, l) => figs[p].slice(from, lines[p][l + 1]?.from).some((row) => [...row].some(isBlock)));
  let before = 0; // characters in the lines above
  lines[p].forEach(({ from, spans }, l) => {
    figs[p].slice(from, lines[p][l + 1]?.from).forEach((row, i) => [...row].forEach((c, col) => {
      if (c === " ") return;
      const letter = before + spans.findIndex(([, end]) => col < end);
      cells.push({ i: from + i, col, c, letter, x: x0 + (col + 0.5) * TPX, y: rowY(from + i), fine: !blocks[l] && blocks.includes(true) });
    }));
    before += spans.length + 1;
  });
  return {
    p, x0, first, top, ROWS, COLS, cells, solid: cells.some((c) => isBlock(c.c)),
    light: () => new Float64Array(ROWS * SY * COLS * SX),
    cellAt(x, y) {
      const col = Math.floor((x - x0) / TPX) - first, row = Math.floor((y - rowY(0)) / TPY + 0.5) - top;
      return col < 0 || col >= COLS || row < 0 || row >= ROWS ? -1 : row * COLS + col;
    },
    middle: (i) => [
      x0 + (first + ((i % (COLS * SX)) + 0.5) / SX) * TPX,
      rowY(0) + (top - 0.5 + (Math.floor(i / (COLS * SX)) + 0.5) / SY) * TPY,
    ],
    at(x, y) {
      const sc = Math.floor(((x - x0) / TPX - first) * SX), sr = Math.floor(((y - rowY(0)) / TPY + 0.5 - top) * SY);
      return sc < 0 || sc >= COLS * SX || sr < 0 || sr >= ROWS * SY ? -1 : sr * COLS * SX + sc;
    },
  };
}

const TEXT = "n"; // about as much ink as any letter of plain text

/**
 * The grains of a cell of tagline p: its glyph's inked parts { cell, x, y, ink }, ink = up to 1,
 * the glyph's fullest part, or what there is of it in a fine line; `dim` = how bright the shadow's are against the letters'.
 */
export function grainsOf({ isShadow, layout: { TPX, TPY } }, p, cell, dim = 1) {
  // Letters beyond the measured ones, and any glyph a font of the user's own may hold.
  const ink = inkOf(cell.c) ?? (cell.fine ? inkOf(TEXT) : new Array(PARTS).fill(1));
  const most = cell.fine ? 1 : Math.max(...ink), light = isShadow(p, cell.i, cell.c) ? dim : 1;
  return ink.flatMap((v, q) => (v < FAINT * most ? [] : [{
    cell, ink: (light * v) / most,
    x: cell.x + (((q % SX) + 0.5) / SX - 0.5) * TPX, y: cell.y + ((Math.floor(q / SX) + 0.5) / SY - 0.5) * TPY,
  }]));
}

// Runs of at most this many cells go over to the longer of the runs beside them,
// blanks between them or not. A glyph says how bright its cell is within its band,
// so scattered grains look the same and cost a third less than in bands of their own.
const SHORT = 6;

/** Band indices of one row with the short runs merged, but for the cells of `marks`, whose band is their own. */
function calm(bands, marks) {
  const runs = []; // { band, cells }
  despeckle(bands).forEach((band, i) => {
    if (band < 0) return;
    if (runs.at(-1)?.band === band) runs.at(-1).cells.push(i);
    else runs.push({ band, cells: [i] });
  });
  const out = bands.slice();
  runs.forEach((run, k) => {
    const longest = run.cells.length > SHORT ? run
      : [runs[k - 1], runs[k + 1]].filter(Boolean).reduce((a, b) => (b.cells.length > a.cells.length ? b : a), run);
    for (const i of run.cells) if (!marks[i]) out[i] = longest.band;
  });
  return out;
}

/**
 * One frame as SVG rows: `still(cell)` = the cell shows its own glyph as it
 * did in the settled line, `light` = what is lit in the other cells, in classes
 * matterCss(fill, cls). `marks` = glyphs { c, band } drawn over the light, by
 * cellAt(). `scattered` = the light is loose grains: the short runs of their bands
 * are merged, and a line drawn in letters does not fall into blocks.
 */
export function matterRows(ctx, grid, light, still, cls, { marks = [], scattered = false } = {}) {
  const { layout: { TPX, TPY, rowY }, num, num2, runs, loose } = ctx;
  const { first, top, ROWS, COLS } = grid;
  const { bandOf, glyph } = scattered && !grid.solid ? LETTERS : BLOCKS;
  const own = Array.from({ length: ROWS }, () => new Array(COLS).fill(" "));
  for (const c of grid.cells) if (still(c)) own[c.i - top][c.col - first] = c.c;
  const samples = new Float64Array(PARTS);
  const letters = [], matter = [];
  own.forEach((row, r) => {
    const y = num(rowY(0) + (r + top) * TPY);
    const settled = row.slice(-first).join("").trimEnd();
    letters.push(settled ? `<text class="tx" y="${y}">${runs(settled, grid.p, r + top)}</text>` : "");
    const lit = row.map((c, col) => {
      if (c !== " ") return { band: -1 };
      const mark = marks[r * COLS + col];
      if (mark) return mark;
      for (let q = 0; q < PARTS; q++) samples[q] = light[(r * SY + Math.floor(q / SX)) * COLS * SX + col * SX + (q % SX)];
      return { band: bandOf(samples), samples: samples.slice() };
    });
    const found = lit.map((c) => c.band);
    const bands = scattered ? calm(found, marks.slice(r * COLS, (r + 1) * COLS)) : despeckle(found);
    const chars = lit.map(({ c, samples: s }, col) => (bands[col] < 0 ? " " : c ?? glyph(s, bands[col], r * COLS + col)));
    const drawn = chars.map((c, col) => (c === " " ? -1 : bands[col]));
    const from = drawn.findIndex((b) => b >= 0), to = drawn.findLastIndex((b) => b >= 0) + 1;
    matter.push(from < 0 ? "" : bandedRow(` x="${num2((first + from) * TPX)}" y="${y}"`, chars.slice(from, to), drawn.slice(from, to), cls, ctx.run));
  });
  const all = matter.join(""), painted = loose(grid.p, all);
  return painted === all ? letters.map((row, r) => row + matter[r]).join("") : letters.join("") + painted;
}

/**
 * render() of an exit that is a film of matter: film(ctx, p, times, cls) → tagline
 * p's frames as SVG rows at `times`, shares of the exit; `cls` = the prefix of its
 * classes; `clear` = the share after which the letters' place is free for the field.
 */
export const matterExit = (cls, clear, film) => (ctx) => {
  const { fill, exitTicks: N, exitSeconds, leaves } = ctx;
  const tick = exitSeconds / N, times = Array.from({ length: N }, (_, k) => (k + 1) / (N + 1));
  return {
    frames: (p) => flipbook(ctx, film(ctx, p, times, cls), p, leaves, tick, `${cls}f`),
    css: `\n${matterCss(fill, cls)}\n${flipCss(ctx, tick, `${cls}f`)}`,
    stop: [`.${cls}f`],
    extraGlyphs: MATTER_GLYPHS,
    knockOut: exitSeconds * clear,
  };
};

/**
 * Frames as a flipbook that starts `start` s into the tagline's slot and
 * shows each for `tick` s: `cls` frames, whose flipCss is theirs to add.
 */
export const flipbook = (ctx, frames, p, start, tick, cls) => frames.map((body, k) =>
  // Whole ms: rounded any coarser, a frame can end before the next one shows.
  (body ? `<g class="${cls}" style="animation-delay:${+(p * ctx.layout.SLOT_T + start + k * tick).toFixed(3)}s">${body}</g>` : "")).join("");
export const flipCss = ({ layout: { TDUR, TFONT }, pct }, tick, cls) =>
  `.${cls}{visibility:hidden;font-size:${TFONT}px}${animate(cls, TDUR)}` +
  keyframes(cls, [["0", "visibility:visible"], [pct(tick), "visibility:hidden"], ["100", "visibility:hidden"]]);
