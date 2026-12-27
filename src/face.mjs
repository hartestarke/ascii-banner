// The tagline font behind one interface, whichever kind of file it is:
//   { name, outline, blank, fine, fallback, lay(text, missing, label) → { rows, rise, spans } }
// outline = it is drawn out of outlines; rows and spans as figletLaid() gives them; `rise` is the rows a line has above
// its baseline: 0 from a figlet font, whose lines are all as tall. Characters it
// lacks go into `missing` and are drawn as its `fallback` glyph; `blank` are those
// the font has an empty glyph for, `fine` those with strokes too thin to show at
// this size (both filled in by lay() for an outline font).
import { ConfigError } from "./checks.mjs";
import { figletLaid, loadFlf } from "./figlet.mjs";
import { BUNDLED_FONTS, PLAIN, isOutlineFont } from "./fonts.mjs";
import { shapeKey } from "./lines.mjs";
import { outlineFace } from "./outline.mjs";
import { NO_SHADOW, castShadow, dimGlyphs, dropShadow } from "./shadow.mjs";
import { isBlock } from "./shape.mjs";

/** `name` is a bundled font's or labels errors, which start with `key`; layout, rows and ink as in a resolved config's tagline block. */
export function loadFace(path, name, look, key = "tagline.font") {
  try {
    return load(path, name, look, key);
  } catch (e) {
    throw e instanceof ConfigError ? new ConfigError(`${key}: ${e.message}`) : e;
  }
}

function load(path, name, { layout, rows, ink }, key) {
  if (name === PLAIN) return plainFace;
  if (isOutlineFont(path)) return { ...outlineFace(path, name, { rows, ink }, key), outline: true };
  const flf = loadFlf(path, name, { layout, marks: BUNDLED_FONTS[name]?.marks ?? {} });
  return { name, blank: flf.blank, fine: new Set(), fallback: '"?"', lay: (text, missing, label) => ({ ...figletLaid(flf, text, missing, label), rise: 0 }) };
}

// A character the embedded font lacks is the build's to report: it knows the font.
const plainFace = {
  name: PLAIN, blank: new Set(), fine: new Set(), fallback: '"?"',
  lay: (text) => ({ rows: [text], rise: 0, spans: [...text].map((_, i) => [i, i + 1]) }),
};

/**
 * Every line (lines.mjs) of every tagline, taglines[p] = the lines of tagline p,
 * set in the face of faceOf(line) = { face, missing } with the shadow it asks for: { rows, spans, look, dim, apart, depth, solid },
 * look = equal for lines set all the same, which share a baseline; dim = the glyphs
 * drawn at shadowAlpha; apart = nothing in the font keeps the line off the next one;
 * solid = its letters are drawn in blocks, so they can have depth.
 * Characters the face lacks go into `missing`; `label(p)` names a tagline in errors.
 */
export function layTaglines(taglines, faceOf, label = (p) => `taglines[${p}]`) {
  const rises = new Map();
  const laid = taglines.map((lines, p) => lines.map((line) => {
    const look = shapeKey(line), { face, missing } = faceOf(line), set = face.lay(line.text, missing, label(p));
    rises.set(look, Math.max(rises.get(look) ?? 0, set.rise));
    return { ...line, ...set, look, outline: face.outline };
  }));
  return laid.map((lines) => lines.map(({ rows, rise, spans, look, font, outline, shadow, shadowGlyphs, depth }) => {
    const own = shadow === null || !shadowGlyphs ? rows : dropShadow(rows, shadowGlyphs);
    const line = { rows: [...Array(rises.get(look) - rise).fill(" ".repeat(rows[0].length)), ...own], spans };
    const dim = dimGlyphs({ shadow, shadowGlyphs });
    return {
      ...(shadow === null || shadow === NO_SHADOW ? line : castShadow(line, shadow)), look, dim, depth, solid: font !== PLAIN && line.rows.some((row) => [...row].some(isBlock)),
      // A shadow holds the lines apart by itself, and a figlet font has its spacing drawn in, unless its shadow was taken away.
      apart: !dim && (outline || shadow !== null),
    };
  }));
}
