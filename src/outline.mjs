// Outline fonts as taglines: every letter of a TrueType font is drawn into text
// cells, `rows` rows to a capital, and each cell takes the glyph whose ink lies
// most like the letter in it (shape.mjs). The baseline and the capitals' tops
// fall on cell edges, and a letter starts on a whole column, so it looks the
// same wherever it stands.
import { ConfigError } from "./checks.mjs";
import { INKS } from "./fonts.mjs";
import { SX, SY, shapePicker } from "./shape.mjs";
import { loadTrueType } from "./truetype.mjs";

// Points tested across and down each of a cell's SX × SY parts.
const FINE = 4;
const ACROSS = SX * FINE, DOWN = SY * FINE;
const PARTS = SX * SY;
// A text cell is 0.6 em wide on a 1.2 em pitch.
const COLS_PER_ROW = 2;
// Characters that are meant to draw nothing: spaces and format marks.
const INVISIBLE = /[\s\p{Cf}]/u;
// A letter wider or taller than this many capitals is a damaged font's, or its H is.
const MAX_REACH = 40;
// The least a space takes, as a share of a capital's height: in cells this coarse a
// narrow one closes up.
const SPACE = 0.5;

/** A face (face.mjs) from the TrueType file at `path`: `rows` text rows to a capital, drawn in the glyphs of `ink`; `key` = what an error of lay() starts with. */
export function outlineFace(path, name, { rows, ink }, key) {
  const font = loadTrueType(path, name);
  const gid = (ch) => font.gid(ch.codePointAt(0));
  const capital = gid("H") ? extent(font.contours(gid("H")), 1)[1] : font.capHeight;
  if (!(capital > 0)) throw new ConfigError(`${name} has no letter H to measure its capitals by`);
  const unit = capital / rows; // font units per row
  const pick = shapePicker([...INKS[ink]], { variety: 0 });

  const blank = new Set(), fine = new Set();
  const cache = new Map();
  const letter = (g) => {
    if (!cache.has(g)) {
      const drawn = raster(font.contours(g), unit, rows, `${key}: ${name}`);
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
    fine,
    fallback: gid("?") ? '"?"' : "missing-character",
    lay(text, missing, label) {
      const letters = [...text].map((ch) => {
        const g = gid(ch);
        if (g) {
          const l = letter(g);
          if (!l.cells && !INVISIBLE.test(ch)) blank.add(ch);
          if (l.cells && !inks(l)) fine.add(ch);
          return l;
        }
        missing.add(ch);
        return letter(gid("?"));
      });
      let x = 0;
      const starts = letters.map((l) => (x += l.advance) - l.advance);
      // Swashes and slants reach out of a letter's own width, at the line's ends too.
      const inked = letters.flatMap((l, i) => (l.cells ? [{ ...l, at: starts[i] + l.from }] : []));
      if (!inked.length) throw new ConfigError(`${label} renders blank in ${name}`);
      // Spaces before the first letter and after the last stay, as a figlet font keeps them.
      const first = letters.findIndex((l) => l.cells), last = letters.findLastIndex((l) => l.cells);
      const left = Math.min(...inked.map((l) => l.at)) - starts[first];
      const cols = Math.max(...inked.map((l) => l.at + l.cols)) - left + x - starts[last] - letters[last].advance;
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
      const from = out.findIndex((r) => r.trim()), to = out.findLastIndex((r) => r.trim());
      if (from < 0) throw new ConfigError(`${label} renders blank in ${name}`);
      // The spans tile the line: a reveal that cuts it at them leaves nothing out.
      const edge = (i) => (i === 0 ? 0 : i === letters.length ? cols : Math.min(cols, Math.max(0, starts[i] - left)));
      return { rows: out.slice(from, to + 1), rise: top - from, spans: letters.map((_, i) => [edge(i), edge(i + 1)]) };
    },
  };
}

/** The least and the greatest x (axis 0) or y (axis 1) of some contours. */
function extent(contours, axis) {
  let low = Infinity, high = -Infinity;
  for (const c of contours)
    for (const p of c) {
      low = Math.min(low, p[axis]);
      high = Math.max(high, p[axis]);
    }
  return [low, high];
}

/**
 * Contours → { from, cols, top, height, cells }: the first column inked and how
 * many, the rows above the baseline and how many, and the ink in every part of
 * every cell, [0, 1]; {} for a blank.
 */
function raster(contours, unit, rows, label) {
  if (!contours.length) return {};
  const lines = contours.map((c) => c.map(([x, y]) => [(x / unit) * COLS_PER_ROW * ACROSS, (-y / unit) * DOWN]));
  const reach = (i, size) => {
    const [a, b] = extent(lines, i), low = Math.floor(a / size);
    return [low, Math.max(1, Math.ceil(b / size) - low)];
  };
  const [from, cols] = reach(0, ACROSS), [above, height] = reach(1, DOWN);
  if (height > MAX_REACH * rows || cols > MAX_REACH * rows * COLS_PER_ROW)
    throw new ConfigError(`${label} has a letter over ${MAX_REACH} times as large as its H; the font is damaged`);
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
