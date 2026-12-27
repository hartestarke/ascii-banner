// Everything a config can name: field, reveal and exit presets, glyph sets,
// fonts and palettes, the bundled ones followed by those its `plugins` add. A
// plugin is a plain object
//   { name, fields?, reveals?, exits?, glyphSets?, fonts?, palettes? }
// each kind an object of entries by name, in the contract of the bundled ones.
// Its code gets the helpers the bundled presets import as `lib`, so it needs no
// imports of its own, and it runs guarded: what it throws and what it returns
// outside the contract is a PluginError naming the plugin and the preset.
// Bundled presets run as they are: nothing is checked per cell for them.
import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ConfigError, PluginError, check, colourList, describe, didYouMean, hexColour, isObj, kind as typeName, plainText } from "./checks.mjs";
import * as cells from "./exits/cells.mjs";
import { EXIT_PRESETS } from "./exits/index.mjs";
import { FIELD_PRESETS, NO_FIELD } from "./fields/index.mjs";
import { CELLS, SHADES, lookOf } from "./fields/looks.mjs";
import * as util from "./fields/util.mjs";
import { BUNDLED_FONTS, INKS, LAYOUTS, ROWS, isOutlineFont } from "./fonts.mjs";
import { GLYPH_SETS, SET_NAME, parseRamp } from "./glyphsets.mjs";
import { jitter } from "./jitter.mjs";
import { malformed } from "./markup.mjs";
import { flipCss, flipbook } from "./matter.mjs";
import { PALETTES } from "./palettes.mjs";
import * as common from "./reveals/common.mjs";
import { REVEAL_PRESETS } from "./reveals/index.mjs";
import { NO_SHADOW, SHADOWS } from "./shadow.mjs";

/** Names of plugins, presets, fonts and palettes. */
export const NAME = /^[a-z][a-z0-9-]*$/;

const BUNDLED = { fields: FIELD_PRESETS, reveals: REVEAL_PRESETS, exits: EXIT_PRESETS, glyphSets: GLYPH_SETS, fonts: BUNDLED_FONTS, palettes: PALETTES };

/** The helpers of each kind of preset, frozen. Made when first asked for: the modules import one another. */
let libs;
export const pluginLibs = () => (libs ??= {
  fields: Object.freeze({ jitter, ...util }),
  reveals: Object.freeze({ ...common }),
  exits: Object.freeze({ ...common, ...cells, flipbook, flipCss }),
});

/** A value as an error shows it: numbers as themselves. */
const shown = (v) => (typeof v === "number" ? String(v) : describe(v));
const list = (names) => names.join(", ");
const quoted = (names) => list(names.map((n) => JSON.stringify(n)));

// --- What an entry looks like --------------------------------------------------------------

function shape(v, path, what, keys) {
  check(isObj(v), path, `must be a ${what} { ${list(keys)} }, got ${shown(v)}`);
  for (const key of Object.keys(v)) check(keys.includes(key), `${path}.${key}`, `unknown key; a ${what} takes ${list(keys)}${didYouMean(key, keys)}`);
}
const fn = (v, path) => check(typeof v === "function", path, `must be a function, got ${shown(v)}`);
const optional = (v, path, test, ...args) => v === undefined || test(v, path, ...args);
const options = (v, path) => check(isObj(v), path, `must be an object of options with their defaults, {} for none, got ${shown(v)}`);
const oneOf = (v, path, values) => check(values.includes(v), path, `must be one of ${quoted(values)}, got ${shown(v)}${didYouMean(v, values)}`);

function ramp(v, path) {
  check(typeof v === "string", path, `must be a string of glyphs, levels dim to bright with spaces between them, got ${shown(v)}`);
  plainText(v, path);
  check(parseRamp(v).length > 1, path, "needs at least one level of glyphs");
}
function glyphSet(v, path) {
  ramp(v, path);
  check(!SET_NAME.test(v.trim()), path, `one lowercase word is read as the name of a set, not as its glyphs; put spaces between the levels: ${JSON.stringify([...v.trim()].join(" "))}`);
}

