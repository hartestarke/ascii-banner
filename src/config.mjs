// DEFAULTS and resolveConfig(), which deep-merges a user config over them,
// rejects unknown keys and checks types and ranges: a typo fails loudly instead
// of rendering something subtly wrong. Preset options (field.options,
// reveal.options) merge over their preset's defaults, not over DEFAULTS.
import {
  ConfigError, check, colourList, describe, didYouMean, expectObject, finite, fraction, hexColour, int, isObj, keywordOrPx, kind, nonNeg, oneOf, plainText, positive, unit, within,
} from "./checks.mjs";
import { BLOCK_HEIGHT, BLOCK_OVERLAP_MAX, BLOCK_OVERLAP_MIN, CELLS, SHADES, lookOf } from "./fields/looks.mjs";
import { FIELD_PRESETS, NO_FIELD } from "./fields/index.mjs";
import { INKS, LAYOUTS, OUTLINE_DEFAULTS, PATH_FONT_DEFAULTS, PLAIN, ROWS, fontFile, isOutlineFont, packagePath } from "./fonts.mjs";
import { SET_NAME, SHAPE_SET, parseRamp } from "./glyphsets.mjs";
import { LINE_DEFAULTS, linesOf, shapeKey } from "./lines.mjs";
import { cwd, isAbsolute, resolve } from "./platform.mjs";
import { registryOf, resolvePlugins } from "./registry.mjs";
import { NO_SHADOW, SHADOWS } from "./shadow.mjs";
import { hasShape, isBlock } from "./shape.mjs";

export { ConfigError, PluginError } from "./checks.mjs";
export { NO_FIELD } from "./fields/index.mjs";

/** The embedded JetBrains Mono subset and the characters it covers. */
export const BUNDLED_FONT = packagePath("fonts/jetbrains-mono.woff2");
export const BUNDLED_GLYPHS = packagePath("fonts/glyphs.txt");

/** size.height of a canvas as tall as its laid-out blocks. */
export const AUTO = "auto";
/** px, the header's (taglines over the field) height when tagline.height is null, unless it fills a card-less canvas. */
export const HEADER_HEIGHT = 240;
/** The keyword widths of the header and of a card; any other width is px. */
const BLOCK_WIDTHS = ["full", "half"];

export const DEFAULTS = {
  // viewBox size; README scales it down responsively. height: AUTO = as tall as
  // the blocks (header and cards) laid out; px = a fixed canvas they must fit.
  size: { width: 880, height: AUTO },
  // the base hue: field, taglines and shadows are all this colour at different
  // alphas unless field.colors / field.gradient / tagline.color say otherwise
  accent: "#E62D42",
  // a palette's name: colours for the letters, the field and the field inside the letters, in
  // place of the accent, wherever none are given; null = all in the accent
  palette: null,
  // rotation order; [] for a pure field. "\n" breaks a tagline into lines. In place of a
  // string, { text, ...LINE_DEFAULTS keys } gives a line a font and colours of its own, and a
  // list of lines makes a tagline of several: [{ text: "Ada", font: "poster" }, { text: "builds engines", font: "plain" }].
  taglines: ["hello world", "ascii banner", "make it yours"],
  tagline: {
    fill: 0.92, // the widest tagline spans at most this fraction of the width...
    maxHeight: null, // ...and the letters at most this fraction of the height: short lines would otherwise
    // grow until the knockout swallows the field; null = MAX_HEIGHT of the font's kind, or for a tagline of unlike lines
    x: 0.5, // centre of each tagline as a fraction of the width, and where the narrower lines of one sit in it: 0 = left, 1 = right
    y: 0.5, // where the taglines sit in the height: 0 = top, 1 = bottom
    margin: 1, // columns a tagline moved aside with x or y keeps clear of the edge
    lineHeight: 1.2, // tagline row pitch, em; █ spans -0.3..1.02em so ≤1.32 stays seamless
    shadowAlpha: 0.5, // alpha of the shadow strokes vs solid blocks
    color: null, // #rrggbb of the letters and of whatever the reveal draws with them; null = accent
    gradient: null, // 2–8 #rrggbb stops spread top → bottom over the letters, in place of color
    shadowColor: null, // #rrggbb of the shadow strokes, still at shadowAlpha; null = as the letters
    // A field that shows through the letters, in place of their flat colour, whatever reveal and exit draw them.
    field: {
      preset: "none", // a field's name; "none" (NO_FIELD) = color or gradient
      options: {}, // merged over the preset's defaults
      colors: null, // 2–8 #rrggbb, dark → bright; null = color, faint to full
      fps: 10, // 0 = one still frame
      loopSeconds: 4, // every frame of it is stored, so this is what it weighs
      gamma: null, // >1 = darker; null = the preset's
      dot: 5, // px, about the side of its dots, which divide a letter cell evenly
      dither: 4, // Bayer matrix (2, 4, 8) that mixes one colour into the next; 0 = plain steps
    },
    // Letters with depth, in fonts of blocks: sides and undersides under the faces, in darker tones of the letters'
    // colour (or in shadowColor). They grow once the line has settled, sway, and fold up before an exit.
    depth: {
      size: 0, // columns the letters are deep; 0 = flat
      turn: 0, // which side of them is seen: -1 = the left one, 1 = the right one, 0 = neither
      tilt: 0.7, // and whether what is under them (1) or on top (-1)
      perspective: 0.8, // how far the far edges run together in the middle of the line; 0 = all letters alike
      sway: 0.6, // how far the view goes to either side of `turn` and back; 0 = still
      seconds: 5, // about one sway there and back
    },
    knockout: 6, // stroke px the field is cleared around the letters; 0 = off
    font: "ansi-shadow", // a font's name, or a path to any .flf or .ttf
    shadow: null, // one of SHADOWS or "none", in place of the font's own; null = the font's own, drawn in or its default
    layout: null, // figlet fonts: one of LAYOUTS; null = the font's default
    shadowGlyphs: null, // figlet fonts: glyphs drawn at shadowAlpha; null = the font's default
    rows: null, // outline fonts: text rows of a capital; null = the font's default
    ink: null, // outline fonts: what the letters are drawn with, one of INKS; null = the font's default
    width: "full", // the header block: "full", "half" or px
    // px; null = HEADER_HEIGHT, or the whole canvas when there are no cards and size.height is px,
    // or 0 (no header) when there are cards and no taglines
    height: null,
  },
  reveal: {
    preset: "scramble", // a reveal's name; "none" = each line shown settled for its slot
    seconds: 2.2, // seconds a line spends revealing
    hold: 5.8, // seconds a settled line holds before the next one starts
    fps: 20, // step rate of stepped reveals; scramble reads as noise below ~15
    pool: null, // glyphs of the scramble / decrypt / glitch noise: a glyph set's name or your own string; null = the field's ramp
    // Merged over the preset's defaults. A top-level `decode: {...}` is the
    // legacy spelling of preset "scramble" with these options.
    options: {},
    // How the settled line leaves, over the last `seconds` of its hold.
    exit: {
      preset: "none", // an exit's name; "none" = it stays to the end and cuts to the next line
      seconds: 1.8, // at most `hold`; 0 = no exit
      fps: 10, // an exit stores one frame per tick, so this is what it weighs
      options: {}, // merged over the exit preset's defaults
    },
  },
  field: {
    // How it is drawn; null = as the preset asks (src/fields/looks.mjs), most of them for 14, 16, 10 and 20
    fontSize: null, // field glyph font-size, px
    rowPitch: null, // row pitch, px; null goes with fontSize where the preset has a look of its own
    fps: null, // flipbook rate; about half a column of motion per flip, the finest the grid can show; 0 = one still frame at stillAt
    loopSeconds: null, // loop length — wave speeds are integer cycles per loop, so the seam is exact
    stillAt: null, // second of the loop shown under prefers-reduced-motion; null = 7, or 0.7 of a loop that ends before
    alpha: { lo: 0.3, hi: 0.95 }, // field alpha across the ramp
    colors: null, // 1–3 #rrggbb, dim band → bright band, the last one filling the rest; null = [accent]
    gradient: null, // 2–8 #rrggbb stops spread left → right over the width, in place of colors
    bands: null, // alpha bands the ramp folds into: 3 = lo / mid / hi, 2 = lo / hi, 1 = hi; null = the preset's
    // Brightness ramp, dim → bright: space-separated levels whose characters are
    // interchangeable, so bands don't degrade into rings of one character.
    // Level 0 (empty) is implicit. A glyph set's name stands for its ramp; null = the preset's ramp.
    ramp: null,
    gamma: null, // >1 deepens the dark side of the gradient (presets only); null = the preset's, 1.35 unless it sets one
    dither: 0, // 0 = quantise with a little per-cell jitter; 2 / 4 / 8 = Bayer matrix size
    // "ramp" = one ramp glyph per cell; "half" = each cell split into a top and
    // a bottom sample drawn as ▀ ▄ █, each its own pixel: twice the resolution,
    // no ramp. Block rows must overlap by at least 1 px (Firefox snaps each row
    // to whole device pixels and opens hairline gaps otherwise): rowPitch ≤
    // fontSize × font.blockHeight − 1. The bundled font at fontSize 10, rowPitch
    // 12 gives square 6 × 6 px samples.
    // "shape" = the ramp glyph whose ink lies most like what the cell shows, from
    // 2 × 4 samples: edges come out as strokes, not steps. A null ramp is the
    // "shape" set, whose blocks (same rowPitch bound) draw the brightest band.
    // null = as the preset asks, most of them "ramp".
    cells: null,
    // Mirror the field left to right; null = as the text needs it: a preset with
    // one subject (a hole, a solid) is drawn for text on its left, and mirrored
    // when it stands left of the text.
    flip: null,
    preset: "waves", // a field's name, or "none" (NO_FIELD) for taglines only
    // Merged over the preset's defaults. field.waves and field.drive are legacy
    // aliases of the waves options.
    options: {},
    // (x, y, t) => brightness in [0, 1] replacing the preset; x, y = cell centre
    // in px, t = seconds into the loop. Periodic in t over loopSeconds, or the seam jumps.
    sample: null,
  },
  font: {
    file: null, // null = bundled JetBrains Mono subset; or a path to your own .woff2
    advance: 0.6, // glyph advance in em (JetBrains Mono = 0.6); sets the column pitch
    blockHeight: BLOCK_HEIGHT, // full block █ height in em (JetBrains Mono = 1.32); field.cells "half" and "shape" bound rowPitch by it
  },
  budget: {
    // fail the build above this many raw bytes; null = 3 MiB per 240 px of the canvas
    // height, with a warning from 1 MiB on (src/index.mjs TARGET), 0 = no limit
    maxBytes: null,
  },
  // The snapshot of every card that `ascii-banner fetch` takes of GitHub and
  // `build` reads, relative to this config.
  data: "banner.data.json",
  // Info cards inside the banner, each an object of CARD_DEFAULTS keys, laid
  // out after the header in rows (src/blocks.mjs).
  cards: [],
  // Fields, reveals, exits, glyph sets, fonts and palettes of your own or somebody
  // else's, usable by name like the bundled ones: { name, fields, reveals, exits,
  // glyphSets, fonts, palettes }, each kind by name (docs/plugins.md, src/registry.mjs).
  plugins: [],
};

