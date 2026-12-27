// The tagline font behind one interface, whichever kind of file it is:
//   { name, blank, lay(text, missing, label) → { rows, rise, spans } }
// rows and spans as figletLaid() gives them; `blank` holds the characters the
// font draws as nothing (an outline font's fill in as it lays them), lay() adds those it lacks to `missing`, and `rise` is
// the rows a line has above its baseline: 0 from a figlet font, whose lines are all as tall.
import { figletLaid, loadFlf } from "./figlet.mjs";
import { BUNDLED_FONTS, isBundledFont, isOutlineFont } from "./fonts.mjs";
import { outlineFace } from "./outline.mjs";
import { NO_SHADOW, castShadow } from "./shadow.mjs";

/** `name` is a bundled font's or labels errors; layout, rows and ink as in a resolved config's tagline block. */
export function loadFace(path, name, { layout, rows, ink }) {
  if (isOutlineFont(path)) return outlineFace(path, name, { rows, ink });
  const flf = loadFlf(path, name, { layout, marks: isBundledFont(name) ? BUNDLED_FONTS[name].marks : {} });
  return { name, blank: flf.blank, lay: (text, missing, label) => ({ ...figletLaid(flf, text, missing, label), rise: 0 }) };
}

/**
 * Every line of every tagline, laid on one baseline, then the shadow cast:
 * taglines[p] = the lines of tagline p.
 */
export function layTaglines(face, taglines, { shadow, missing }) {
  const laid = taglines.map((t, p) => t.split("\n").map((line) => face.lay(line, missing, `taglines[${p}]`)));
  const most = Math.max(0, ...laid.flat().map((l) => l.rise));
  return laid.map((lines) => lines.map(({ rows, rise, spans }) => {
    const line = { rows: [...Array(most - rise).fill(" ".repeat(rows[0].length)), ...rows], spans };
    return shadow === NO_SHADOW ? line : castShadow(line, shadow);
  }));
}
