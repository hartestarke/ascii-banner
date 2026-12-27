// Named glyph sets that field.ramp and reveal.pool take in place of a string of
// their own. Each is written as a ramp, levels dim → bright separated by spaces,
// and every glyph is in the bundled font subset (fonts/glyphs.txt). Levels are
// ordered by eye, dim to bright, not by measured ink; binary is 0 then 1 by
// convention, though 0 inks more.
export const GLYPH_SETS = {
  classic: ":. !/ \\| 1? 7* 25 %0 &# 8@",
  digits: "7 4 1 2 6 3 9 5 0 8",
  // · and ∙ are the same dot 20 units apart, so only one of them is a level;
  // ◉ inks less than ●, so the solid dot is the brightest.
  dots: "· • ○ ◉ ●",
  squares: "▫ ▪ □ ■",
  shapes: "◇ △ ◆ ▲",
  shade: "░ ▒ ▓ █",
  binary: "0 1",
  lines: "┊ ┆ │ ┃",
  // For field.cells "shape", which draws the blocks in its brightest band only.
  // No upright strokes: a flat grey cell matches | and i best, and whole areas
  // of them read as a barcode across whatever the field does.
  shape: "`'., -_~:; ^\"=+ /\\()<> ?7* 253 0%# &8@ ▖▗▘▝▂▃▎▍ ▄▀▌▐▅▆ ▙▛▜▟▇█",
};
/** field.ramp for a null one under field.cells "shape". */
export const SHAPE_SET = "shape";

/** Split the ramp string into levels; level 0 (empty) is implicit. */
export function parseRamp(ramp) {
  return [[], ...ramp.trim().split(/\s+/).filter(Boolean).map((lv) => [...lv])];
}

// A lone lowercase word is read as a set name, so a misspelt name fails instead
// of drawing its letters as a one-level ramp; a single glyph stays the user's own.
export const SET_NAME = /^[a-z]{2,}$/;