/** One entry of `cards`: a GitHub user (`user`) or repository (`repo`); exactly one of them. */
export const CARD_DEFAULTS = {
  user: null, // GitHub login: mode "person"
  repo: null, // "owner/name": mode "project"
  title: null, // the header's leading name; null = the name on GitHub, else the login / repo
  rows: [], // your own [key, value] rows, shown before GitHub's
  show: null, // GitHub's rows in order, from CARD_ROWS[mode]; null = all of them
  activity: null, // mode "person", the last year: "sparkline" (per week), "calendar" (per day, as on GitHub) or "none"; null = sparkline for a person, none for a project
  layout: "dots", // rows as "key ···· value" (value right-aligned) or "colon": "key: value", neofetch's
  // #rrggbb of the values, the handle and the description: a grey that reads
  // on light and dark pages alike; null = the accent, like the keys
  ink: "#7d8590",
  swatches: false, // a row of colour blocks under the rows, as neofetch ends
  portrait: null, // "avatar", "solid" (a turning torus) or "none"; null = avatar for a person, solid for a project
  avatarColors: "accent", // the avatar in four tones of the accent, "natural" (its own colours, 16) or "gray" (8 greys)
  screen: "#0d1117", // #rrggbb behind the portrait, so its light-as-ink tones read on light pages too; null = none
  textSize: 13, // px
  width: "full", // "full", "half" or px (at least CARD_MIN_WIDTH)
  at: null, // { x, y } px: placed there, out of the flow of rows; null = in the flow
  // Under the card the field is "window" (cleared), "dim" (faint) or "cut"
  // (cleared around the card's glyphs, by tagline.knockout px).
  backdrop: "window",
  // How the card comes in: "wave", "drops" or "crystal" (out of the field, as
  // a whole), or line by line: "type" (at a cursor), "decode" (out of noise), "slide" or "glitch".
  // null = "wave", or "type" when there is no field to come out of.
  reveal: null,
  intro: "once", // "once", "loop" (again every `period` s) or "none" (still, shown from the start)
  period: null, // s, one cycle of intro "loop"; null = field.loopSeconds, or enough of a pattern's short ones to make 20 s
  delay: null, // s, when the intro starts; null = CARD_DELAY + CARD_STAGGER × the card's index
};

