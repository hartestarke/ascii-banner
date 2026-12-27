#!/usr/bin/env node
// Gallery: one small SVG per field preset, reveal, exit, bundled tagline font,
// glyph set and palette, samples of letters and colours, and an index page listing them with
// their sizes. Output depends only on the registries and the configs below
// (buildBanner is deterministic), so a rerun leaves git status clean.
import { existsSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { buildBanner, ConfigError } from "../src/index.mjs";
import { FIELD_PRESETS } from "../src/fields/index.mjs";
import { EXIT_PRESETS, NO_EXIT } from "../src/exits/index.mjs";
import { REVEAL_PRESETS } from "../src/reveals/index.mjs";
import { BUNDLED_FONTS, isOutlineFont } from "../src/fonts.mjs";
import { GLYPH_SETS, SHAPE_SET } from "../src/glyphsets.mjs";
import { PALETTES } from "../src/palettes.mjs";
import { output } from "./output.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DEFAULT_OUT = join(ROOT, "docs", "gallery");
const INDEX_NAME = "README.md";

// Each gallery SVG is built with this budget, so an entry that outgrows it
// fails the run instead of quietly bloating the README.
const MAX_BYTES = 200 * 1024;

// A quarter of the template's area and a short, slow field loop (36 frames), so
// a page of these stays light on bytes and CPU. stillAt must lie inside the
// loop; the default, 7 s, does not.
const SIZE = { width: 440, height: 120 };
const FIELD = { fps: 6, loopSeconds: 6, stillAt: 3 };
// Shape cells, at a size and pitch their blocks tile at.
const SHAPE = { cells: "shape", fontSize: 8, rowPitch: 9.5 };
// One hue after another for the entries that differ in something else than
// colour: neighbours in a table lie far apart on the wheel, and every hue
// reads on white and on GitHub dark (#0d1117).
const HUES = ["#E62D42", "#14A38B", "#8A5CF6", "#D97706", "#2D8CE6", "#DB2777", "#16A34A", "#0891B2", "#EA580C", "#6366F1"];
const hue = (names, name) => HUES[names.indexOf(name) % HUES.length];
// Each field in colours of its own: an accent, which the tagline takes, and
// optionally hues for the bands.
const FIELD_LOOKS = {
  waves: { accent: "#E62D42" },
  stars: { accent: "#6366F1" },
  rain: { accent: "#16A34A" },
  caustics: { accent: "#0891B2" },
  ripples: { accent: "#2D8CE6" },
  interference: { accent: "#DB2777" },
  halo: { accent: "#D97706" },
  mesh: { accent: "#8A5CF6", gradient: ["#14A38B", "#2D8CE6", "#8A5CF6", "#DB2777"] },
  contour: { accent: "#B45309" },
  vortex: { accent: "#A855F7" },
  sharks: { accent: "#2D8CE6", colors: ["#0E7490", "#0891B2", "#2D8CE6"] },
  solid: { accent: "#64748B" },
  blackhole: { accent: "#D97706", colors: ["#9A3412", "#C2570C", "#E08A00"] },
  eye: { accent: "#65A30D", colors: ["#3F6212", "#65A30D", "#A3A30D"] },
  tornado: { accent: "#5B8DB8", colors: ["#64748B", "#5B7FA6", "#5B8DB8"] },
  jellyfish: { accent: "#8A5CF6", gradient: ["#2D8CE6", "#8A5CF6", "#DB2777"] },
  fire: { accent: "#E62D42", colors: ["#B91C1C", "#E62D42", "#F97316"] },
  aurora: { accent: "#14A38B", gradient: ["#14A38B", "#2D8CE6", "#8A5CF6"] },
  ridges: { accent: "#0284C7" },
  currents: { accent: "#0D9488" },
  labyrinth: { accent: "#16A34A" },
  honeycomb: { accent: "#D97706" },
  scales: { accent: "#3B6FE0" },
  mosaic: { accent: "#0891B2" },
  braid: { accent: "#A16207" },
  strings: { accent: "#8A5CF6" },
  helix: { accent: "#DC2626" },
};
// Field settings a preset is shown with. Sharks turn round between crossings,
// and two in 6 s would race, so the sample shows one crossing; a solid is a
// dozen ramp glyphs tall, so it shows in half-block cells, as it is meant to.
const FIELD_SETTINGS = {
  sharks: { options: { speed: 1 } },
  solid: { cells: "half", fontSize: 10, rowPitch: 12, dither: 4 },
  blackhole: SHAPE,
  eye: SHAPE,
  tornado: SHAPE,
  jellyfish: SHAPE,
  fire: SHAPE,
};
// Patterns over the whole banner: without text, which would hide them, and on a canvas that
// holds enough of them to see one, shown smaller. Their size goes by the width, so there is more of it here.
const PATTERN_SIZE = { width: 660, height: 180 };
const PATTERN_BYTES = 256 * 1024;
const PATTERN_FIELD = { fps: 5, loopSeconds: 6, stillAt: 3 };
const PATTERNS = {
  aurora: {},
  ridges: {},
  currents: {},
  labyrinth: { walls: 26 },
  honeycomb: { size: 0.045 },
  scales: { size: 0.14 },
  mosaic: { size: 0.2 },
  braid: { swings: 1.25 },
  strings: { spans: 3 },
  helix: { turns: 1.75 },
};
const pattern = (name) => ({
  size: PATTERN_SIZE, taglines: [], accent: FIELD_LOOKS[name].accent, budget: { maxBytes: PATTERN_BYTES },
  field: { ...PATTERN_FIELD, preset: name, options: PATTERNS[name], ...(FIELD_LOOKS[name].gradient && { gradient: FIELD_LOOKS[name].gradient }) },
});
// The presets shape cells are shown on besides blackhole.
const SHAPE_FIELDS = { contour: {}, caustics: {}, vortex: {}, sharks: { options: { speed: 1 } } };
// Each reveal over a field of its own, quiet enough to watch the text.
const REVEAL_FIELDS = {
  scramble: "waves",
  decrypt: "vortex",
  typewriter: "stars",
  wipe: "caustics",
  dissolve: "halo",
  fall: "rain",
  glitch: "interference",
  infall: "blackhole",
  none: "ripples",
};
// At 120 px the letter height, not the width, bounds the tagline: the default
// maxHeight (0.34) sets 6- to 8-row fonts at 4.3-5.7 px, under the build's 6 px
// legibility warning. 0.5 keeps them at 6 px or more.
const TAGLINE = { font: "ansi-shadow", maxHeight: 0.5 };
// Letters are looked at over a field that leaves them alone.
const FONT_FIELD = { ...FIELD, preset: "stars" };
// Outline fonts have up to a dozen rows and lowercase to show.
const OUTLINE_HEIGHT = 0.8;
const REVEAL_TIMING = { seconds: 1.6, hold: 2.4 };
// Reveal settings a preset is shown with: infall stores a frame per tick.
const REVEAL_SETTINGS = { infall: { fps: 9, exit: { preset: "infall" } } };
// Exits take big plain letters, with enough of them to come apart, and start as soon as the line has been read.
const EXITS = Object.keys(EXIT_PRESETS).filter((name) => name !== NO_EXIT);
const EXIT_TAGLINE = { font: "sans", maxHeight: 0.6 };
const EXIT_TIMING = { seconds: 0.4, hold: 2.8 };
const EXIT_SECONDS = 1.8;
const BASE = {
  size: SIZE,
  tagline: TAGLINE,
  field: FIELD,
  reveal: { preset: "scramble", seconds: 1.2, hold: 2.8 },
  budget: { maxBytes: MAX_BYTES },
};

const FIELD_TAGLINES = ["ascii"];
const REVEAL_TAGLINES = ["hello", "world"];
const FONT_TAGLINES = ["Hello"];
const SET_TAGLINES = ["ascii banner"];
const COLOR_TAGLINES = ["ascii banner"];

// A non-ASCII glyph costs 3 bytes per cell, so those sets fold into one band.
const isAscii = (s) => /^[\x20-\x7e]*$/.test(s);
const setField = (name) => ({ ...FIELD, ramp: name, ...(name === SHAPE_SET ? SHAPE : isAscii(GLYPH_SETS[name]) ? {} : { bands: 1 }) });

// Hues picked to read on white and on GitHub dark (#0d1117) next to the
// default accent, #E62D42. `setting` is the index's first column.
const hexList = (a) => `[${a.map((c) => `"${c}"`).join(", ")}]`;
const BAND_COLORS = ["#2D8CE6", "#8A5CF6", "#E62D42"]; // dim band cool, crests warm
const GRADIENT = ["#14A38B", "#2D8CE6", "#8A5CF6", "#E62D42"];
// The shadow keeps clear of the accent, or it merges with the field around it.
const TWO_TONE = { color: "#2D8CE6", shadowColor: "#8A5CF6" };
const COLOR_SAMPLES = {
  bands: {
    setting: `field.colors: ${hexList(BAND_COLORS)}`,
    config: { field: { ...FIELD, colors: BAND_COLORS } },
  },
  gradient: {
    setting: `field.gradient: ${hexList(GRADIENT)}`,
    config: { field: { ...FIELD, gradient: GRADIENT } },
  },
  "two-tone": {
    setting: `tagline.color: "${TWO_TONE.color}", tagline.shadowColor: "${TWO_TONE.shadowColor}"`,
    config: { tagline: { ...TAGLINE, ...TWO_TONE } },
  },
};

const PALETTE_FIELD = { ...FIELD, fps: 5 };
const PALETTE_TAGLINE = { font: "poster", maxHeight: OUTLINE_HEIGHT, knockout: 5 };

function fieldLook(name) {
  const { accent, ...hues } = FIELD_LOOKS[name];
  // A scene stands beside the text, not behind it.
  const tagline = FIELD_PRESETS[name].scene ? { ...TAGLINE, x: 0 } : TAGLINE;
  return { accent, tagline, field: { ...FIELD, preset: name, ...FIELD_SETTINGS[name], ...hues } };
}

// Fields inside the letters, dark to bright, in dots as fine beside these small letters as the default is beside big ones.
const INSIDE = { dot: 3, fps: 8, loopSeconds: 3 };
const FIRE = ["#7F1D1D", "#B91C1C", "#EA580C", "#F59E0B", "#FCD34D"];
const AURORA = ["#0F766E", "#14A38B", "#2D8CE6", "#8A5CF6", "#DB2777"];
const MATRIX = ["#14532D", "#15803D", "#22C55E", "#BBF7D0"];
const POOL = ["#0E7490", "#0891B2", "#22D3EE", "#A5F3FC"];
const LETTER_SAMPLES = {
  gradient: { accent: "#8A5CF6", setting: `tagline.gradient: ${hexList(["#F59E0B", "#E62D42"])}`, tagline: { font: "poster", gradient: ["#F59E0B", "#E62D42"] } },
  "shadow-line": { accent: "#14A38B", setting: 'tagline.shadow: "line"', tagline: { font: "slab", shadow: "line" } },
  "shadow-shade": { accent: "#DB2777", setting: 'tagline.shadow: "shade"', tagline: { font: "swash", shadow: "shade" } },
  "field-fire": { accent: "#EA580C", setting: `tagline.field: { preset: "fire", colors: ${hexList(FIRE)} }`, tagline: { font: "poster", field: { ...INSIDE, preset: "fire", colors: FIRE } } },
  "field-mesh": { accent: "#14A38B", setting: `tagline.field: { preset: "mesh", colors: ${hexList(AURORA)} }`, tagline: { font: "slab", field: { ...INSIDE, preset: "mesh", colors: AURORA } } },
  "field-rain": { accent: "#16A34A", setting: `tagline.field: { preset: "rain", colors: ${hexList(MATRIX)} }`, tagline: { font: "sans", field: { ...INSIDE, preset: "rain", colors: MATRIX } } },
  "field-caustics": { accent: "#0891B2", setting: `tagline.field: { preset: "caustics", colors: ${hexList(POOL)} }`, tagline: { font: "brush", field: { ...INSIDE, preset: "caustics", colors: POOL } } },
  depth: { accent: "#D97706", setting: "tagline.depth: { size: 3 }", tagline: { font: "sans", depth: { size: 3 } } },
  "depth-turned": { accent: "#E62D42", setting: "tagline.depth: { size: 4, turn: 1, perspective: 0, sway: 0 }", tagline: { font: "slab", depth: { size: 4, turn: 1, perspective: 0, sway: 0 } } },
  lines: {
    accent: "#6366F1", setting: '[{ text: "Hello", font: "swash", rows: 5 }, { text: "...", font: "plain", color: "#7D8590" }]', tagline: {},
    taglines: [[{ text: "Hello", font: "swash", rows: 5 }, { text: "a line in a font of its own", font: "plain", color: "#7D8590" }]],
  },
  "ink-ascii": { accent: "#2D8CE6", setting: 'tagline.ink: "ascii"', tagline: { font: "sans", ink: "ascii", rows: 9 } },
};

const looks = `${SIZE.width} × ${SIZE.height}, field loop ${FIELD.loopSeconds} s at ${FIELD.fps} fps`;
const quoted = (lines) => lines.map((t) => `"${t}"`).join(", ");

const FAMILIES = [
  {
    key: "fields",
    prefix: "field",
    title: "Fields",
    setting: "field.preset",
    names: Object.keys(FIELD_PRESETS),
    config: (name) => (PATTERNS[name] ? pattern(name) : { ...BASE, taglines: FIELD_TAGLINES, ...fieldLook(name) }),
    intro:
      `\`field.preset\` with its default options, each in colours of its own (see [fields.md](../fields.md); \`sharks\` at ` +
      `\`speed: 1\`, one crossing in this short loop; \`solid\` in \`cells: "half"\` at fontSize 10, ` +
      `rowPitch 12, \`dither: 4\`; \`blackhole\`, \`eye\`, \`tornado\`, \`jellyfish\` and \`fire\` in \`cells: "shape"\` at fontSize 8, rowPitch 9.5). ${looks}; ` +
      `tagline ${quoted(FIELD_TAGLINES)} in \`${TAGLINE.font}\`, at \`x: 0\` beside a scene, scramble reveal. The patterns, \`${Object.keys(PATTERNS)[0]}\` to \`${Object.keys(PATTERNS).at(-1)}\`, are ` +
      `${PATTERN_SIZE.width} × ${PATTERN_SIZE.height} at ${PATTERN_FIELD.fps} fps without a tagline, most of them drawn a little larger than by default: ${Object.entries(PATTERNS).filter(([, o]) => Object.keys(o).length).map(([name, o]) => `\`${name}\` with ${Object.entries(o).map(([k, v]) => `\`${k}: ${v}\``).join(", ")}`).join("; ")}.`,
  },
  {
    key: "shapes",
    prefix: "shape",
    title: "Shape cells",
    setting: "field.preset",
    names: Object.keys(SHAPE_FIELDS),
    config: (name) => ({
      ...BASE,
      accent: FIELD_LOOKS[name].accent,
      taglines: [],
      field: { ...FIELD, preset: name, ...SHAPE, ...SHAPE_FIELDS[name] },
    }),
    intro:
      `Fields in \`field.cells: "shape"\` (see [fields.md](../fields.md#shape-cells)) at fontSize ${SHAPE.fontSize}, ` +
      `rowPitch ${SHAPE.rowPitch}, to compare with the same presets above. ${looks}, no taglines.`,
  },
  {
    key: "reveals",
    prefix: "reveal",
    title: "Reveals",
    setting: "reveal.preset",
    names: Object.keys(REVEAL_PRESETS),
    config: (name) => ({ ...BASE, taglines: REVEAL_TAGLINES, ...fieldLook(REVEAL_FIELDS[name]), reveal: { preset: name, ...REVEAL_TIMING, ...REVEAL_SETTINGS[name] } }),
    intro:
      `\`reveal.preset\` with its default options (see [reveals.md](../reveals.md)), each over another field. ${looks}; ` +
      `taglines ${quoted(REVEAL_TAGLINES)} in \`${TAGLINE.font}\`, ` +
      `reveal ${REVEAL_TIMING.seconds} s + hold ${REVEAL_TIMING.hold} s per line, \`infall\` at \`fps: ${REVEAL_SETTINGS.infall.fps}\` with \`exit: { preset: "infall" }\`.`,
  },
  {
    key: "exits",
    prefix: "exit",
    title: "Exits",
    setting: "reveal.exit.preset",
    names: EXITS,
    config: (name) => {
      const look = name === "infall" ? fieldLook("blackhole") : { accent: hue(EXITS, name), field: FONT_FIELD, tagline: EXIT_TAGLINE };
      return { ...BASE, taglines: REVEAL_TAGLINES, ...look, reveal: { preset: "none", ...EXIT_TIMING, exit: { preset: name, seconds: EXIT_SECONDS } } };
    },
    intro:
      `\`reveal.exit.preset\` with its default options (see [reveals.md](../reveals.md#exits)). ${looks}, stars field, \`infall\` over \`blackhole\`; ` +
      `taglines ${quoted(REVEAL_TAGLINES)} in \`${EXIT_TAGLINE.font}\`, no reveal, each line held for ${+(EXIT_TIMING.seconds + EXIT_TIMING.hold).toFixed(1)} s, the last ${EXIT_SECONDS} s of them the exit.`,
  },
  {
    key: "fonts",
    prefix: "font",
    title: "Fonts",
    setting: "tagline.font",
    names: Object.keys(BUNDLED_FONTS),
    config: (name) => ({ ...BASE, accent: hue(Object.keys(BUNDLED_FONTS), name), field: FONT_FIELD, taglines: FONT_TAGLINES, tagline: { ...TAGLINE, font: name, ...(isOutlineFont(name) ? { maxHeight: OUTLINE_HEIGHT } : {}) } }),
    intro:
      `\`tagline.font\` with its default layout and shadow glyphs (see [fonts.md](../fonts.md) and ` +
      `[block-fonts.md](../block-fonts.md)). ${looks}, stars field, scramble reveal; tagline ` +
      `${quoted(FONT_TAGLINES)}. Caps-only fonts (\`ansi-shadow\`, the block faces, \`marquee\`, \`speed\`, \`neon\` and \`horror\`) draw it in capitals; from \`sans\` on they are outline fonts, at \`tagline.maxHeight: ${OUTLINE_HEIGHT}\`, but for \`plain\`, the text as it is.`,
  },
  {
    key: "letters",
    prefix: "letters",
    title: "Letters",
    setting: "sample",
    names: Object.keys(LETTER_SAMPLES),
    label: (name) => `\`${name}\`<br>\`${LETTER_SAMPLES[name].setting}\``,
    config: (name) => {
      const { accent, tagline, taglines = FONT_TAGLINES } = LETTER_SAMPLES[name];
      return { ...BASE, accent, field: FONT_FIELD, taglines, tagline: { ...TAGLINE, maxHeight: OUTLINE_HEIGHT, ...tagline } };
    },
    intro:
      `What can be done to the letters of a font: a gradient, a cast shadow, a field inside them, depth, lines that differ, another ink (see [fonts.md](../fonts.md#taglineshadow)); the fields at \`dot: ${INSIDE.dot}, fps: ${INSIDE.fps}, loopSeconds: ${INSIDE.loopSeconds}\`. ` +
      `${looks}, stars field, scramble reveal; tagline ${quoted(FONT_TAGLINES)}.`,
  },
  {
    key: "sets",
    prefix: "set",
    title: "Glyph sets",
    setting: "field.ramp",
    names: Object.keys(GLYPH_SETS),
    config: (name) => ({ ...BASE, accent: hue(Object.keys(GLYPH_SETS), name), taglines: SET_TAGLINES, field: setField(name) }),
    intro:
      `\`field.ramp\` given as a glyph set name (see [fields.md](../fields.md#the-field-block)). ${looks}, ` +
      `waves field; scramble reveal, whose noise draws from the same set; tagline ${quoted(SET_TAGLINES)} ` +
      `in \`${TAGLINE.font}\`. The sets beyond ASCII cost 3 bytes a glyph, so they take \`field.bands: 1\`; \`shape\` is shown in the shape cells it is made for.`,
  },
  {
    key: "palettes",
    prefix: "palette",
    title: "Palettes",
    setting: "palette",
    names: Object.keys(PALETTES),
    config: (name) => ({ ...BASE, palette: name, field: PALETTE_FIELD, taglines: [name], tagline: { ...TAGLINE, ...PALETTE_TAGLINE } }),
    intro:
      `\`palette\`: one name for the colours of the field, the letters and the cards (see [fields.md](../fields.md#palettes)). ${looks}, waves field, scramble reveal; ` +
      `tagline: the palette's name in \`${PALETTE_TAGLINE.font}\`. All of them read on white and on GitHub dark (#0d1117).`,
  },
  {
    key: "colors",
    prefix: "color",
    title: "Colours",
    setting: "sample",
    names: Object.keys(COLOR_SAMPLES),
    label: (name) => `\`${name}\`<br>\`${COLOR_SAMPLES[name].setting}\``,
    config: (name) => ({ ...BASE, taglines: COLOR_TAGLINES, ...COLOR_SAMPLES[name].config }),
    intro:
      `The field's and the taglines' own hues instead of the one \`accent\` (see [fields.md](../fields.md#colours) ` +
      `and [reveals.md](../reveals.md#config)). ${looks}, waves field, scramble reveal; tagline ` +
      `${quoted(COLOR_TAGLINES)} in \`${TAGLINE.font}\`. Every hue reads on white and on GitHub dark (#0d1117).`,
  },
];

