// Dissolve: the letters sink back in the ordered-dither order that reveal
// "dissolve" brings them in by, reversed: the cell that came first goes last.
// The order runs along the line as a wave, and on its way out a cell passes
// through ever thinner glyphs, so the wave is a gradient with a dithered edge
// instead of a line of cells going dark.
import { GLYPH_SHAPES } from "../glyphshapes.mjs";
import { shuffle } from "../reveals/common.mjs";
import reveal from "../reveals/dissolve.mjs";
import { SHAPE_DIGITS, SX, SY, isBlock } from "../shape.mjs";
import { cellFrames, closeHole, inked } from "./cells.mjs";

const THINS = [0.5, 0.25, 0]; // ink left of a cell's glyph, stage by stage
const STAGE = 0.055; // share of the exit a stage lasts
const LEAN = 2; // columns the wave is behind by on each row down: about 45° on screen
const GATHERS = 1.4; // how slowly the wave gets going: 1 = steady
const SHADOW_LATE = 0.35; // place in the order of every shadow stroke: a letter loses its shadow whole, then crumbles
const LINGERS = 1.5; // how far the last cells of the order trail behind the others: 1 = evenly spread

// What a glyph thins to, whichever of its family lies most like it. Upright
// strokes are for the box-drawing one alone: they are as close to a flat grey
// as a shade or a colon is, and a dithered row of them reads as a barcode.
const SHADES = "▓▒░·";
const LINES = "─│┌┐└┘┄┆┈┊╌╎·";
const MARKS = "*+=~-_:;,.'·";
const isLine = (c) => c >= "─" && c <= "╿";
const familyOf = (c) => [...(isBlock(c) ? SHADES : isLine(c) ? LINES : MARKS)];
const PLAIN = "#"; // stands in for a glyph of a custom font whose ink is unknown

const INK = new Map(); // glyph → its ink in each part of the cell
{
  const parts = SX * SY, chars = [...GLYPH_SHAPES];
  for (let i = 0; i < chars.length; i += 1 + parts) INK.set(chars[i], chars.slice(i + 1, i + 1 + parts).map((d) => SHAPE_DIGITS.indexOf(d)));
}
const sum = (list) => list.reduce((a, b) => a + b, 0);

/** The glyphs `glyph` thins to, one per THINS. */
function thinner(glyph) {
  const ink = INK.get(glyph) ?? INK.get(PLAIN);
  const family = familyOf(glyph);
  const lighter = family.filter((g) => sum(INK.get(g)) < sum(ink));
  return THINS.map((left) => {
    const off = (g) => sum(INK.get(g).map((v, q) => (v - ink[q] * left) ** 2));
    return (lighter.length ? lighter : family.slice(-1)).reduce((best, g) => (off(g) < off(best) ? g : best));
  });
}

/** Rank of cell (x, y) in the n × n Bayer matrix, n a power of two. */
function bayer(x, y, n) {
  let rank = 0;
  for (let bit = 1; bit < n; bit *= 2) rank = 4 * rank + (y & bit ? (x & bit ? 1 : 3) : x & bit ? 2 : 0);
  return rank;
}

export default {
  defaults: {
    ...reveal.defaults,
    stagger: 0.65, // share of the time the wave takes along the line; 0 = the whole line at once, 1 = a front with no order in it
  },

  validate(o, v) {
    reveal.validate(o, v);
    v.unit("stagger");
  },

  render(ctx) {
    const { o, cfg, figs, layout: { TPX, TROWS }, H, fill, jitter, exitTicks: N, exitSeconds } = ctx;
    const M = o.matrix;
    // Both orders are the reveal's own, seeds included, so the pair matches cell by cell.
    const order = o.order === "random"
      ? shuffle(M * M, (i) => jitter(i * 389 + 71))
      : Array.from({ length: M * M }, (_, c) => bayer(c % M, Math.floor(c / M), M));
    const stage = Math.max(1, Math.round(N * STAGE));
    const stages = Math.min(THINS.length, N - 1); // the thinnest ones, if there is no time for all
    const T = N - stages * stage;
    // Tick at which a cell comes loose: `x` = how far along the wave it is, `late` = its place in the order, both 0..1.
    const starts = (x, late) => Math.max(1, Math.round(T * (o.stagger * x ** (1 / GATHERS) + (1 - o.stagger) * late ** LINGERS)));

    const shadow = new Set(cfg.tagline.shadowGlyphs);
    // A shadow stroke just goes: it is faint enough as it is.
    const ladders = new Map([...new Set(figs.flat().join(""))].filter((g) => g !== " ").map((g) =>
      [g, shadow.has(g) ? [] : thinner(g).slice(THINS.length - stages)]));
    const waves = figs.map((_, p) => {
      const along = inked(ctx, p).map(({ i, c }) => c + LEAN * i);
      const first = Math.min(...along), range = Math.max(...along) - first || 1;
      return (i, c) => Math.min(1, Math.max(0, (c + LEAN * i - first) / range));
    });
    const pieces = figs.map((_, p) => inked(ctx, p).flatMap(({ i, c, glyph }) => {
      const late = 1 - order[(i % M) * M + (c % M)] / (M * M - 1);
      const from = starts(waves[p](i, c), shadow.has(glyph) ? SHADOW_LATE : late);
      return [{ i, c, glyph, from: 0, to: from }, ...ladders.get(glyph).map((thin, k) =>
        ({ i, c, glyph: thin, from: from + k * stage, to: from + (k + 1) * stage, look: "xvt" }))];
    }));
    const { frames, css } = cellFrames(ctx, pieces, "xv");
    // The field comes back over a column when half its cells are half way out.
    const hole = closeHole(ctx, "xvk", (p, k) => {
      const cols = figs[p][0].length;
      const back = (c) => starts(waves[p]((TROWS - 1) / 2, c), 0.5) + (stages * stage) / 2;
      let c = 0;
      while (c < cols && back(c) <= k) c++;
      return { open: c ? [[c * TPX, -H, cols * TPX + H, 2 * H]] : null };
    });
    return {
      frames: (p) => hole.defs(p) + frames(p),
      css: `\n.xvt{${fill(1)}}\n${css}${hole.css}`,
      stop: ["[class^=xv]", ...hole.stop],
      extraGlyphs: [...ladders.values()].flat().join(""),
      knockOut: exitSeconds,
    };
  },
};