function field(p, path) {
  shape(p, path, "field preset", ["defaults", "inside", "ramp", "bands", "gamma", "look", "validate", "make", "place", "scene", "focus"]);
  options(p.defaults, `${path}.defaults`);
  optional(p.inside, `${path}.inside`, options);
  for (const [key, v] of Object.entries(p.inside ?? {})) {
    check(Object.hasOwn(p.defaults, key), `${path}.inside.${key}`, "is no option of the preset: it is not in defaults");
    const type = typeName(p.defaults[key]);
    check(p.defaults[key] === null || (v !== null && typeName(v) === type), `${path}.inside.${key}`, `must be of the type its default has, ${type}, got ${shown(v)}`);
  }
  ramp(p.ramp, `${path}.ramp`);
  check([1, 2, 3].includes(p.bands), `${path}.bands`, `must be 1, 2 or 3, got ${shown(p.bands)}`);
  optional(p.gamma, `${path}.gamma`, (v, at) => check(Number.isFinite(v) && v > 0, at, `must be a number > 0, got ${shown(v)}`));
  optional(p.look, `${path}.look`, (v, at) => {
    shape(v, at, "look", Object.keys(SHADES));
    for (const [key, x] of Object.entries(v)) if (key === "cells") oneOf(x, `${at}.cells`, CELLS);
      else check(Number.isFinite(x) && (x > 0 || (x === 0 && key === "fps")), `${at}.${key}`, `must be a number > 0, got ${shown(x)}`);
    const { fps, loopSeconds } = lookOf(p);
    check(!Object.hasOwn(v, "fps") || Number.isInteger(fps * loopSeconds), at, `fps × loopSeconds must be a whole frame count, got ${fps} × ${loopSeconds}`);
  });
  fn(p.make, `${path}.make`);
  for (const key of ["validate", "place", "focus"]) optional(p[key], `${path}.${key}`, fn);
  optional(p.scene, `${path}.scene`, (v, at) => {
    check(typeof v === "boolean", at, `must be true or false, got ${shown(v)}`);
    check(!v || p.place, at, "needs place(text), where the scene goes beside the text");
  });
  if (p.place) for (const key of ["x", "y"]) if (Object.hasOwn(p.defaults, key))
    check(p.defaults[key] === null, `${path}.defaults.${key}`, `must be null with place(), which fills it in, got ${shown(p.defaults[key])}`);
}

const animated = (what) => (p, path) => {
  shape(p, path, what, ["defaults", "validate", "render"]);
  options(p.defaults, `${path}.defaults`);
  optional(p.validate, `${path}.validate`, fn);
  fn(p.render, `${path}.render`);
};

const FIGLET_KEYS = ["layout", "shadowGlyphs"], OUTLINE_KEYS = ["rows", "ink"];
function font(f, path) {
  shape(f, path, "font", ["file", "shadow", ...FIGLET_KEYS, ...OUTLINE_KEYS]);
  const { file } = f;
  check((typeof file === "string" && file.trim() !== "") || (file instanceof URL && file.protocol === "file:"), `${path}.file`,
    `must be the path of a .flf or .ttf relative to the config, or new URL("./my.flf", import.meta.url), got ${shown(file)}`);
  const outline = isOutlineFont(String(file), {});
  for (const key of outline ? FIGLET_KEYS : OUTLINE_KEYS)
    check(f[key] === undefined, `${path}.${key}`, `is for ${outline ? "figlet (.flf)" : "outline (.ttf)"} fonts; delete it`);
  optional(f.layout, `${path}.layout`, oneOf, LAYOUTS);
  optional(f.shadowGlyphs, `${path}.shadowGlyphs`, (v, at) => check(typeof v === "string", at, `must be a string of glyphs, got ${shown(v)}`));
  optional(f.rows, `${path}.rows`, (v, at) => check(Number.isInteger(v) && v >= ROWS.min && v <= ROWS.max, at, `must be an integer from ${ROWS.min} to ${ROWS.max}, got ${shown(v)}`));
  optional(f.ink, `${path}.ink`, oneOf, Object.keys(INKS));
  optional(f.shadow, `${path}.shadow`, oneOf, [NO_SHADOW, ...Object.keys(SHADOWS)]);
}

const PALETTE_LISTS = ["letters", "field", "inside"];
function palette(p, path) {
  shape(p, path, "palette", ["accent", ...PALETTE_LISTS]);
  hexColour(p.accent, `${path}.accent`);
  for (const key of PALETTE_LISTS) {
    check(Array.isArray(p[key]), `${path}.${key}`, `must be a list of 2 to 8 #rrggbb colours, got ${shown(p[key])}`);
    colourList(p[key], `${path}.${key}`, 2, 8);
  }
}

// --- What its code gives back -------------------------------------------------------------

