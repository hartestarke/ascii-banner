// The tagline font behind one interface, whichever kind of file it is:
//   { name, blank, fine, fallback, lay(text, missing, label) → { rows, rise, spans } }
// rows and spans as figletLaid() gives them; `rise` is the rows a line has above
// its baseline: 0 from a figlet font, whose lines are all as tall. Characters it
// lacks go into `missing` and are drawn as its `fallback` glyph; `blank` are those
// the font has an empty glyph for, `fine` those with strokes too thin to show at
// this size (both filled in by lay() for an outline font).
import { figletLaid, loadFlf } from "./figlet.mjs";
import { BUNDLED_FONTS, isBundledFont, isOutlineFont } from "./fonts.mjs";
import { outlineFace } from "./outline.mjs";
import { NO_SHADOW, castShadow, dropShadow } from "./shadow.mjs";

/** `name` is a bundled font's or labels errors; layout, rows and ink as in a resolved config's tagline block. */
export function loadFace(path, name, { layout, rows, ink }) {
  if (isOutlineFont(path)) return outlineFace(path, name, { rows, ink });
  const flf = loadFlf(path, name, { layout, marks: isBundledFont(name) ? BUNDLED_FONTS[name].marks : {} });
  return { name, blank: flf.blank, fine: new Set(), fallback: '"?"', lay: (text, missing, label) => ({ ...figletLaid(flf, text, missing, label), rise: 0 }) };
}

/**
 * Every line of every tagline, laid on one baseline, with the shadow the config
 * asks for: taglines[p] = the lines of tagline p. `label(p)` names one in errors.
 */
export function layTaglines(face, taglines, { shadow, shadowGlyphs }, { missing = new Set(), label = (p) => `taglines[${p}]` } = {}) {
  const laid = taglines.map((t, p) => t.split("\n").map((line) => face.lay(line, missing, label(p))));
  const most = Math.max(0, ...laid.flat().map((l) => l.rise));
  return laid.map((lines) => lines.map(({ rows, rise, spans }) => {
    const own = shadow === null || !shadowGlyphs ? rows : dropShadow(rows, shadowGlyphs);
    const line = { rows: [...Array(most - rise).fill(" ".repeat(rows[0].length)), ...own], spans };
    return shadow === null || shadow === NO_SHADOW ? line : castShadow(line, shadow);
  }));
}