const USAGE = `node tools/gallery.mjs [--only ${FAMILIES.map((f) => f.key).join("|")}] [--out <dir>] [--check]

Renders one ${SIZE.width}x${SIZE.height} SVG per field preset, reveal, exit, bundled font, glyph set and palette, plus samples of what can be done to letters and colours, into <dir> (default docs/gallery),
then rewrites <dir>/${INDEX_NAME}. --check writes nothing and fails if a file is not what it would write.`;

const fileOf = (fam, name) => `${fam.prefix}-${name}.svg`;
const labelOf = (fam, name) => (fam.label ? fam.label(name) : `\`${name}\``);
const thousands = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

function fail(msg) {
  console.error(`gallery: ${msg}`);
  process.exit(1);
}

/**
 * One table per family listing every registry entry; sizes of those not in `files` (path →
 * SVG) are read from disk, and one not there either (after --only into a fresh --out) shows as not built.
 */
function indexPage(outDir, files) {
  const out = [
    "# Gallery",
    "",
    "<!-- Generated by tools/gallery.mjs; edit that, not this file. -->",
    "",
    `This page is heavy: ${FAMILIES.reduce((n, f) => n + f.names.length, 0)} animated SVGs.`,
    "",
    "Every field preset, reveal, exit, bundled tagline font, glyph set and palette, four fields in shape cells, eleven treatments of the letters and three colour samples, rendered small. " +
      "Rebuild with `npm run gallery`. Sizes are raw bytes of these small SVGs; " +
      "[fields.md](../fields.md) and [reveals.md](../reveals.md) give full-size (880 × 240, 20 s) figures.",
  ];
  for (const fam of FAMILIES) {
    out.push("", `## ${fam.title}`, "", fam.intro, "", `| \`${fam.setting}\` | preview | bytes |`, "| --- | --- | ---: |");
    for (const name of fam.names) {
      const file = fileOf(fam, name);
      const path = join(outDir, file);
      const size = files.has(path) ? Buffer.byteLength(files.get(path)) : existsSync(path) ? statSync(path).size : null;
      const cell = size !== null ? `<img src="${file}" width="${SIZE.width}" alt="${name} ${fam.prefix} sample">` : "not built";
      const bytes = size !== null ? thousands(size) : "";
      out.push(`| ${labelOf(fam, name)} | ${cell} | ${bytes} |`);
    }
  }
  return `${out.join("\n")}\n`;
}

