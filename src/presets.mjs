// What there is to choose from, as plain data: `ascii-banner presets` and the page on the web show it.
import { PRESET_GAMMA } from "./config.mjs";
import { lookOf } from "./fields/looks.mjs";

/** The presets of a registry (registry.mjs) with what a config that names one gets, its glyph sets and palettes. */
export function listPresets(names) {
  const listed = (kind, look = () => ({})) => Object.fromEntries(Object.entries(names[kind]).map(([name, p]) =>
    [name, { ...look(p), options: p.defaults, ...(names.plugin[kind][name] && { plugin: names.plugin[kind][name] }) }]));
  return {
    fields: listed("fields", (p) => ({ ramp: p.ramp, bands: p.bands, gamma: p.gamma ?? PRESET_GAMMA, look: lookOf(p) })),
    reveals: listed("reveals"),
    exits: listed("exits"),
    glyphSets: names.glyphSets,
    palettes: names.palettes,
  };
}
