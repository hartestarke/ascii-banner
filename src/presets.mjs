// What there is to choose from, as plain data: `ascii-banner presets` and the page on the web show it.
import { DEFAULTS, PRESET_GAMMA, resolveConfig } from "./config.mjs";
import { lookOf } from "./fields/looks.mjs";
import { PLAIN, isOutlineFont } from "./fonts.mjs";
import { registryOf } from "./registry.mjs";

/**
 * What the options of a preset take, by key, as its validate() checks them:
 * { integer, min, above, max, oneOf }, whichever it says. A check in the preset's own
 * words tells nothing here, so a value within these can still be an error.
 */
export function takesOf({ defaults, validate }) {
  const takes = {}, note = (key, what) => { takes[key] = { ...takes[key], ...what }; };
  const says = {
    field: {},
    check() {},
    positive: (key) => note(key, { above: 0 }),
    nonNeg: (key) => note(key, { min: 0 }),
    unit: (key) => note(key, { min: 0, max: 1 }),
    spot: () => ["x", "y"].filter((key) => Object.hasOwn(defaults, key)).forEach((key) => note(key, { min: 0, max: 1 })),
    fraction: (key) => note(key, { above: 0, max: 1 }),
    posInt: (key) => note(key, { integer: true, min: 1 }),
    int: (key, min) => note(key, { integer: true, ...(min != null && { min }) }),
    within: (key, range) => note(key, range),
    oneOf: (key, values) => note(key, { oneOf: values }),
  };
  try {
    validate?.(structuredClone(defaults), says);
  } catch { /* a plugin's validate() that wants more than this: what it said until then stands */ }
  return takes;
}

/** The presets of a registry (registry.mjs) with what a config that names one gets, its glyph sets and palettes. */
export function listPresets(names) {
  const listed = (kind, look = () => ({})) => Object.fromEntries(Object.entries(names[kind]).map(([name, p]) =>
    [name, { ...look(p), options: p.defaults, takes: takesOf(p), ...(names.plugin[kind][name] && { plugin: names.plugin[kind][name] }) }]));
  return {
    fields: listed("fields", (p) => ({ ramp: p.ramp, bands: p.bands, gamma: p.gamma ?? PRESET_GAMMA, look: lookOf(p) })),
    reveals: listed("reveals"),
    exits: listed("exits"),
    glyphSets: names.glyphSets,
    palettes: names.palettes,
  };
}

/** What a config that names a bundled font and nothing more gets of it; null = not for this kind of font. */
function fontLook(font) {
  const { rows, ink, shadow, layout } = resolveConfig({ tagline: { font } }).tagline;
  return { kind: font === PLAIN ? "plain" : isOutlineFont(font) ? "outline" : "figlet", rows, ink, shadow, layout };
}

/** All that comes with the tool, for a page that edits a config: the presets, the fonts and the defaults of every key. */
export function listAll() {
  const names = registryOf();
  return { ...listPresets(names), defaults: DEFAULTS, fonts: Object.fromEntries(Object.keys(names.fonts).map((font) => [font, fontLook(font)])) };
}
