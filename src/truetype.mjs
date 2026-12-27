// TrueType: the outlines of a .ttf, enough to draw a tagline. Read are cmap
// formats 4 and 12, simple and composite glyphs and the advance widths. A
// variable font gives its default instance; hinting, kerning and ligatures
// are left out, since a letter lands on whole text cells anyway.
import { ConfigError } from "./checks.mjs";
import { readBytes } from "./platform.mjs";

// The first four bytes of a font file.
const TRUETYPE = new Set(["\0\x01\0\0", "true"]);
const OTHERS = {
  OTTO: "has PostScript (CFF) outlines; convert it to TrueType (.ttf)",
  ttcf: "is a font collection; extract one font of it as .ttf",
  wOFF: "is a WOFF web font; give the .ttf it was made from",
  wOF2: "is a WOFF2 web font; give the .ttf it was made from",
};
const TABLES = ["head", "loca", "glyf", "cmap", "hhea", "hmtx"];
/** The four characters that name what follows them in a font file. */
const tagAt = (bytes, i) => String.fromCharCode(...bytes.subarray(i, i + 4));

// Chords a quadratic curve is cut into: at a dozen rows to a letter more do not show.
const CHORDS = 6;
// Composite glyphs nested deeper are a cycle; one glyph of more parts or points is no letter.
const MAX_DEPTH = 6, MAX_PARTS = 200, MAX_POINTS = 65535;
// Old symbol fonts keep their characters up here in a map of their own (platform 3, encoding 0).
const SYMBOLS = 0xf000;

// Glyph flags (glyf table, OpenType spec).
const ON_CURVE = 1, X_SHORT = 2, Y_SHORT = 4, REPEAT = 8, X_SAME = 16, Y_SAME = 32;
const WORDS = 1, XY_VALUES = 2, ONE_SCALE = 8, MORE = 32, TWO_SCALES = 64, MATRIX = 128;

/**
 * { capHeight, gid(codePoint) → glyph index or 0, advance(gid), contours(gid) →
 * closed polylines [[x, y], …] in font units, y up }; capHeight is 0 if the font
 * does not say. `name` labels errors.
 */
export function loadTrueType(path, name = path) {
  let buf;
  try {
    buf = readBytes(path);
  } catch (e) {
    throw new ConfigError(`cannot read ${path} (${e.code ?? e.message})`);
  }
  const magic = tagAt(buf, 0);
  if (!TRUETYPE.has(magic)) throw new ConfigError(`${name} ${OTHERS[magic] ?? "is not a TrueType (.ttf) font"}`);
  const guard = (read) => (...args) => {
    try {
      return read(...args);
    } catch (e) {
      if (!(e instanceof RangeError)) throw e; // an offset past the end of the file
      throw new ConfigError(`${name} is damaged: a table points outside the file`);
    }
  };
  return guard(parse)(buf, name, guard);
}

function parse(buf, name, guard) {
  const d = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const at = {};
  for (let i = 0, n = d.getUint16(4); i < n; i++) {
    const o = 12 + i * 16;
    at[tagAt(buf, o)] = d.getUint32(o + 8);
  }
  const lack = TABLES.filter((t) => !(t in at));
  if (lack.length) throw new ConfigError(`${name} has no ${lack.join(", ")} table`);
  const tooComplex = () => new ConfigError(`${name} is damaged: a glyph of more than ${MAX_PARTS} parts or ${MAX_POINTS} points`);
  const longLoca = d.getInt16(at.head + 50) === 1;
  const metrics = d.getUint16(at.hhea + 34); // glyphs past these repeat the last advance
  const glyphAt = (g) => at.glyf + (longLoca ? d.getUint32(at.loca + g * 4) : d.getUint16(at.loca + g * 2) * 2);

  // `spent` counts over all the parts of one glyph.
  function contours(g, depth = 0, spent = { parts: 0, points: 0 }) {
    const from = glyphAt(g);
    if (from === glyphAt(g + 1) || depth > MAX_DEPTH) return [];
    const count = d.getInt16(from);
    if (count >= 0) {
      const own = simpleContours(d, from + 10, count);
      spent.points += own.reduce((n, c) => n + c.length, 0);
      if (spent.points > MAX_POINTS) throw tooComplex();
      return own;
    }
    const out = [];
    let o = from + 10, flags;
    do {
      flags = d.getUint16(o);
      const part = d.getUint16(o + 2);
      if (++spent.parts > MAX_PARTS) throw tooComplex();
      o += 4;
      const int = flags & WORDS ? () => d.getInt16((o += 2) - 2) : () => d.getInt8(o++);
      const [a, b] = [int(), int()];
      const [dx, dy] = flags & XY_VALUES ? [a, b] : [0, 0]; // point numbers otherwise: rare, unshifted
      const scale = () => d.getInt16((o += 2) - 2) / 16384;
      let xx = 1, xy = 0, yx = 0, yy = 1;
      if (flags & ONE_SCALE) xx = yy = scale();
      else if (flags & TWO_SCALES) [xx, yy] = [scale(), scale()];
      else if (flags & MATRIX) [xx, xy, yx, yy] = [scale(), scale(), scale(), scale()];
      for (const c of contours(part, depth + 1, spent)) out.push(c.map(([x, y]) => [x * xx + y * yx + dx, x * xy + y * yy + dy]));
    } while (flags & MORE);
    return out;
  }

  const os2 = at["OS/2"];
  const code = cmap(d, at.cmap, name);
  return {
    capHeight: os2 && d.getUint16(os2) >= 2 ? d.getInt16(os2 + 88) : 0,
    gid: guard((c) => code(c) || (c < 0x100 ? code(SYMBOLS + c) : 0)),
    advance: guard((g) => d.getUint16(at.hmtx + Math.min(g, metrics - 1) * 4)),
    contours: guard((g) => contours(g)),
  };
}