async function main(argv) {
  let v;
  try {
    ({ values: v } = parseArgs({
      args: argv,
      options: { only: { type: "string" }, out: { type: "string" }, check: { type: "boolean" }, help: { type: "boolean", short: "h" } },
    }));
  } catch (e) {
    fail(`${e.message}\n\n${USAGE}`);
  }
  if (v.help) return void console.log(USAGE);
  const families = v.only === undefined ? FAMILIES : FAMILIES.filter((f) => f.key === v.only);
  if (!families.length) fail(`--only takes ${FAMILIES.map((f) => f.key).join(", ")}; got "${v.only}"\n\n${USAGE}`);

  const outDir = resolve(v.out ?? DEFAULT_OUT);
  const files = new Map();
  const warned = new Map(); // warning text -> files; the small size makes most entries share one
  for (const fam of families) {
    for (const name of fam.names) {
      const file = fileOf(fam, name);
      let res;
      try {
        res = await buildBanner(fam.config(name), { baseDir: ROOT });
      } catch (e) {
        if (e instanceof ConfigError) fail(`${file}: ${e.message}`);
        throw e;
      }
      for (const w of res.warnings) warned.set(w, [...(warned.get(w) ?? []), file]);
      files.set(join(outDir, file), res.svg);
    }
  }
  const built = [...files].map(([path, svg]) => ({ file: basename(path), bytes: Buffer.byteLength(svg) }));
  files.set(join(outDir, INDEX_NAME), indexPage(outDir, files));
  output(files, { check: v.check, command: "npm run gallery" });
  for (const [w, files] of warned) console.error(`warning: ${w}\n  in ${files.length} SVGs: ${files.join(", ")}`);

  if (v.check) return;

  const total = built.reduce((s, b) => s + b.bytes, 0);
  const label = `total (${built.length} SVGs)`;
  const w = Math.max(label.length, ...built.map((b) => b.file.length));
  const n = thousands(total).length;
  for (const b of built) console.log(`${b.file.padEnd(w)}  ${thousands(b.bytes).padStart(n)}`);
  console.log(`${label.padEnd(w)}  ${thousands(total)}\n\nwrote ${built.length} SVGs and ${INDEX_NAME} to ${outDir}`);
}

main(process.argv.slice(2)).catch((e) => {
  console.error(e?.stack ?? e);
  process.exit(2);
});