/** Runs a preset's code for `who` = { plugin, kind, preset, lib }: what it throws and what `wrong(result, ...args)` says of its result become PluginErrors. */
const guard = (who, what, code, wrong = () => null) => {
  const { plugin, kind, preset } = who;
  const fail = (says, cause) => { throw new PluginError(`plugin "${plugin}", ${kind} "${preset}": ${what} ${says}`, { plugin, kind, preset, cause }); };
  return (...args) => {
    let result;
    try {
      result = code(...args);
    } catch (e) {
      if (e instanceof ConfigError) throw e; // said through `v`, of the user's options
      const [, name] = (e instanceof ReferenceError && /^(\S+) is not defined/.exec(e.message)) || [];
      fail(`threw: ${e?.message ?? e}${name && Object.hasOwn(who.lib, name) ? `; it is one of the helpers, lib.${name}` : ""}`, e);
    }
    const why = wrong(result, ...args);
    if (why) fail(`returned ${why}`);
    return result;
  };
};

const GLYPHS = "extraGlyphs"; // the one string of a preset that is no markup
const notMarkup = (r, keys, all) => {
  if (!isObj(r)) return `${shown(r)}, not an object { ${list(all)} }`;
  for (const key of keys) {
    if (typeof r[key] !== "string") return `${shown(r[key])} for ${key}, not a string`;
    const why = key !== GLYPHS && malformed(r[key]);
    if (why) return `${key} that is not well-formed: ${why}`;
  }
  return null;
};
const notSelectors = (v, key) => (Array.isArray(v) && v.every((s) => typeof s === "string") ? null : `${shown(v)} for ${key}, not a list of selectors`);
const notNumbers = (r, keys) => {
  if (!isObj(r)) return `${shown(r)}, not an object { ${list(keys)} }`;
  const bad = keys.find((key) => !Number.isFinite(r[key]));
  return bad && `${shown(r[bad])} for ${bad}, not a number`;
};

const REVEAL_STRINGS = ["defs", "css", "overlay", "knockout", GLYPHS];
const EXIT_STRINGS = ["css", GLYPHS];
const STILL_FOCUS = { squash: 1, cos: 1, sin: 0, spin: 1 };

const RUN = {
  fields(p, who, lib, sets) {
    const make = guard(who, "make()", p.make, (r) => (typeof r === "function" ? null : `${shown(r)}, not a function (col, row, f) => brightness`));
    const place = p.place && guard(who, "place()", p.place, (r) => notNumbers(r, ["x", "y"]));
    const focus = p.focus && guard(who, "focus()", p.focus, (r) => notNumbers(r, ["x", "y", "radius"]));
    const set = p.ramp.trim();
    return {
      ...p,
      ramp: Object.hasOwn(sets, set) ? sets[set] : p.ramp,
      make(g, o, cfg) {
        let cell;
        const sample = guard(who, "the function of make()", make(g, o, cfg, lib),
          (v) => (Number.isFinite(v) ? null : `${shown(v)} at column ${cell[0]}, row ${cell[1]}, frame ${cell[2]}, not a number`));
        return (...at) => sample(...(cell = at));
      },
      ...(place && { place: (text) => place(text, lib) }),
      ...(focus && { focus: (g, o) => ({ ...STILL_FOCUS, ...focus(g, o, lib) }) }),
    };
  },
  reveals(p, who, lib) {
    const render = guard(who, "render()", p.render, (r, { figs }) => notMarkup(r, REVEAL_STRINGS, [...REVEAL_STRINGS, "reducedMotionCss"]) ??
      (isObj(r.reducedMotionCss) ? notSelectors(r.reducedMotionCss.stop, "reducedMotionCss.stop") ??
        (typeof r.reducedMotionCss.settle === "string" ? null : `${shown(r.reducedMotionCss.settle)} for reducedMotionCss.settle, not a string`)
        : `${shown(r.reducedMotionCss)} for reducedMotionCss, not an object { stop, settle }`) ??
      (r.overlay.trim() || !figs.length ? null : "no overlay: the letters are the reveal's to draw, ctx.textRows(p) for each tagline p"));
    return { ...p, render: (ctx) => render({ ...ctx, lib }) };
  },
  exits(p, who, lib) {
    const render = guard(who, "render()", p.render, (r) => notMarkup(r, EXIT_STRINGS, ["frames", "stop", "knockOut", ...EXIT_STRINGS]) ?? notSelectors(r.stop, "stop") ?? notNumbers(r, ["knockOut"]) ??
      (typeof r.frames === "function" ? null : `${shown(r.frames)} for frames, not a function (p) => markup`));
    return {
      ...p,
      render(ctx) {
        const out = render({ ...ctx, lib });
        return { ...out, frames: guard(who, "frames()", out.frames, (r) => {
          if (typeof r !== "string") return `${shown(r)}, not a string`;
          const why = malformed(r);
          return why && `markup that is not well-formed: ${why}`;
        }) };
      },
    };
  },
};