function cmap(d, at, name) {
  let best = null;
  for (let i = 0, n = d.getUint16(at + 2); i < n; i++) {
    const platform = d.getUint16(at + 4 + i * 8), o = at + d.getUint32(at + 8 + i * 8), format = d.getUint16(o);
    if ((platform === 0 || platform === 3) && (format === 4 || format === 12) && !(best?.format >= format)) best = { format, o };
  }
  if (!best) throw new ConfigError(`${name} has no Unicode character map this reads (cmap format 4 or 12)`);
  const { o } = best;
  if (best.format === 12)
    return (code) => {
      for (let i = 0, n = d.getUint32(o + 12); i < n; i++) {
        const group = o + 16 + i * 12, first = d.getUint32(group);
        if (code >= first && code <= d.getUint32(group + 4)) return d.getUint32(group + 8) + code - first;
      }
      return 0;
    };
  const segments = d.getUint16(o + 6) / 2;
  const ends = o + 14, starts = ends + segments * 2 + 2, deltas = starts + segments * 2, offsets = deltas + segments * 2;
  return (code) => {
    for (let i = 0; i < segments; i++) {
      if (code > d.getUint16(ends + i * 2)) continue;
      const first = d.getUint16(starts + i * 2);
      if (code < first) return 0;
      const delta = d.getUint16(deltas + i * 2), here = offsets + i * 2, offset = d.getUint16(here);
      if (!offset) return (code + delta) & 0xffff;
      const g = d.getUint16(here + offset + (code - first) * 2);
      return g && (g + delta) & 0xffff;
    }
    return 0;
  };
}

function simpleContours(d, o, count) {
  const ends = Array.from({ length: count }, (_, i) => d.getUint16(o + i * 2));
  o += count * 2;
  o += 2 + d.getUint16(o); // the hinting program
  const n = count ? ends.at(-1) + 1 : 0, flags = [];
  while (flags.length < n) {
    const f = d.getUint8(o++);
    flags.push(f);
    if (f & REPEAT) for (let r = d.getUint8(o++); r > 0; r--) flags.push(f);
  }
  const axis = (short, same) => {
    let v = 0;
    return flags.map((f) => {
      if (f & short) v += (f & same ? 1 : -1) * d.getUint8(o++);
      else if (!(f & same)) v += d.getInt16((o += 2) - 2);
      return v;
    });
  };
  const xs = axis(X_SHORT, X_SAME), ys = axis(Y_SHORT, Y_SAME);
  return ends.map((end, i) => {
    const pts = [];
    for (let k = i ? ends[i - 1] + 1 : 0; k <= end; k++) pts.push({ x: xs[k], y: ys[k], on: flags[k] & ON_CURVE });
    return flatten(pts);
  }).filter((line) => line.length > 2);
}

/** A contour's points, on and off its curves, as one closed polyline. */
function flatten(pts) {
  // Between two control points lies an implied point on the curve.
  const all = pts.flatMap((p, i) => {
    const q = pts[(i + 1) % pts.length];
    return p.on || q.on ? [p] : [p, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, on: 1 }];
  });
  const start = all.findIndex((p) => p.on);
  if (start < 0) return [];
  all.push(...all.splice(0, start));
  return all.flatMap((p, i) => {
    if (p.on) return [[p.x, p.y]];
    const a = all[i - 1], b = all[(i + 1) % all.length];
    return Array.from({ length: CHORDS - 1 }, (_, k) => {
      const t = (k + 1) / CHORDS, u = 1 - t;
      return [u * u * a.x + 2 * u * t * p.x + t * t * b.x, u * u * a.y + 2 * u * t * p.y + t * t * b.y];
    });
  });
}
