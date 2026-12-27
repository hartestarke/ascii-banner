// A drop shadow for any tagline font (`tagline.shadow`), in place of the one it
// has drawn in: cast one column right and one row down, into the cells the
// letters leave blank.

/** `tagline.shadow` values, "none" apart, and the glyphs each draws, which `tagline.shadowAlpha` dims. */
export const NO_SHADOW = "none";
export const SHADOWS = { line: "═║╔╗╚╝", shade: "░" };

// "line" walks along the letters' right and lower edges, as ANSI Shadow draws it.
// Which of the cells left, above and above left of a blank one are letter → its glyph.
const lineGlyph = (left, up, corner) =>
  left && up ? "╔" : left ? (corner ? "║" : "╗") : up ? (corner ? "═" : "╚") : corner ? "╝" : " ";
const shadeGlyph = (left, up, corner) => (corner ? "░" : " ");

/** The glyphs drawn at shadowAlpha: the cast shadow's, or those of the font itself (`shadowGlyphs`) while no other is asked for. */
export const dimGlyphs = ({ shadow, shadowGlyphs }) => (shadow === null ? shadowGlyphs : SHADOWS[shadow] ?? "");

/** Rows without the glyphs of a drawn-in shadow, and without the blank rows it leaves at the end. */
export function dropShadow(rows, glyphs) {
  const own = new Set(glyphs);
  const out = rows.map((r) => [...r].map((c) => (own.has(c) ? " " : c)).join(""));
  while (out.length > 1 && !out.at(-1).trim()) out.pop();
  return out;
}

/** A laid line { rows, spans } with its shadow; it grows by the column and the row the shadow needs. */
export function castShadow({ rows, spans }, kind) {
  const glyph = kind === "line" ? lineGlyph : shadeGlyph;
  const cols = rows[0].length;
  const lit = (r, c) => (rows[r]?.[c] ?? " ") !== " ";
  const out = Array.from({ length: rows.length + 1 }, (_, r) =>
    Array.from({ length: cols + 1 }, (_, c) => (lit(r, c) ? rows[r][c] : glyph(lit(r, c - 1), lit(r - 1, c), lit(r - 1, c - 1)))).join(""));
  const last = spans.length - 1;
  return { rows: out, spans: spans.map(([a, b], i) => [a, i === last ? cols + 1 : b]) };
}