// The kinds a plugin can add: what errors call one, the names it can have and the check of its shape.
const KINDS = {
  fields: { label: "field preset", name: NAME, look: field, taken: [NO_FIELD] },
  reveals: { label: "reveal preset", name: NAME, look: animated("reveal preset") },
  exits: { label: "exit preset", name: NAME, look: animated("exit preset") },
  glyphSets: { label: "glyph set", name: SET_NAME, look: glyphSet },
  fonts: { label: "font", name: NAME, look: font },
  palettes: { label: "palette", name: NAME, look: palette },
};
const KEYS = ["name", ...Object.keys(KINDS)];

const bundled = { ...BUNDLED, plugin: Object.fromEntries(Object.keys(KINDS).map((k) => [k, {}])) };

/** The registry of a `plugins` array, its shapes checked. */
function build(plugins) {
  const reg = Object.fromEntries(Object.keys(KINDS).map((k) => [k, { ...BUNDLED[k] }]));
  reg.plugin = Object.fromEntries(Object.keys(KINDS).map((k) => [k, {}]));
  [...plugins].forEach((p, i) => { // a copy: a stray comma leaves a hole, which forEach alone would pass over
    const path = `plugins[${i}]`;
    check(p?.[Symbol.toStringTag] !== "Module", path, "is a whole module; import what it exports: `import mine from`, not `import * as mine from`");
    shape(p, path, "plugin", KEYS);
    check(typeof p.name === "string" && NAME.test(p.name), `${path}.name`, `must match ${NAME}, got ${shown(p.name)}`);
    check(plugins.findIndex((q) => q?.name === p.name) === i, `${path}.name`, `"${p.name}" is the name of an earlier plugin; is it in the list twice?`);
    for (const [kind, { label, name: allowed, look, taken = [] }] of Object.entries(KINDS)) {
      if (p[kind] === undefined) continue;
      check(isObj(p[kind]), `${path}.${kind}`, `must be an object of ${label}s by name, got ${shown(p[kind])}`);
      for (const [name, entry] of Object.entries(p[kind])) {
        const at = `${path}.${kind}.${name}`;
        check(allowed.test(name), at, `the name of a ${label} must match ${allowed}`);
        const owner = reg.plugin[kind][name];
        check(!Object.hasOwn(reg[kind], name) && !taken.includes(name), at,
          `there is a ${label} "${name}" already, ${owner ? `from plugin "${owner}"` : "a bundled one"}; give it another name`);
        look(entry, at);
        reg[kind][name] = entry;
        reg.plugin[kind][name] = p.name;
      }
    }
  });
  // All glyph sets are in by now, so a preset's ramp can name one of a later plugin's.
  for (const [kind, run] of Object.entries(RUN)) for (const [name, plugin] of Object.entries(reg.plugin[kind])) {
    const entry = reg[kind][name], who = { plugin, kind: KINDS[kind].label, preset: name, lib: pluginLibs()[kind] };
    if (entry.ramp !== undefined) check(!SET_NAME.test(entry.ramp.trim()) || Object.hasOwn(reg.glyphSets, entry.ramp.trim()),
      `plugins[${plugins.findIndex((p) => p.name === plugin)}].${kind}.${name}.ramp`, `unknown glyph set ${JSON.stringify(entry.ramp)}; use one of ${list(Object.keys(reg.glyphSets))} or a string of glyphs${didYouMean(entry.ramp.trim(), Object.keys(reg.glyphSets))}`);
    reg[kind][name] = run({ ...entry, ...(entry.validate && { validate: guard(who, "validate()", entry.validate) }) }, who, who.lib, reg.glyphSets);
  }
  return reg;
}

const known = new WeakMap(); // plugins array → its registry; the configs derived from one share the array

/**
 * { fields, reveals, exits, glyphSets, fonts, palettes } of a resolved config,
 * each an object of entries by name, bundled first; `plugin` holds the same
 * kinds again, with the name of the plugin an entry came from.
 */
export function registryOf({ plugins } = {}) {
  if (!plugins?.length) return bundled;
  if (!known.has(plugins)) known.set(plugins, build(plugins));
  return known.get(plugins);
}

/** `plugins` as a resolved config holds them: checked, the files of their fonts absolute, relative ones from `baseDir`. The user's objects stay as they are. */
export function resolvePlugins(plugins, baseDir) {
  registryOf({ plugins });
  const at = (file) => (file instanceof URL ? fileURLToPath(file) : isAbsolute(file) ? file : resolve(baseDir, file));
  return plugins.map((p) => (p.fonts ? { ...p, fonts: Object.fromEntries(Object.entries(p.fonts).map(([name, f]) => [name, { ...f, file: at(f.file) }])) } : p));
}