/** The GitHub rows each card mode can show, in their default order. */
export const CARD_ROWS = {
  person: ["uptime", "repos", "languages", "contributions"],
  project: ["release", "license", "stats", "commits", "languages"],
};
/** Card reveals that bring the whole card out of the field; they need one. */
export const FIELD_REVEALS = ["wave", "drops", "crystal"];
const LINE_REVEALS = ["type", "decode", "slide", "glitch"];
export const CARD_REVEALS = [...FIELD_REVEALS, ...LINE_REVEALS];
const CARD_PORTRAITS = ["avatar", "solid", "none"];
const CARD_ACTIVITIES = ["sparkline", "calendar", "none"];
const CARD_INTROS = ["once", "loop", "none"];
const CARD_BACKDROPS = ["window", "dim", "cut"];
const CARD_LAYOUTS = ["dots", "colon"];
const CARD_AVATAR_COLORS = ["accent", "natural", "gray"];
/** px, the narrowest card; the renderer shrinks the portrait below 600 px to keep the text column. */
export const CARD_MIN_WIDTH = 360;
// s: the first card's intro starts at CARD_DELAY, each next one CARD_STAGGER later.
const CARD_DELAY = 1.2;
const CARD_STAGGER = 0.8;
// Card delays are rounded to whole ms, so the stagger's float error never reaches the CSS.
const MS_PER_S = 1000;

/** field.gamma for a preset that sets none. */
export const PRESET_GAMMA = 1.35;

// What field.preset "none" validates field.options, ramp and bands against: no
// options, and the default preset's look, so a null reveal.pool keeps its noise.
const NO_FIELD_PRESET = {
  defaults: {},
  ramp: FIELD_PRESETS[DEFAULTS.field.preset].ramp,
  bands: FIELD_PRESETS[DEFAULTS.field.preset].bands,
};

// Keys whose default is null, with the type they may hold instead. `cards[]`
// stands for every card (`cards[0]`, `cards[1]`, ...).
const NULLABLE = {
  "field.sample": "function",
  palette: "string",
  "field.ramp": "string",
  "reveal.pool": "string",
  "field.bands": "number",
  "field.flip": "boolean",
  "field.stillAt": "number",
  "field.cells": "string",
  "field.fontSize": "number",
  "field.rowPitch": "number",
  "field.fps": "number",
  "field.loopSeconds": "number",
  "field.options.x": "number",
  "field.options.y": "number",
  "field.gamma": "number",
  "font.file": "string",
  "budget.maxBytes": "number",
  "cards[].user": "string",
  "cards[].repo": "string",
  "cards[].title": "string",
  "cards[].show": "array",
  "cards[].activity": "string",
  "cards[].ink": "string",
  "cards[].portrait": "string",
  "cards[].screen": "string",
  "cards[].at": "object",
  "cards[].period": "number",
  "cards[].delay": "number",
  "cards[].reveal": "string",
  "tagline.height": "number",
  "tagline.layout": "string",
  "tagline.shadowGlyphs": "string",
  "tagline.shadow": "string",
  "tagline.maxHeight": "number",
  "tagline.rows": "number",
  "tagline.ink": "string",
  "tagline.gradient": "array",
  "tagline.field.colors": "array",
  "tagline.field.gamma": "number",
  "tagline.field.options.x": "number",
  "tagline.field.options.y": "number",
  "tagline.color": "string",
  "tagline.shadowColor": "string",
  "taglines[].font": "string",
  "taglines[].layout": "string",
  "taglines[].shadowGlyphs": "string",
  "taglines[].rows": "number",
  "taglines[].ink": "string",
  "taglines[].shadow": "string",
  "taglines[].color": "string",
  "taglines[].gradient": "array",
  "taglines[].depth": "number",
  "field.colors": "array",
  "field.gradient": "array",
};
// Keys that hold a keyword or a number of px; resolveConfig checks which.
const KEYWORD_OR_PX = new Set(["size.height", "tagline.width", "cards[].width"]);

/** Arrays and plain objects anew, all else as it is. */
function copy(v) {
  if (Array.isArray(v)) return v.map(copy);
  return isObj(v) && [Object.prototype, null].includes(Object.getPrototypeOf(v)) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)])) : v;
}

const OWN_PRESET = "; one of your own takes its plugin in `plugins`";
const STILL_AT = 7; // s, field.stillAt without one of its own

// What people write for a key in short, by its path, and what to write instead; `v` = the value they gave.
const asPreset = (v) => `write { preset: ${v} }`, asText = (v) => `the text goes into taglines: [${v}]`;
const IN_FULL = {
  field: asPreset, reveal: asPreset, "reveal.exit": asPreset, "tagline.field": asPreset, "field.alpha": () => "write { lo: ..., hi: ... }",
  taglines: (v) => `write [${v}]`, tagline: asText, "tagline.text": asText,
};
const MAX_REPEATED = 40; // characters of a string that is said twice in one message
function inFull(path, v) {
  if (!Object.hasOwn(IN_FULL, path)) return "";
  const short = typeof v === "string" && v.trim() !== "" && v.length <= MAX_REPEATED;
  return `; ${IN_FULL[path](short ? describe(v) : isObj(v) ? "{ ... }" : '"..."')}`;
}

/** `user` deep-merged over `def`. Arrays and NULLABLE values replace the default whole. */
function merge(def, user, path) {
  if (user === undefined) return copy(def);
  if (isObj(def)) {
    expectObject(user, path || "config", inFull(path, user));
    for (const key of Object.keys(user)) {
      if (Object.hasOwn(def, key)) continue;
      const at = path ? `${path}.${key}` : key, takes = Object.keys(def);
      throw new ConfigError(`unknown config key "${at}"; ${path || "a config"} takes ${takes.join(", ")}${inFull(at, user[key]) || didYouMean(key, takes)}`);
    }
    const out = {};
    for (const key of Object.keys(def)) out[key] = merge(def[key], user[key], path ? `${path}.${key}` : key);
    return out;
  }
  const key = path.replace(/(\[\d+\])+/g, "[]"); // the NULLABLE / KEYWORD_OR_PX name of a card's or a line's key
  if (def === null) {
    const type = NULLABLE[key]; // none for an option a plugin works out by itself: what else it takes is for its validate() to say
    if (user !== null && type && kind(user) !== type) throw new ConfigError(`${path}: expected ${type} or null, got ${describe(user)}`);
    return finite(user, path);
  }
  if (Array.isArray(def)) {
    if (!Array.isArray(user)) throw new ConfigError(`${path}: expected an array, got ${describe(user)}${inFull(path, user)}`);
    return user;
  }
  if (user === null && NULLABLE[key]) return null; // e.g. cards[].screen: null = none
  if (KEYWORD_OR_PX.has(key)) return finite(user, path);
  if (typeof user !== typeof def) throw new ConfigError(`${path}: expected ${typeof def}, got ${describe(user)}`);
  return finite(user, path);
}

/**
 * The `v` of a preset's validate(o, v): checks of o[key] that throw a
 * ConfigError naming `${path}.${key}`. Field presets also get v.field, the
 * resolved field config.
 */
