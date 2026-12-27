// The ASCII marks ANSI Shadow has no shape for, drawn for this project in its
// manner: solid cells here (# = █), the shadow cast by shadow.mjs.
import { castShadow } from "./shadow.mjs";

const SOLID = {
  "\"": ["##.##", "##.##", ".....", ".....", "....."],
  "'": ["##", "##", "..", "..", ".."],
  "`": ["##..", "..##", "....", "....", "...."],
  "+": ["......", "..##..", "######", "..##..", "......"],
  "=": ["......", "######", "......", "######", "......"],
  "~": ["........", ".###..##", "##..###.", "........", "........"],
  "|": ["##", "##", "##", "##", "##"],
  "\\": ["##....", ".##...", "..##..", "...##.", "....##"],
  "{": ["..###", "..##.", "###..", "..##.", "..###"],
  "}": ["###..", ".##..", "..###", ".##..", "###.."],
};

/** Character → its rows, as loadFlf() keeps a glyph. */
export const ANSI_SHADOW_MARKS = Object.fromEntries(Object.entries(SOLID).map(([ch, rows]) =>
  [ch, castShadow({ rows: rows.map((r) => r.replaceAll("#", "█").replaceAll(".", " ")), spans: [] }, "line").rows]));
