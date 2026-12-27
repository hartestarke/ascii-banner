// How a field is drawn where the config does not say: its cells, their size, and
// its loop. A preset's own `look` holds what it wants otherwise.

/** The kinds of cells there are. */
export const CELLS = ["ramp", "half", "shape"];
/** For shades that change slowly from cell to cell. */
export const SHADES = { cells: "ramp", fontSize: 14, rowPitch: 16, fps: 10, loopSeconds: 20 };
/** For lines a few px wide, which would fall between the cells of SHADES. */
export const STROKES = { cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8 };

/** The height of a full block in the bundled font, em. */
export const BLOCK_HEIGHT = 1.32;
/** px and share of a block's height that rows of blocks overlap by, see resolveConfig(). */
export const BLOCK_OVERLAP_MIN = 1, BLOCK_OVERLAP_MAX = 0.25;

/**
 * All of a preset's look. Where it has one its rows go with the size of type, the
 * config's if that gives one, within what blocks allow; without one they are those of SHADES.
 */
export function lookOf({ look }, given = {}, blockHeight = BLOCK_HEIGHT) {
  if (!look) return SHADES;
  const whole = { ...SHADES, ...look }, cells = given.cells ?? whole.cells, fontSize = given.fontSize ?? whole.fontSize;
  const { rowPitch, fontSize: per } = look.rowPitch ? whole : SHADES, pitch = (rowPitch / per) * fontSize, block = fontSize * blockHeight;
  const most = Math.floor((block - BLOCK_OVERLAP_MIN) * 100 + 1e-6) / 100, least = Math.ceil(block * (1 - BLOCK_OVERLAP_MAX) * 100 - 1e-6) / 100;
  return { ...whole, rowPitch: cells === "ramp" ? +pitch.toFixed(2) : Math.max(least, Math.min(most, +pitch.toFixed(2))) };
}