function optionChecks(o, path, extra) {
  const at = (key) => {
    if (!Object.hasOwn(o, key)) throw new Error(`validate() checks "${key}", which is not in defaults`);
    return `${path}.${key}`;
  };
  return {
    ...extra,
    check: (ok, key, msg) => check(ok, `${path}.${key}`, msg),
    positive: (key) => positive(o[key], at(key)),
    nonNeg: (key) => nonNeg(o[key], at(key)),
    unit: (key) => unit(o[key], at(key)),
    /** x and y of a preset with a place: within the banner, or null for that place. */
    spot: () => ["x", "y"].forEach((key) => o[key] == null || unit(o[key], at(key))),
    fraction: (key) => fraction(o[key], at(key)),
    posInt: (key) => int(o[key], at(key), 1),
    int: (key, min, hint) => int(o[key], at(key), min, hint),
    within: (key, range, hint) => within(o[key], at(key), range, hint),
    oneOf: (key, values) => oneOf(o[key], at(key), values),
  };
}

/** Said of an option the chosen `preset` lacks. If others have it, most likely the preset was changed and its options were not; if none has, it is a slip. */
function stray(presets, key, { defaults }) {
  const owners = Object.keys(presets).filter((name) => Object.hasOwn(presets[name].defaults, key));
  return owners.length ? `; it belongs to ${owners.map((n) => `"${n}"`).join(", ")}: with a new preset, delete the old one's options` : didYouMean(key, Object.keys(defaults));
}

/** A copy of `user` merged over a preset's defaults, then its validate(o, v). `unknown(key, takes)` words a stray key's error. */
function presetOptions({ defaults, validate }, user, path, unknown, extra) {
  if (user !== undefined) expectObject(user, path);
  const takes = Object.keys(defaults).join(", ");
  for (const key of Object.keys(user ?? {})) if (!Object.hasOwn(defaults, key)) throw new ConfigError(unknown(key, takes));
  const o = merge(defaults, copy(user), path);
  validate?.(o, optionChecks(o, path, extra));
  return o;
}

// Preset options leave the user config before the generic merge, along with
// their legacy spellings: field.waves / field.drive (options of preset "waves")
// and a top-level `decode: {...}` (preset "scramble"; its seconds, hold and fps
// belong to reveal).
function splitField(user) {
  if (!isObj(user) || !isObj(user.field)) return { rest: user, aliases: {} };
  const { options, waves, drive, ...field } = user.field;
  return { rest: { ...user, field }, options, aliases: { waves, drive } };
}

function splitInside(user) {
  if (!isObj(user) || !isObj(user.tagline) || !isObj(user.tagline.field)) return { rest: user };
  const { options, ...field } = user.tagline.field;
  return { rest: { ...user, tagline: { ...user.tagline, field } }, options };
}

/** tagline.depth: 3 is short for { size: 3 }. */
const withDepth = (user) => (isObj(user) && isObj(user.tagline) && typeof user.tagline.depth === "number"
  ? { ...user, tagline: { ...user.tagline, depth: { size: user.tagline.depth } } } : user);

function splitReveal(user) {
  if (!isObj(user)) return { rest: user, path: "reveal.options" };
  const { decode, ...rest } = user;
  if (decode !== undefined) {
    if (user.reveal !== undefined) throw new ConfigError('give either "reveal" or the legacy "decode", not both');
    expectObject(decode, "decode");
    const { seconds, hold, fps, ...options } = decode;
    const timing = Object.fromEntries(Object.entries({ seconds, hold, fps }).filter(([, v]) => v !== undefined));
    return { rest: { ...rest, reveal: { preset: "scramble", ...timing } }, options, path: "decode" };
  }
  if (!isObj(user.reveal)) return { rest: user, path: "reveal.options" };
  const { options, ...reveal } = user.reveal;
  if (!isObj(reveal.exit)) return { rest: { ...user, reveal }, options, path: "reveal.options" };
  const { options: exitOptions, ...exit } = reveal.exit;
  return { rest: { ...user, reveal: { ...reveal, exit } }, options, exitOptions, path: "reveal.options" };
}

/** field.options with the legacy aliases folded in; they only apply to preset "waves". */
function withAliases(preset, options, aliases) {
  if (options !== undefined) expectObject(options, "field.options");
  const o = { ...options };
  for (const [key, value] of Object.entries(aliases)) {
    if (value === undefined) continue;
    check(preset === "waves", `field.${key}`,
      `is a legacy alias of the "waves" preset's options; for field.preset "${preset}" use field.options`);
    check(!Object.hasOwn(o, key), `field.${key}`, `given both as field.${key} (legacy) and field.options.${key}; keep one`);
    o[key] = value;
  }
  return o;
}

/** The name of one of the glyph sets `sets` → its ramp string; any other string is returned as given. */
function glyphSet(value, path, sets) {
  const name = value.trim();
  if (!SET_NAME.test(name)) return value;
  check(Object.hasOwn(sets, name), path,
    `unknown glyph set ${JSON.stringify(name)}; use one of ${Object.keys(sets).join(", ")} ` +
    `or a string of your own glyphs (a single lowercase word is read as a set name)${didYouMean(name, Object.keys(sets))}`);
  return sets[name];
}

/** The flipbook rate next to `fps`, no more than twice as fast or slow, at which a loop is whole frames; `fps` itself if there is none. */
function wholeRate(fps, loopSeconds) {
  const rates = [fps, ...Array.from({ length: Math.floor(2 * fps) }, (_, i) => i + 1).filter((n) => 2 * n >= fps).sort((a, b) => Math.abs(a - fps) - Math.abs(b - fps))];
  return rates.find((n) => Number.isInteger(n * loopSeconds)) ?? fps;
}

/**
 * Deep-merge `user` over DEFAULTS and validate. Relative paths (font.file,
 * tagline.font, data, the fonts of plugins) resolve against `baseDir`. Nulls with a default are filled in
 * and paths made absolute in place, so a resolved config resolves to itself.
 * size.height stays AUTO only with cards: their heights decide it (src/blocks.mjs).
 */
