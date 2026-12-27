// Outline fonts as taglines: every letter of a TrueType font is drawn into text
// cells, `rows` rows to a capital, and each cell takes the glyph whose ink lies
// most like the letter in it (shape.mjs). The baseline and the capitals' tops
// fall on cell edges, and a letter starts on a whole column, so it looks the
// same wherever it stands.
import { ConfigError } from "./config.mjs";
import { INKS } from "./fonts.mjs";
import { SX, SY, shapePicker } from "./shape.mjs";
import { loadTrueType } from "./truetype.mjs";

// Points tested across and down each of a cell's SX × SY parts.
const FINE = 4;
const ACROSS = SX * FINE, DOWN = SY * FINE;
const PARTS = SX * SY;
// A text cell is 0.6 em wide on a 1.2 em pitch.
const COLS_PER_ROW = 2;
// The least a space takes, as a share of a capital's height: in cells this coarse a
// narrow one closes up.
const SPACE = 0.5;

/** A face (face.mjs) from the TrueType file at `path`: `rows` text rows to a capital, drawn in the glyphs of `ink`. */
export function outlineFace(path, name, { rows, ink }) {
  const font = loadTrueType(path, name);
  const outline = (ch) => font.contours(font.gid(ch.codePointAt(0)));
  const capital = Math.max(0, ...outline("H").flat().map(([, y]) => y));
  if (!capital) throw new ConfigError(`tagline.font: ${name} has no letter H to measure its capitals by`);
  const unit = capital / rows; // font units per row
  const pick = shapePicker([...INKS[ink]], { variety: 0 });

  const blank = new Set(); // letters too fine to ink a single cell at this size
  const cache = new Map();
  const letter = (g) => {
    if (!cache.has(g)) {
      const drawn = raster(font.contours(g), unit);
      const advance = Math.max(font.advance(g) / unit, drawn.cells ? 0 : rows * SPACE);
      cache.set(g, { advance: Math.max(1, Math.round(advance * COLS_PER_ROW)), ...drawn });
    }
    return cache.get(g);
  };

  const inks = (l) => {
    for (let k = 0; k < l.cells.length; k += PARTS) if (pick(l.cells.subarray(k, k + PARTS), 0) !== " ") return true;
    return false;
  };

  return {
    name,
    blank,
    lay(text, missing, label) {
      const letters = [...text].map((ch) => {
        const g = font.gid(ch.codePointAt(0));
        if (g) {
          const l = letter(g);
          if (l.cells && !inks(l)) blank.add(ch);
          return l;
        }
        missing.add(ch);
        return letter(font.gid("?".codePointAt(0)));
      });
      let x = 0;
      const starts = letters.map((l) => (x += l.advance) - l.advance);
      // Swashes and slants reach out of a letter's own width, at the line's ends too.
      const inked = letters.flatMap((l, i) => (l.cells ? [{ ...l, at: starts[i] + l.from }] : []));
      if (!inked.length) throw new ConfigError(`${label} renders blank in ${name}`);
      const left = Math.min(...inked.map((l) => l.at)), cols = Math.max(...inked.map((l) => l.at + l.cols)) - left;
      const top = Math.max(...inked.map((l) => l.top)), height = top - Math.min(...inked.map((l) => l.top - l.height));
      const parts = new Float64Array(height * cols * PARTS);
      for (const l of inked)
        l.cells.forEach((v, k) => {
          const cell = Math.floor(k / PARTS), row = top - l.top + Math.floor(cell / l.cols);
          const at = (row * cols + l.at - left + (cell % l.cols)) * PARTS + (k % PARTS);
          parts[at] = Math.max(parts[at], v);
        });
      const out = Array.from({ length: height }, (_, r) =>
        Array.from({ length: cols }, (_, c) => pick(parts.subarray((r * cols + c) * PARTS, (r * cols + c + 1) * PARTS), 0)).join(""));
      const first = out.findIndex((r) => r.trim()), last = out.findLastIndex((r) => r.trim());
      if (first < 0) throw new ConfigError(`${label} renders blank in ${name}`);
      // The spans tile the line: a reveal that cuts it at them leaves nothing out.
      const edge = (i) => (i === 0 ? 0 : i === letters.length ? cols : Math.min(cols, Math.max(0, starts[i] - left)));
      return { rows: out.slice(first, last + 1), rise: top - first, spans: letters.map((_, i) => [edge(i), edge(i + 1)]) };
    },
  };
}

/**
 * Contours → { from, cols, top, height, cells }: the first column inked and how
 * many, the rows above the baseline and how many, and the ink in every part of
 * every cell, [0, 1]; {} for a blank.
 */
function raster(contours, unit) {
  if (!contours.length) return {};
  const lines = contours.map((c) => c.map(([x, y]) => [(x / unit) * COLS_PER_ROW * ACROSS, (-y / unit) * DOWN]));
  const reach = (i, size) => {
    const vs = lines.flat().map((p) => p[i]), low = Math.floor(Math.min(...vs) / size);
    return [low, Math.max(1, Math.ceil(Math.max(...vs) / size) - low)];
  };
  const [from, cols] = reach(0, ACROSS), [above, height] = reach(1, DOWN);
  const width = cols * ACROSS;
  const cells = new Float64Array(height * cols * PARTS);
  for (let row = 0; row < height * DOWN; row++) {
    const y = above * DOWN + row + 0.5, hits = [];
    for (const line of lines)
      line.forEach(([x0, y0], k) => {
        const [x1, y1] = line[(k + 1) % line.length];
        if (y0 <= y !== y1 <= y) hits.push({ x: x0 + ((y - y0) / (y1 - y0)) * (x1 - x0) - from * ACROSS, turn: y1 > y0 ? 1 : -1 });
      });
    hits.sort((a, b) => a.x - b.x);
    let winding = 0;
    hits.forEach(({ x, turn }, k) => {
      winding += turn;
      if (!winding || k + 1 === hits.length) return;
      for (let p = Math.max(0, Math.round(x)); p < Math.min(width, Math.round(hits[k + 1].x)); p++) {
        const cell = Math.floor(row / DOWN) * cols + Math.floor(p / ACROSS);
        const part = Math.floor((row % DOWN) / FINE) * SX + Math.floor((p % ACROSS) / FINE);
        cells[cell * PARTS + part] += 1 / (FINE * FINE);
      }
    });
  }
  return { from, cols, top: -above, height, cells };
}
