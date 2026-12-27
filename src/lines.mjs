// The lines of a tagline. A config gives a tagline as a string, "\n" between its
// lines, as one line with a look of its own ({ text, font, color, ... }), or as a
// list of either. A resolved config holds strings, whose lines look as the
// tagline block says, and lists of lines with every key of their look filled in.

/** What a line can have of its own; null = as the tagline block has it, but for `depth`, columns: null = tagline.depth.size, unless the line is much lower than another (depth.mjs). */
export const LINE_DEFAULTS = {
  text: "",
  font: null, layout: null, shadowGlyphs: null, rows: null, ink: null, shadow: null,
  color: null, gradient: null, depth: null,
};
const FACE = ["font", "layout", "rows", "ink"];
const SHAPE = [...FACE, "shadowGlyphs", "shadow"];

/** A resolved tagline as text, "\n" between its lines. */
export const textOf = (tagline) => (typeof tagline === "string" ? tagline : tagline.map((l) => l.text).join("\n"));

/** The lines of a resolved tagline, each { text, ...look }; `t` = the tagline block. */
export const linesOf = (tagline, t) => typeof tagline === "string"
  ? tagline.split("\n").map((text) => ({ ...LINE_DEFAULTS, ...Object.fromEntries(SHAPE.map((k) => [k, t[k]])), text }))
  : tagline;

const keyOf = (keys) => (line) => JSON.stringify(keys.map((k) => line[k]));
/** Equal for lines set in one face (face.mjs), and for lines set all the same, shadow included. */
export const faceKey = keyOf(FACE);
export const shapeKey = keyOf(SHAPE);