export function resolveConfig(user = {}, { baseDir = cwd() } = {}) {
  if (isObj(user) && Object.hasOwn(user, "card"))
    throw new ConfigError('"card" became "cards: [{ ... }]", a list of cards inside the banner: move its keys into an entry ' +
      'of cards (mode follows from user / repo; card.data is the top-level data)');
  const field = splitField(user);
  const inside = splitInside(field.rest);
  const reveal = splitReveal(inside.rest);
  const c = merge(DEFAULTS, withDepth(reveal.rest), "");
  c.plugins = resolvePlugins(c.plugins, baseDir);
  const reg = registryOf(c);

  const s = c.size;
  positive(s.width, "size.width");
  keywordOrPx(s.height, "size.height", [AUTO], (v) => v > 0, "px > 0");
  if (c.palette !== null) applyPalette(c, reg);
  hexColour(c.accent, "accent");
  const t = c.tagline;
  positive(t.fill, "tagline.fill");
  if (t.maxHeight !== null) positive(t.maxHeight, "tagline.maxHeight");
  unit(t.x, "tagline.x");
  unit(t.y, "tagline.y");
  nonNeg(t.margin, "tagline.margin");
  positive(t.lineHeight, "tagline.lineHeight");
  unit(t.shadowAlpha, "tagline.shadowAlpha");
  nonNeg(t.knockout, "tagline.knockout");
  const abs = (p) => (isAbsolute(p) ? p : resolve(baseDir, p));
  letterColours(t, "tagline");
  if (t.shadowColor !== null) hexColour(t.shadowColor, "tagline.shadowColor");
  resolveInside(t, inside.options, c.accent, reg.fields);
  t.color ??= t.gradient?.[0] ?? c.accent;
  if (t.gradient === null && t.field.preset === NO_FIELD) t.shadowColor ??= t.color;
  const auto = t.maxHeight === null, view = t.depth;
  checkDepth(t.depth);
  resolveFont(t, "tagline", abs, t.depth.size > 0, reg.fonts);
  t.maxHeight ??= isOutlineFont(t.font, reg.fonts) ? MAX_HEIGHT.outline : MAX_HEIGHT.figlet;
  c.taglines = c.taglines.map((entry, p) => resolveTagline(entry, `taglines[${p}]`, t, abs, c.accent, reg.fonts));
  check(view.turn || view.tilt || view.perspective || view.sway || !(view.size || c.taglines.some((entry) => linesOf(entry, t).some((l) => l.depth))),
    "tagline.depth", "none of it shows straight from the front; give a turn, a tilt, some perspective or a sway");
  if (auto) {
    const sets = c.taglines.map((entry) => linesOf(entry, t));
    if (sets.flat().some((l) => isOutlineFont(l.font, reg.fonts))) t.maxHeight = MAX_HEIGHT.outline;
    if (sets.some((lines) => new Set(lines.map(shapeKey)).size > 1)) t.maxHeight = MAX_HEIGHT.mixed;
  }
  keywordOrPx(t.width, "tagline.width", BLOCK_WIDTHS, (v) => v > 0 && v <= s.width, `px within (0, size.width = ${s.width}]`);
  // Without cards a px size.height is the pre-cards banner: the header fills it.
  const fixed = typeof s.height === "number";
  // Cards without taglines have no header: they start at the top.
  const headless = c.taglines.length === 0 && c.cards.length > 0;
  t.height ??= headless ? 0 : fixed && c.cards.length === 0 ? s.height : HEADER_HEIGHT;
  (headless ? nonNeg : positive)(t.height, "tagline.height");
  if (fixed) check(t.height <= s.height, "tagline.height", `must fit into size.height (${s.height}), got ${t.height}`);
  // Without cards an auto canvas is the header; with them buildBanner resolves it from their heights.
  if (!fixed && c.cards.length === 0) s.height = t.height;

  const d = c.reveal;
  const at = reveal.path === "decode" ? "decode" : "reveal"; // errors name the key the user wrote
  oneOf(d.preset, "reveal.preset", Object.keys(reg.reveals), OWN_PRESET);
  positive(d.seconds, `${at}.seconds`);
  nonNeg(d.hold, `${at}.hold`);
  positive(d.fps, `${at}.fps`);
  check(Math.round(d.seconds * d.fps) >= 1, `${at}.fps`,
    `seconds × fps must round to at least one reveal tick, got ${d.seconds * d.fps}`);
  d.options = presetOptions(reg.reveals[d.preset], reveal.options, reveal.path, (key, takes) =>
    `unknown option "${reveal.path}.${key}" for reveal preset "${d.preset}" (it takes ${takes || "no options"})${stray(reg.reveals, key, reg.reveals[d.preset])}`);
  const e = d.exit;
  oneOf(e.preset, "reveal.exit.preset", Object.keys(reg.exits), OWN_PRESET);
  nonNeg(e.seconds, "reveal.exit.seconds");
  positive(e.fps, "reveal.exit.fps");
  e.options = presetOptions(reg.exits[e.preset], reveal.exitOptions, "reveal.exit.options", (key, takes) =>
    `unknown option "reveal.exit.options.${key}" for exit preset "${e.preset}" (it takes ${takes || "no options"})${stray(reg.exits, key, reg.exits[e.preset])}`);

  const f = c.field;
  const looked = f.sample === null && Object.hasOwn(reg.fields, f.preset) ? reg.fields[f.preset] : {};
  if (f.fontSize !== null) positive(f.fontSize, "field.fontSize");
  if (looked.look && f.rowPitch === null) positive(c.font.blockHeight, "font.blockHeight");
  const look = lookOf(looked, f, c.font.blockHeight), ownLoop = f.loopSeconds !== null, ownRate = f.fps !== null;
  for (const key of ["cells", "fontSize", "rowPitch", "loopSeconds"]) f[key] ??= look[key];
  f.fps ??= wholeRate(look.fps, f.loopSeconds);
  positive(f.rowPitch, "field.rowPitch");
  // An auto canvas with cards is at least their rows plus the bottom margin tall.
  if (typeof s.height === "number")
    check(f.rowPitch <= s.height, "field.rowPitch",
      `must fit at least one row into ${fixed ? "size.height" : "tagline.height, the banner's height here"} (${s.height})`);
  nonNeg(f.fps, "field.fps");
  positive(f.loopSeconds, "field.loopSeconds");
  // fps 0 bakes one still frame, so there is no frame count to keep whole.
  check(f.fps === 0 || Number.isInteger(f.fps * f.loopSeconds), ownRate ? "field.fps" : "field.loopSeconds",
    `fps × loopSeconds must be a whole frame count, got ${f.fps} × ${f.loopSeconds} = ${f.fps * f.loopSeconds}`);
  f.stillAt ??= f.loopSeconds > STILL_AT ? STILL_AT : 0.7 * f.loopSeconds;
  check(f.stillAt >= 0 && f.stillAt < f.loopSeconds, "field.stillAt",
    `must be within [0, loopSeconds) = [0, ${f.loopSeconds}), got ${f.stillAt}`);
  unit(f.alpha.lo, "field.alpha.lo");
  unit(f.alpha.hi, "field.alpha.hi");
  const fieldNames = [...Object.keys(reg.fields), NO_FIELD];
  check(fieldNames.includes(f.preset), "field.preset", `must be one of ${fieldNames.join(", ")}; got ${describe(f.preset)}${OWN_PRESET}${didYouMean(f.preset, fieldNames)}`);
  check(f.preset !== NO_FIELD || c.taglines.length > 0 || c.cards.length > 0, "field.preset",
    `"${NO_FIELD}" with taglines: [] and no cards leaves nothing to draw; give a tagline, a card or a field preset`);
  const preset = f.preset === NO_FIELD ? NO_FIELD_PRESET : reg.fields[f.preset];
  f.options = presetOptions(preset, withAliases(f.preset, field.options, field.aliases), "field.options",
    (key, takes) => `field.options.${key}: unknown option for preset "${f.preset}" (it takes ${takes || "no options"})${stray(reg.fields, key, preset)}`, { field: f });
  oneOf(f.cells, "field.cells", CELLS);
  check(f.cells !== "half" || f.ramp === null || f.ramp === preset.ramp, "field.ramp",
    `has no effect with field.cells "${f.cells}", which draws block glyphs; remove it or set cells: "ramp"`);
  check(f.cells !== "shape" || f.dither === 0, "field.dither", `has no effect with field.cells "shape"; remove it or set cells: "ramp" or "half"`);
  f.ramp = glyphSet(f.ramp ?? (f.cells === "shape" ? SHAPE_SET : preset.ramp), "field.ramp", reg.glyphSets);
  if (f.cells === "shape") {
    const unknown = parseRamp(f.ramp).flat().filter((ch) => !hasShape(ch));
    check(!unknown.length, "field.ramp", `field.cells "shape" knows the shapes of the bundled font's glyphs only, not ${unknown.join(" ")}`);
  }
  if (f.cells === "half" || (f.cells === "shape" && parseRamp(f.ramp).flat().some(isBlock))) {
    // Blocks span the font's full ascent + descent. Rows a block apart still
    // gap in Firefox, which snaps each row to whole device pixels, so they
    // overlap by 1 px or more; past a quarter block the samples drift off their cells.
    positive(c.font.blockHeight, "font.blockHeight");
    const block = f.fontSize * c.font.blockHeight;
    const lo = block * (1 - BLOCK_OVERLAP_MAX), hi = block - BLOCK_OVERLAP_MIN;
    check(hi >= lo - 1e-9, "field.fontSize", `must be at least ${Math.ceil((100 * BLOCK_OVERLAP_MIN) / BLOCK_OVERLAP_MAX / c.font.blockHeight) / 100} with field.cells "${f.cells}", whose rows of blocks overlap by a px or more; got ${f.fontSize}`);
    check(f.rowPitch >= lo - 1e-9 && f.rowPitch <= hi + 1e-9, "field.rowPitch",
      `must be within [${+lo.toFixed(2)}, ${+hi.toFixed(2)}] with field.cells "${f.cells}" (blocks are ` +
      `fontSize × font.blockHeight = ${+block.toFixed(2)} px tall, and rows overlap by 1 px to a quarter of that); got ${f.rowPitch}`);
  }
  f.bands ??= preset.bands;
  f.gamma ??= preset.gamma ?? PRESET_GAMMA;
  plainText(f.ramp, "field.ramp");
  check(parseRamp(f.ramp).length >= 2, "field.ramp", "needs at least one level of glyphs");
  d.pool = d.pool === null ? f.ramp : glyphSet(d.pool, "reveal.pool", reg.glyphSets);
  plainText(d.pool, "reveal.pool");
  check(parseRamp(d.pool).length >= 2, "reveal.pool", "needs at least one glyph");
  check([1, 2, 3].includes(f.bands), "field.bands", `must be one of 1, 2, 3 (or null), got ${f.bands}`);
  // Bands split the ramp's levels; past one band per level some would hold no
  // level, and the colours handed to them would never draw. Shape cells band by
  // brightness instead, whatever the levels.
  const levels = parseRamp(f.ramp).length - 1;
  const capped = f.cells !== "shape" && f.bands > levels;
  if (capped) f.bands = levels;
  oneOf(f.dither, "field.dither", [0, 2, 4, 8]);
  positive(f.gamma, "field.gamma");
  if (f.colors !== null && f.gradient !== null) throw new ConfigError("give either field.colors or field.gradient, not both");
  if (f.colors !== null) {
    colourList(f.colors, "field.colors", 1, 3);
    check(f.colors.length <= f.bands, "field.colors",
      `${f.colors.length} colours for ${f.bands} band${f.bands > 1 ? "s" : ""} ` +
      `(field.bands${capped ? `, capped at the ramp's ${levels} level${levels > 1 ? "s" : ""}` : ""}); give at most one per band`);
  }
  if (f.gradient !== null) colourList(f.gradient, "field.gradient", 2, 8);
  else f.colors ??= [c.accent];

  positive(c.font.advance, "font.advance");
  if (c.budget.maxBytes !== null) int(c.budget.maxBytes, "budget.maxBytes", 0);

  if (c.font.file !== null) c.font.file = abs(c.font.file);
  check(c.data.trim() !== "", "data", "must be a path to the cards' snapshot, relative to the config");
  c.data = abs(c.data);
  // A card that comes and goes takes the field's loop, but not the short one of a preset's look: that would leave no time to read it.
  const cycle = ownLoop ? f.loopSeconds : +(Math.ceil(SHADES.loopSeconds / f.loopSeconds - 1e-9) * f.loopSeconds).toFixed(3);
  c.cards = c.cards.map((card, i) => resolveCard(card, i, f, cycle));
  return c;
}

/**
 * cards[i] merged over CARD_DEFAULTS and checked; adds mode and fills show,
 * activity, portrait, period and delay. Which login or repo fetch needs is
 * checked there; whether the width fits the canvas, by layoutBlocks.
 */
function resolveCard(user, i, field, cycle) {
  const path = `cards[${i}]`;
  const at = (key) => `${path}.${key}`;
  // A resolved card carries its mode: let it through when it still matches,
  // so a resolved config resolves to itself.
  const { mode, ...rest } = isObj(user) ? user : {};
  const k = merge(CARD_DEFAULTS, isObj(user) ? rest : user, path);
  check((k.user === null) !== (k.repo === null), path,
    k.user === null ? 'needs "user" (a GitHub login) or "repo" ("owner/name")' : 'give either "user" or "repo", not both');
  k.mode = k.user !== null ? "person" : "project";
  check(mode === undefined || mode === k.mode, at("mode"), `follows from user / repo ("${k.mode}" here); remove it, got ${describe(mode)}`);
  if (k.user !== null) check(/^[A-Za-z0-9-]{1,39}$/.test(k.user), at("user"), `must be a GitHub login, got ${describe(k.user)}`);
  if (k.repo !== null) check(/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(k.repo), at("repo"), `must be "owner/name", got ${describe(k.repo)}`);
  k.rows.forEach((r, j) => {
    const p = at(`rows[${j}]`);
    check(Array.isArray(r) && r.length === 2 && r.every((s) => typeof s === "string" && s.trim()), p,
      `must be a [key, value] pair of non-empty strings, got ${JSON.stringify(r)}`);
    r.forEach((s) => plainText(s, p));
  });
  if (k.title !== null) plainText(k.title, at("title"));
  const rows = CARD_ROWS[k.mode];
  if (k.show === null) k.show = [...rows];
  k.show.forEach((s, j) => oneOf(s, at(`show[${j}]`), rows));
  check(new Set(k.show).size === k.show.length, at("show"), `names a row twice: ${JSON.stringify(k.show)}`);
  k.activity ??= k.mode === "person" ? "sparkline" : "none";
  oneOf(k.activity, at("activity"), CARD_ACTIVITIES);
  check(k.mode === "person" || k.activity === "none", at("activity"), `mode "project" has no contribution activity; use "none", got ${JSON.stringify(k.activity)}`);
  oneOf(k.layout, at("layout"), CARD_LAYOUTS);
  if (k.ink !== null) hexColour(k.ink, at("ink"));
  k.portrait ??= k.mode === "person" ? "avatar" : "solid";
  oneOf(k.portrait, at("portrait"), CARD_PORTRAITS);
  oneOf(k.avatarColors, at("avatarColors"), CARD_AVATAR_COLORS);
  check(k.avatarColors === "accent" || k.portrait === "avatar", at("avatarColors"),
    `colours an avatar, but ${at("portrait")} is "${k.portrait}"`);
  if (k.screen !== null) hexColour(k.screen, at("screen"));
  positive(k.textSize, at("textSize"));
  keywordOrPx(k.width, at("width"), BLOCK_WIDTHS, (v) => v >= CARD_MIN_WIDTH, `px >= ${CARD_MIN_WIDTH}`);
  if (k.at !== null) {
    const keys = Object.keys(k.at);
    check(keys.length === 2 && keys.includes("x") && keys.includes("y"), at("at"), `must be { x, y } in px, got ${JSON.stringify(k.at)}`);
    for (const [key, v] of Object.entries(k.at))
      check(Number.isFinite(v) && v >= 0, at(`at.${key}`), `must be a number of px >= 0, got ${typeof v === "number" ? v : describe(v)}`);
    k.at = { x: k.at.x, y: k.at.y };
  }
  oneOf(k.backdrop, at("backdrop"), CARD_BACKDROPS);
  k.reveal ??= field.preset === NO_FIELD ? "type" : "wave";
  oneOf(k.reveal, at("reveal"), CARD_REVEALS);
  check(field.preset !== NO_FIELD || !FIELD_REVEALS.includes(k.reveal), at("reveal"),
    `"${k.reveal}" brings the card out of the field, but field.preset is "${NO_FIELD}"; ` +
    `use a line reveal: ${LINE_REVEALS.map((r) => JSON.stringify(r)).join(", ")}`);
  oneOf(k.intro, at("intro"), CARD_INTROS);
  k.period ??= cycle;
  positive(k.period, at("period"));
  k.delay ??= Math.round((CARD_DELAY + i * CARD_STAGGER) * MS_PER_S) / MS_PER_S;
  nonNeg(k.delay, at("delay"));
  return k;
}

/** tagline.field and the keys that say the same as it: checked, its options merged over the preset's as they are inside letters. */
function resolveInside(t, options, accent, fields) {
  const f = t.field, at = (key) => `tagline.field.${key}`;
  const names = [...Object.keys(fields), NO_FIELD];
  check(names.includes(f.preset), at("preset"), `must be one of ${names.join(", ")}; got ${describe(f.preset)}${didYouMean(f.preset, names)}`);
  const preset = f.preset === NO_FIELD ? NO_FIELD_PRESET : fields[f.preset];
  f.options = presetOptions({ ...preset, defaults: { ...preset.defaults, ...preset.inside } }, options, at("options"),
    (key, takes) => `${at("options")}.${key}: unknown option for preset "${f.preset}" (it takes ${takes || "no options"})${stray(fields, key, preset)}`, { field: f });
  if (f.colors !== null) colourList(f.colors, at("colors"), 2, 8);
  nonNeg(f.fps, at("fps"));
  positive(f.loopSeconds, at("loopSeconds"));
  check(f.fps === 0 || Number.isInteger(f.fps * f.loopSeconds), at("fps"),
    `fps × loopSeconds must be a whole frame count, got ${f.fps * f.loopSeconds}`);
  f.gamma ??= preset.gamma ?? PRESET_GAMMA;
  positive(f.gamma, at("gamma"));
  positive(f.dot, at("dot"));
  oneOf(f.dither, at("dither"), [0, 2, 4, 8]);
  if (f.preset === NO_FIELD) return check(f.colors === null, at("colors"), `needs ${at("preset")}, the field to draw with them`);
  for (const key of ["gradient", "shadowColor"])
    check(t[key] === null, `tagline.${key}`, "has no effect with tagline.field, which paints the letters and their shadow; remove one of them");
  check(f.colors === null || t.color === null || t.color === accent, "tagline.color", "has no effect with tagline.field.colors; remove one of them");
}

// tagline.maxHeight: outline fonts have lowercase, tails and drips to fit as well;
// a small line under a big one is on the same grid, so both have to be big for it to be read.
const MAX_HEIGHT = { figlet: 0.34, outline: 0.55, mixed: 0.75 };
// tagline.depth.size, columns: beyond, the sides hide the letters next to them.
const MAX_DEPTH = 8;
// field.colors a palette gives to a scene: from its second darkest on, one per band.
const SCENE_COLOURS = 3;

/**
 * Fills the colours the config leaves open with those of its palette. The accent the
 * template comes with counts as left open. A scene stands to one side, where a gradient
 * across the banner is down to one hue: it gets its colours by brightness.
 */
function applyPalette(c, { palettes, fields }) {
  oneOf(c.palette, "palette", Object.keys(palettes));
  const { accent, letters, field, inside } = palettes[c.palette], t = c.tagline, f = c.field;
  if (c.accent === DEFAULTS.accent) c.accent = accent;
  if (f.colors === null && f.gradient === null) {
    const bands = f.bands ?? fields[f.preset]?.bands;
    if (fields[f.preset]?.scene && f.sample === null) f.colors = inside.slice(1, 1 + Math.min(bands, SCENE_COLOURS));
    else f.gradient = [...field];
  }
  if (t.color !== null || t.gradient !== null) return;
  if (t.field.preset === NO_FIELD) t.gradient = [...letters];
  else t.field.colors ??= [...inside];
}

const depthSize = (v, path) => check(v === 0 || (v >= 1 && v <= MAX_DEPTH), path, `must be 0 (flat) or from 1 to ${MAX_DEPTH} columns, got ${typeof v === "number" ? v : describe(v)}`);

/** tagline.depth, checked. */
function checkDepth(d) {
  const at = (key) => `tagline.depth.${key}`;
  depthSize(d.size, at("size"));
  for (const key of ["turn", "tilt"]) check(Math.abs(d[key]) <= 1, at(key), `must be within [-1, 1], got ${d[key]}`);
  unit(d.perspective, at("perspective"));
  unit(d.sway, at("sway"));
  positive(d.seconds, at("seconds"));
}

/** color and gradient of the tagline block or of a line, at `path`: well formed, and not both. */
function letterColours({ color, gradient }, path) {
  if (color !== null) hexColour(color, `${path}.color`);
  if (gradient === null) return;
  if (color !== null && color !== gradient[0]) throw new ConfigError(`give either ${path}.color or ${path}.gradient, not both`);
  colourList(gradient, `${path}.gradient`, 2, 8);
}

/**
 * The keys that hang on a font, of the tagline block or of a line at `path`: the font
 * found, the keys checked for the kind of font it is, their nulls filled in; `deep` = the letters have
 * depth, which takes the place of a shadow, the one drawn into the font included; `fonts` = those that have a name.
 */
function resolveFont(t, path, abs, deep, fonts) {
  const at = (key) => `${path}.${key}`;
  check(t.font !== "", at("font"), "must name a font or a .flf or .ttf path");
  // A bare word can only be meant as a name: a path has a slash or a dot.
  const named = Object.hasOwn(fonts, t.font);
  check(named || /[/\\.]/.test(t.font), at("font"),
    `must be one of ${Object.keys(fonts).join(", ")}, or a path to a .flf or .ttf; got ${describe(t.font)}${didYouMean(t.font, Object.keys(fonts))}`);
  check(t.layout === null || LAYOUTS.includes(t.layout), at("layout"),
    `must be one of ${LAYOUTS.map((l) => JSON.stringify(l)).join(", ")} or null, got ${describe(t.layout)}${didYouMean(t.layout, LAYOUTS)}`);
  const own = named ? fonts[t.font] : {};
  const only = (kind, keys) => keys.forEach((k) => check(t[k] === null || t[k] === "", at(k),
    `is for ${kind} fonts, and ${JSON.stringify(t.font)} is not one; delete it`));
  const plain = t.font === PLAIN, outline = isOutlineFont(t.font, fonts);
  if (plain || outline) {
    only("figlet (.flf)", ["layout", "shadowGlyphs"]);
    t.shadowGlyphs = "";
  }
  if (!outline) only("outline (.ttf)", ["rows", "ink"]);
  if (outline) {
    t.rows ??= own.rows ?? OUTLINE_DEFAULTS.rows;
    check(Number.isInteger(t.rows) && t.rows >= ROWS.min && t.rows <= ROWS.max, at("rows"),
      `must be an integer from ${ROWS.min} to ${ROWS.max}, got ${t.rows}`);
    t.ink ??= own.ink ?? OUTLINE_DEFAULTS.ink;
    oneOf(t.ink, at("ink"), Object.keys(INKS));
  } else if (!plain) {
    t.layout ??= own.layout ?? PATH_FONT_DEFAULTS.layout;
    t.shadowGlyphs ??= own.shadowGlyphs ?? PATH_FONT_DEFAULTS.shadowGlyphs;
  }
  if (plain) {
    check(t.shadow === null, at("shadow"), `has no effect on ${JSON.stringify(PLAIN)} text; delete it`);
    check(typeof t.depth !== "number" || t.depth === 0, at("depth"), `has no effect on ${JSON.stringify(PLAIN)} text; delete it`);
  }
  if (deep) check(t.shadow === null || t.shadow === NO_SHADOW, at("shadow"), `give either ${at("shadow")} or ${typeof t.depth === "number" ? at("depth") : "tagline.depth"}, not both; they are two ways to the same end`);
  t.shadow ??= (deep && !plain ? NO_SHADOW : own.shadow) ?? null;
  if (t.shadow !== null) oneOf(t.shadow, at("shadow"), [NO_SHADOW, ...Object.keys(SHADOWS)]);
  // A name wins over a file called the same.
  if (!named) t.font = abs(t.font);
}

/** `text`, checked to take a column a character where it is drawn as it is: emoji and the like take two. */
const cells = (text, path, font) => {
  const wide = font === PLAIN && [...new Set(text)].filter((c) => c.length > 1);
  check(!wide.length, path, `text in ${JSON.stringify(PLAIN)} cannot hold ${wide && wide.join(" ")}; remove ${wide.length > 1 ? "them" : "it"}`);
  return text;
};

/** taglines[p]: a string as it is, anything else as a list of lines (lines.mjs) with their looks filled in from the tagline block `t`. */
function resolveTagline(entry, path, t, abs, accent, fonts) {
  const text = (v, at) => {
    const lines = typeof v === "string" ? v.replace(/\r\n?/g, "\n") : "";
    check(lines.split("\n").every((l) => l.trim() !== ""), at, `must be a non-empty string, with no blank line in it, got ${describe(v)}`);
    plainText(lines, at);
    return lines.normalize("NFC"); // a letter and its accent as the one character fonts have
  };
  if (typeof entry === "string") return cells(text(entry, path), path, t.font);
  check(isObj(entry) || (Array.isArray(entry) && entry.length > 0), path,
    `must be a string, a line { text, font, color, ... } or a list of lines, got ${Array.isArray(entry) ? "an empty list" : describe(entry)}`);
  const lines = [entry].flat().flatMap((v, i) => {
    const at = Array.isArray(entry) ? `${path}[${i}]` : path;
    check(typeof v === "string" || isObj(v), at, `must be a string or a line { text, font, color, ... }, got ${describe(v)}`);
    const line = merge(LINE_DEFAULTS, typeof v === "string" ? { text: v } : v, at);
    line.text = text(line.text, isObj(v) ? `${at}.text` : at);
    letterColours(line, at);
    // A line in the block's font looks like the block, but for what it says itself; one in another font starts from that font's defaults.
    line.font ??= t.font;
    if (line.depth !== null) depthSize(line.depth, `${at}.depth`);
    const deep = (line.depth ?? t.depth.size) > 0;
    if ((Object.hasOwn(fonts, line.font) ? line.font : abs(line.font)) === t.font)
      for (const key of ["layout", "shadowGlyphs", "rows", "ink", ...(deep ? [] : ["shadow"])]) line[key] ??= t[key];
    resolveFont(line, at, abs, deep, fonts);
    cells(line.text, isObj(v) ? `${at}.text` : at, line.font);
    return line.text.split("\n").map((one) => ({ ...line, text: one }));
  });
  // The strokes of plain text show no field, only stray dots of it: beside letters that do, it is in the accent.
  if (t.field.preset !== NO_FIELD && lines.some((l) => l.font !== PLAIN))
    for (const l of lines) if (l.font === PLAIN && l.gradient === null) l.color ??= accent;
  return lines;
}

/** Absolute paths of the font files a resolved config draws with; faces = those of the taglines, by tagline.font or a line's. */
export const assetPaths = (c) => {
  const { fonts } = registryOf(c), path = (font) => (Object.hasOwn(fonts, font) ? fontFile(fonts[font]) : font);
  const used = [c.tagline, ...c.taglines.flatMap((entry) => linesOf(entry, c.tagline))].map((l) => l.font);
  return {
    font: c.font.file ?? BUNDLED_FONT,
    fontBundled: c.font.file === null,
    tagline: path(c.tagline.font),
    faces: Object.fromEntries(used.map((f) => [f, path(f)])),
  };
};
