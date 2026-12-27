// Every key of a config the page edits, block by block and row by row as the panel
// prints them; what a value of each kind can do; and what else changes when one is
// picked. `ctx.presets` is what the worker answers to { ask: "presets" }.
import { anyLine, at, drop, isObj, lineIn, linesOf, pathIn, put, textOf } from "./config.mjs";

// --- Kinds of values. ---
/** min and max are the config's own; `most` is where the page stops, for what has no end of its own but would take the browser with it. */
const number = (step, { min, max, most, integer = false, start } = {}) => ({ kind: "number", step, min, max, most, integer, start });
const whole = (o) => number(1, { integer: true, ...o });
const unit = (o) => number(0.05, { min: 0, max: 1, ...o });
/** One of `values`: a list, or the kind of presets whose names they are. `free` = or anything else one types. */
const name = (values, { start, free = false } = {}) => ({ kind: "name", values, start, free });
const text = { kind: "text" };
const colour = (start) => ({ kind: "colour", start });
const colours = (min, max, start) => ({ kind: "colours", min, max, start });
/** `rows` = [{ key: knob }]; `inline` = on one line; `closed` = without a "+ key" of its own. */
const block = (rows, { inline = false, closed = false, start } = {}) => ({ kind: "block", rows, inline, closed, start });
/** A preset's own options; `of` = its kind of presets. */
const options = (of) => ({ kind: "options", of, core: true });
/** What is there from the start and stays. */
const core = (knob) => ({ ...knob, core: true });

const palette = ({ presets, config }) => presets.palettes[config.palette] ?? null;
const accent = (ctx) => palette(ctx)?.accent ?? ctx.config.accent;
const letters = (ctx) => palette(ctx)?.letters ?? [accent(ctx), accent(ctx)];
const lookOf = (key) => ({ presets, config }) => presets.fields[config.field.preset]?.look[key] ?? presets.defaults.field[key];
const paint = { color: colour(accent), gradient: colours(2, 8, (ctx) => [...letters(ctx)].reverse()) };
const INK = ["blocks", "solid", "ascii"], SHADOW = ["line", "shade", "none"], LAYOUT = ["full", "fit", "smush", "header"], DITHER = [0, 2, 4, 8];

const LINE = block([
  { text: core(text) },
  { font: name("fonts", { start: "plain" }), rows: whole({ min: 3, max: 24, start: 9 }), ink: name(INK, { start: "ascii" }), shadow: name(SHADOW, { start: "line" }), layout: name(LAYOUT, { start: "smush" }) },
  { ...paint, depth: whole({ min: 0, max: 8, start: 3 }) },
], { inline: true });

export const ROOT = block([
  { size: block([{ width: core(number(20, { integer: true, min: 200, max: 2000 })), height: core(number(10, { integer: true, min: 40, max: 1000 })) }], { inline: true, closed: true, start: { width: 880, height: 240 } }) },
  { palette: core({ kind: "palette" }) },
  { taglines: core({ kind: "lines", each: LINE }) },
  { tagline: core(block([
    { font: core(name("fonts")), knockout: core(number(1, { min: 0, most: 200 })) },
    { depth: core(block([{ size: core(whole({ min: 0, max: 8 })), turn: core(number(0.1, { min: -1, max: 1 })), tilt: core(number(0.1, { min: -1, max: 1 })), perspective: core(unit()), sway: core(unit()), seconds: core(number(0.5, { min: 0.5, most: 60 })) }], { inline: true, closed: true })) },
    { x: core(unit()), y: unit({ start: 0.3 }), fill: core(number(0.02, { min: 0.1, max: 1 })), maxHeight: number(0.05, { min: 0.1, max: 1, start: 0.6 }), margin: whole({ min: 0, most: 400, start: 4 }), lineHeight: number(0.02, { min: 0.6, max: 1.32, start: 1 }) },
    { rows: whole({ min: 3, max: 24, start: 12 }), ink: name(INK, { start: "ascii" }), shadow: name(SHADOW, { start: "line" }), layout: name(LAYOUT, { start: "smush" }) },
    { ...paint, shadowColor: colour((ctx) => palette(ctx)?.inside.at(-1) ?? accent(ctx)), shadowAlpha: unit({ start: 0.9 }) },
    { field: block([
      { preset: core(name("fields")), fps: whole({ min: 0, max: 30 }), loopSeconds: whole({ min: 1, most: 60 }), dot: number(0.5, { min: 2, most: 100 }), dither: name(DITHER), gamma: number(0.05, { min: 0.1, most: 10, start: 1 }) },
      { options: options("fields") },
      { colors: colours(2, 8, (ctx) => palette(ctx)?.inside ?? letters(ctx)) },
    ], { start: { preset: "fire" } }) },
  ])) },
  { field: core(block([
    { preset: core(name("fields")) },
    { cells: name(["ramp", "half", "shape"], { start: lookOf("cells") }), fontSize: number(0.5, { min: 4, most: 80, start: lookOf("fontSize") }), rowPitch: number(0.5, { min: 4, most: 100, start: lookOf("rowPitch") }), fps: whole({ min: 0, max: 30, start: lookOf("fps") }), loopSeconds: whole({ min: 1, most: 60, start: lookOf("loopSeconds") }), stillAt: number(0.5, { min: 0, most: 60, start: 0 }) },
    { options: options("fields") },
    { ramp: name("glyphSets", { start: "digits", free: true }), bands: name([1, 2, 3], { start: 1 }), gamma: number(0.05, { min: 0.1, most: 10, start: 1 }), dither: name(DITHER, { start: 4 }), flip: name([true, false], { start: true }) },
    { colors: colours(1, 3, (ctx) => palette(ctx)?.field ?? [accent(ctx)]), gradient: colours(2, 8, (ctx) => palette(ctx)?.field ?? letters(ctx)), alpha: block([{ lo: core(unit()), hi: core(unit()) }], { inline: true, closed: true }) },
  ])) },
  { reveal: core(block([
    { preset: core(name("reveals")), seconds: core(number(0.1, { min: 0.1, most: 60 })), hold: core(number(0.1, { min: 0, most: 60 })), fps: whole({ min: 1, max: 60 }), pool: name("glyphSets", { start: "digits", free: true }) },
    { options: options("reveals") },
    { exit: core(block([{ preset: core(name("exits")), seconds: core(number(0.1, { min: 0.1, most: 60 })), fps: whole({ min: 1, max: 60 }) }, { options: options("exits") }], { inline: true })) },
  ])) },
]);

const SEEDS = 1e6;
/** The knob of an option by its key, its default and what its preset says it takes. */
function optionKnob(key, value, takes = {}) {
  if (takes.oneOf) return name(takes.oneOf);
  if (typeof value === "string") return text;
  if (value === null) return unit({ start: 0.5, ...takes }); // x and y of a scene: where it stands by itself
  const { integer = false, above, below } = takes, step = stepOf(value, integer), next = +(step / 10).toFixed(6); // to a bound that is not a value itself
  return number(step, { integer, min: takes.min ?? (above === undefined ? undefined : above + next), max: takes.max ?? (below === undefined ? undefined : below - next), most: key === "seed" ? SEEDS : Math.max(20 * Math.abs(value), integer ? 100 : 10) });
}
const nestedKnob = (v) => (typeof v === "number" ? number(stepOf(v, Number.isInteger(v)), { integer: Number.isInteger(v), most: 100 }) : text);
/** `v` as far as it is of the kind of the default `d`, or else that. */
function optionLike(key, v, d, takes) {
  if (Array.isArray(d)) return Array.isArray(v) && v.length && v.length <= 12 ? v.map((x, i) => optionLike(key, x, d[Math.min(i, d.length - 1)])) : d;
  if (isObj(d)) return isObj(v) ? Object.fromEntries(Object.entries(d).map(([k, x]) => [k, optionLike(k, v[k], x)])) : d;
  return allowed(takes ? optionKnob(key, d, takes) : nestedKnob(d), v) ?? d;
}
/** A step of a twentieth to a tenth of the value, on a round grid. */
export function stepOf(value, integer = false) {
  const size = Math.abs(value);
  if (size === 0) return integer ? 1 : 0.05;
  const tenth = 10 ** (Math.floor(Math.log10(size)) - 1), step = tenth * [1, 2, 5].findLast((n) => n === 1 || size / tenth >= n * 10);
  return integer ? Math.max(1, Math.round(step)) : +step.toFixed(6);
}

const NONE = "none";
/** What comes first on the shelf, before the soft shades. */
const FIRST = { fields: ["honeycomb", "helix", "labyrinth", "mosaic", "ridges", "braid", "scales", "strings", "currents", "aurora", "blackhole", "eye", "tornado", "jellyfish", "fire", "solid"] };
export function valuesOf(knob, presets) {
  if (knob.kind === "palette") return Object.keys(presets.palettes);
  if (Array.isArray(knob.values)) return knob.values;
  const all = Object.keys(presets[knob.values]);
  if (!all.includes(NONE) && knob.values === "fields") all.push(NONE); // it is no preset, and the others have it among theirs
  const first = knob.values === "fonts" ? all.filter((n) => presets.fonts[n].kind === "outline") : FIRST[knob.values] ?? [];
  return [...first, ...all.filter((n) => !first.includes(n))];
}

// --- What a value looks like in its field, what a typed one means, and a step up or down. ---
const tidy = (v) => +v.toFixed(4);
const least = ({ min, most = Infinity }) => min ?? -most, greatest = ({ max, most = Infinity }) => max ?? most;
const clamp = (v, knob) => Math.min(greatest(knob), Math.max(least(knob), v));
export function asHex(text) {
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim())?.[1];
  return hex && `#${(hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex).toUpperCase()}`;
}
const HUE = 10; // degrees a step
function turned(hex, degrees) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), most = Math.max(r, g, b), least = Math.min(r, g, b), d = most - least, l = (most + least) / 2;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, h = !d ? 0 : most === r ? ((g - b) / d + 6) % 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const at = (n) => { const k = (n + (((h * 60 + degrees) % 360) + 360) % 360 / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return `#${[at(0), at(8), at(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}
const among = (values, typed) => values.find((v) => String(v).toLowerCase() === typed.trim().toLowerCase());
const next = (values, value, n) => { const i = values.indexOf(value); return values[(((i < 0 ? 0 : i + n) % values.length) + values.length) % values.length]; };

export const isNumeric = (knob) => knob.kind === "number";

/** By kind: write(value) → text; read(text, knob, presets) → value, undefined if it is none; step(value, n, knob, presets, scale) → value. */
export const KINDS = {
  number: {
    write: String,
    read(typed, knob) {
      const v = typed.trim() === "" ? NaN : Number(typed.trim().replace(",", "."));
      return Number.isFinite(v) && clamp(v, knob) === v && (!knob.integer || Number.isInteger(v)) ? v : undefined;
    },
    step(value, n, knob, _, scale = 1) {
      const grain = knob.integer ? Math.max(1, Math.round(knob.step * scale)) : knob.step * scale;
      return tidy(clamp(Math.round(value / grain + n) * grain, knob));
    },
  },
  name: {
    write: String,
    read: (typed, knob, presets) => among(valuesOf(knob, presets), typed) ?? (knob.free && typed.trim() ? typed : undefined),
    step: (value, n, knob, presets) => next(valuesOf(knob, presets), value, n),
  },
  colour: { write: String, read: (typed) => asHex(typed), step: (value, n) => turned(value, n * HUE) },
  /** A palette's name, or a colour for one of one's own. */
  palette: {
    write: String,
    read: (typed, knob, presets) => among(valuesOf(knob, presets), typed) ?? asHex(typed),
    step: (value, n, knob, presets) => (value.startsWith("#") ? turned(value, n * HUE) : next(valuesOf(knob, presets), value, n)),
  },
  text: { write: (value) => value.replace(/\n/g, "\\n"), read: (typed) => typed.replace(/\\n/g, "\n") },
};
const FEW = 9;
/** What is wrong with a text that is no value of the knob at `path`. */
export function wrongWith(path, typed, knob, presets) {
  const [from, to] = [least(knob), greatest(knob)], range = !Number.isFinite(to) ? "" : knob.min === undefined ? ` between ${from} and ${to}` : ` from ${+from.toFixed(4)} to ${to}`;
  const names = knob.kind === "name" ? valuesOf(knob, presets) : [];
  const must = { number: `be a ${knob.integer ? "whole " : ""}number${range}`, name: names.length > FEW ? "be one of the names on the right" : `be one of ${names.join(", ")}`, colour: "be a colour like #FF6600", palette: "be the name of a palette or a colour like #FF6600" }[knob.kind];
  return `${path}: must ${must}, got ${typed.trim() || "nothing"}`;
}

/** A value from somewhere else, if the knob could have it, within its limits. */
function allowed(knob, v) {
  if (knob.kind === "number") return typeof v === "number" && Number.isFinite(v) ? clamp(knob.integer ? Math.round(v) : v, knob) : undefined;
  if (knob.kind === "text") return typeof v === "string" ? v.slice(0, LONGEST) : undefined;
  if (knob.kind === "name") return knob.values.includes(v) ? v : undefined;
  return typeof v === "string" ? asHex(v) ?? undefined : undefined;
}
export const LONGEST = 400; // characters of a text
export const MANY = 24; // texts, and lines of one

// --- The config as the panel prints it. ---
/** `items`, each a list of parts, with commas between them, and `buttons` after the last. */
const listed = (items, ...buttons) => [...items.flatMap((item, i) => (i ? [", ", item] : [item])), ...buttons.map((b) => ({ ...b, lead: items.length ? ", " : "" }))];
const dropping = (path) => ({ drop: path, lead: " " });
const keyed = (key) => (/^[a-z_$][\w$]*$/i.test(key) ? `${key}: ` : `${JSON.stringify(key)}: `);

/**
 * → [{ indent, parts }]: a part is text, a value { path, knob, value } or a button with
 * the text that `lead`s to it: { add: path of a block } for one more key, { more: path
 * of a list } for one more item, { below: path of a line } for another under it, { drop: path } to take out
 * what is before it; `words` = what is added.
 */
export function print(config, ctx) {
  const lines = [];
  const line = (indent, ...parts) => lines.push({ indent, parts: parts.flat(Infinity) });
  /** The button for the keys a block lacks; for one alone it names it. */
  const plus = (path) => { const keys = missing(config, path, ctx); return keys.length ? [{ add: path, words: keys.length > 1 ? "key" : keys[0].key }] : []; };

  /** An option that is a list or an object: every number in it is a field. */
  const nested = (path, v) => Array.isArray(v) ? ["[", listed(v.map((x, i) => nested(`${path}.${i}`, x))), "]"]
    : isObj(v) ? ["{ ", listed(Object.entries(v).map(([key, x]) => [keyed(key), nested(`${path}.${key}`, x)])), " }"]
      : { path, value: v, knob: nestedKnob(v) };
  const optionsAt = (path, knob, v) => {
    const { options: all, takes } = presetOf(config, path, knob, ctx);
    return ["{ ", listed(Object.entries(v).map(([key, x]) => [keyed(key), x !== null && typeof x === "object" ? nested(`${path}.${key}`, x)
      : { path: `${path}.${key}`, value: x, knob: optionKnob(key, all[key], takes[key]) }, all[key] === null ? dropping(`${path}.${key}`) : []])), " }"];
  };
  const valueAt = (path, knob, v) => {
    if (knob.kind === "block") return ["{ ", listed(knob.rows.flatMap((row) => entriesOf(row, v, path)), ...(knob.closed ? [] : plus(path))), " }"];
    if (knob.kind === "options") return optionsAt(path, knob, v);
    if (knob.kind !== "colours") return { path, knob, value: v };
    const items = v.map((value, i) => [{ path: `${path}.${i}`, knob: colour(), value }, v.length > knob.min ? dropping(`${path}.${i}`) : []]);
    return ["[", listed(items, ...(v.length < knob.max ? [{ more: path }] : [])), "]"];
  };
  const entriesOf = (row, v, path) => Object.entries(row).filter(([key]) => v[key] !== undefined).map(([key, knob]) => {
    const to = path ? `${path}.${key}` : key;
    return [`${key}: `, valueAt(to, knob, v[key]), knob.core ? [] : dropping(to)];
  });

  const taglines = (indent) => {
    const all = config.taglines, more = all.length < MANY ? [{ more: "taglines", words: "next text" }] : [];
    const lineAt = (path, v) => (isObj(v) ? valueAt(path, LINE, v) : [{ path, knob: text, value: v }, plus(path).map((p) => ({ ...p, lead: " " }))]);
    const under = (path) => ({ below: path, words: "line below" });
    if (all.length === 1 && typeof all[0] === "string") return line(indent, "taglines: [", listed([lineAt("taglines.0", all[0])], under("taglines.0"), ...more), "],");
    line(indent, "taglines: [");
    all.forEach((entry, i) => {
      const path = `taglines.${i}`, out = all.length > 1 ? dropping(path) : [];
      if (!Array.isArray(entry)) return line(indent + 1, lineAt(path, entry), { ...under(path), lead: " " }, out, ",");
      line(indent + 1, "[");
      entry.forEach((v, k) => line(indent + 2, lineAt(`${path}.${k}`, v), dropping(`${path}.${k}`), ","));
      if (entry.length < MANY) line(indent + 2, { ...under(`${path}.${entry.length - 1}`), lead: "" });
      line(indent + 1, "]", out, ",");
    });
    for (const button of more) line(indent + 1, { ...button, lead: "" });
    line(indent, "],");
  };
  const body = (knob, v, path, indent) => {
    let last = null; // the last line of plain values: that is where another key goes
    for (const row of knob.rows) {
      const [[key, own]] = Object.entries(row), to = path ? `${path}.${key}` : key;
      if (own.kind === "lines") taglines(indent);
      else if (own.kind === "palette") line(indent, config.palette ? "palette: " : "accent: ", { path: "palette", knob: own, value: config.palette ?? config.accent }, ","), last = lines.at(-1);
      else if (own.kind === "block" && !own.inline) {
        if (v[key] === undefined) continue;
        line(indent, `${key}: {`);
        body(own, v[key], to, indent + 1);
        line(indent, "}", own.core ? [] : dropping(to), ",");
      } else {
        const entries = entriesOf(row, v, path);
        if (!entries.length) continue;
        line(indent, listed(entries), ",");
        if (Object.values(row).every((k) => k.kind !== "block" && k.kind !== "options")) last = lines.at(-1);
      }
    }
    last.parts.push(...plus(path).map((p) => ({ ...p, lead: " " })));
  };
  line(0, "export default {");
  body(ROOT, config, "", 1);
  line(0, "};");
  return lines;
}

/** What is printed without the buttons: a banner.config.mjs. */
export const sourceOf = (lines) => lines.filter(({ parts }) => parts.some((p) => typeof p === "string" || p.path !== undefined))
  .map(({ indent, parts }) => `${"  ".repeat(indent)}${parts.map((p) => (typeof p === "string" ? p : p.path !== undefined ? JSON.stringify(p.value) : "")).join("")}\n`).join("");

// --- Keys that are not there yet. ---
/** The block at a path: { knob, value }. */
function blockAt(config, path) {
  if (lineIn(path)) {
    const line = at(config, path);
    return { knob: LINE, value: typeof line === "string" ? { text: line } : isObj(line) ? line : undefined };
  }
  let knob = ROOT;
  for (const key of path ? path.split(".") : []) knob = Object.assign({}, ...knob.rows)[key];
  return { knob, value: at(config, path) };
}
/** Keys that are two ways to one end, so that both at once are an error. */
const RIVALS = [["color", "gradient"], ["colors", "gradient"], ["field", "color"], ["field", "gradient"], ["field", "shadowColor"], ["ink", "layout"], ["rows", "layout"]];
const rivalled = (value, key) => RIVALS.some((pair) => pair.includes(key) && value[pair.find((k) => k !== key)] !== undefined);
/** Whether a font has no such key: that is null in what it gets by itself. */
const foreign = (look, key) => ["rows", "ink", "layout"].includes(key) ? look?.[key] === null : ["shadow", "depth"].includes(key) && look?.kind === "plain";

/** The keys a block could have besides those it has: [{ path, key, start }]. */
export function missing(config, path, ctx) {
  const { knob, value } = blockAt(config, path), own = { ...ctx, config };
  if (value === undefined) return [];
  return knob.rows.flatMap((row) => Object.entries(row)).flatMap(([key, k]) => {
    const to = path ? `${path}.${key}` : key;
    if (k.kind === "options") {
      return Object.entries(presetOf(config, to, k, ctx).options).filter(([o, d]) => d === null && value.options?.[o] === undefined).map(([o]) => ({ path: `${to}.${o}`, key: o, start: 0.5 }));
    }
    if (k.kind === "palette" || k.kind === "lines" || value[key] !== undefined || rivalled(value, key)) return [];
    if ((knob === LINE || path === "tagline") && foreign(ctx.presets.fonts[value.font ?? config.tagline.font], key)) return [];
    if (key === "seconds" && value.preset === "none") return [];
    const start = typeof k.start === "function" ? k.start(own) : k.start ?? at(ctx.presets.defaults, to);
    return start === undefined || start === null ? [] : [{ path: to, key, start: structuredClone(start) }];
  });
}

// --- What a pick brings with it. ---
export const SCENES = ["blackhole", "eye", "tornado", "jellyfish", "fire", "solid"]; // which stand beside the text
const BESIDE = { x: 0, fill: 0.5 }, ACROSS = { x: 0.5, fill: 0.84 };
const FINE = { cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8 }; // the cells the scenes are drawn for, which they do not ask for by themselves

/** The preset whose options are at `path`. */
const presetOf = (config, path, knob, { presets }) => presets[knob.of][at(config, `${path.slice(0, path.lastIndexOf("."))}.preset`)] ?? { options: {}, takes: {} };
const PRESETS = [["field", "fields"], ["tagline.field", "fields"], ["reveal", "reveals"], ["reveal.exit", "exits"]]; // where a config names one, and its kind

/** Writes out the options of the presets a config names, and the whole of a depth if any letters have one. */
export function complete(config, { presets }) {
  for (const [path, kind] of PRESETS) {
    const v = at(config, path);
    if (!v) continue;
    const all = presets[kind][v.preset]?.options ?? {};
    const own = Object.entries(all).map(([key, d]) => [key, v.options?.[key] ?? structuredClone(d)]).filter(([, x]) => x !== null);
    if (own.length) v.options = Object.fromEntries(own);
    else delete v.options;
  }
  const { depth } = config.tagline;
  config.tagline.depth = depth?.size > 0 || anyLine(config, (line) => line.depth > 0) ? { ...presets.defaults.tagline.depth, ...depth } : { size: 0 };
  return config;
}

const placeOf = (config) => (SCENES.includes(config.field.preset) ? "beside" : "across");
/** `tuned` (ctx.tuned) with what this config has: the options of its presets, by path and name, and where the text stands beside a scene or across the banner. */
export function remember(config, tuned) {
  const { x, fill } = config.tagline, now = { ...tuned, [placeOf(config)]: { x, fill } };
  for (const [path] of PRESETS) if (at(config, path)?.options) now[`${path} ${at(config, path).preset}`] = structuredClone(at(config, path).options);
  return now;
}
/** Another preset at `path`, "field" or "reveal.exit", with the options it had when it was left. */
function change(config, path, value, { tuned }) {
  const v = at(config, path), own = tuned?.[`${path} ${value}`];
  if (v.preset === value) return;
  delete v.options;
  v.preset = value;
  if (own) v.options = structuredClone(own);
}

const PLAIN = "plain";
/** The look of a line that stands under a name: smaller than it. */
export const smaller = (config, { presets }) => (presets.fonts[config.tagline.font].kind === "outline" ? { rows: 4 } : { font: PLAIN });

/** Puts a value that was picked or typed in its place, with all that goes with it. `ctx.tuned` = what remember() did, or nothing. */
export function choose(config, path, value, ctx) {
  const { presets } = ctx;
  if (path === "palette") {
    delete config.palette;
    delete config.accent;
    config[value.startsWith("#") ? "accent" : "palette"] = value;
  } else if (path === "field.preset") {
    const scene = SCENES.includes(value), was = placeOf(config);
    change(config, "field", value, ctx);
    const kept = Object.fromEntries(Object.entries(config.field).filter(([key, v]) => FINE[key] !== v));
    config.field = { ...(scene && FINE), ...kept };
    const place = placeOf(config);
    if (place !== was) Object.assign(config.tagline, ctx.tuned?.[place] ?? (scene ? BESIDE : ACROSS));
  } else if (path === "field.fontSize" && config.field.rowPitch && config.field.fontSize) {
    const { field } = config, { cells } = { ...presets.fields[field.preset]?.look, ...field };
    // The rows go with the letters; those of blocks have to overlap by a px.
    field.rowPitch = Math.floor(10 * Math.min((field.rowPitch * value) / field.fontSize, cells === "ramp" ? Infinity : value * presets.defaults.font.blockHeight - 1)) / 10;
    field.fontSize = value;
  } else {
    if (path.endsWith(".preset")) change(config, path.slice(0, -".preset".length), value, ctx);
    else put(config, path, value);
    if (path === "reveal.preset" && value === NONE) config.reveal.exit = { preset: NONE }; // nothing moves; an exit can be picked again
    if (path === "reveal.exit.preset") config.reveal.exit = value === NONE ? { preset: NONE } : { seconds: presets.defaults.reveal.exit.seconds, ...config.reveal.exit };
    if (/\bfont$/.test(path)) {
      const above = path.slice(0, path.lastIndexOf("."));
      for (const key of Object.keys(at(config, above))) if (foreign(presets.fonts[value], key)) drop(config, `${above}.${key}`);
      if (above === "tagline" && foreign(presets.fonts[value], "rows")) // the smaller lines stay smaller
        for (const line of config.taglines.flatMap(linesOf)) if (isObj(line) && line.rows !== undefined && line.font === undefined) { delete line.rows; line.font = PLAIN; }
    }
  }
  return complete(config, ctx);
}

/**
 * What a build that failed with `error` wants gone for the value just picked at `path` to
 * work: { path, without(config) } or null if that is no matter of another key.
 */
export function mend(config, error, path, ctx) {
  const wrong = pathIn(error);
  if (!wrong || wrong === path) return null;
  if (/^tagline\.depth\b/.test(wrong) && config.tagline.depth.size) return { path: "tagline.depth", without: (c) => choose(c, "tagline.depth.size", 0, ctx) };
  const own = print(config, ctx).flatMap(({ parts }) => parts).some((p) => p.drop === wrong);
  return own ? { path: wrong, without(c) { if (at(c, wrong) !== undefined) drop(c, wrong); return complete(c, ctx); } } : null;
}

/** Of a config from somewhere else only what the page knows, within its limits: names no file, brings no code. */
export function known(config, ctx) {
  const { presets } = ctx;
  if (!isObj(config)) return null;
  const of = (knob, v) => {
    if (knob.kind === "block") {
      if (!isObj(v)) return undefined;
      const kept = Object.entries(Object.assign({}, ...knob.rows)).map(([key, k]) => [key, Object.hasOwn(v, key) ? of(k, v[key]) : undefined]).filter(([, x]) => x !== undefined);
      return kept.length ? Object.fromEntries(kept) : undefined;
    }
    if (knob.kind === "options") return isObj(v) ? v : undefined; // looked through below, once its preset is known
    if (knob.kind === "name") return valuesOf(knob, presets).includes(v) || (knob.free && typeof v === "string" && v.length <= LONGEST) ? v : undefined;
    if (knob.kind === "colours") {
      const all = Array.isArray(v) ? v.slice(0, knob.max).map((x) => allowed(colour(), x)) : [];
      return all.length >= knob.min && !all.includes(undefined) ? all : undefined;
    }
    return allowed(knob, v);
  };
  const lineOf = (v) => (isObj(v) ? of(LINE, v) : allowed(text, v)), isLine = (v) => typeof textOf(v) === "string";
  const taglines = (Array.isArray(config.taglines) ? config.taglines : []).slice(0, MANY).map((t) => linesOf(t).slice(0, MANY).map(lineOf).filter(isLine)).filter((lines) => lines.length);

  const c = structuredClone(START), { depth } = config.tagline ?? {};
  const { palette: _, taglines: __, ...mine } = of(ROOT, { ...config, palette: undefined, taglines: undefined, tagline: { ...config.tagline, depth: typeof depth === "number" ? { size: depth } : depth } }) ?? {};
  if (mine.size) c.size = { width: 880, height: 240, ...mine.size };
  for (const key of ["tagline", "field", "reveal"]) Object.assign(c[key], mine[key]);
  c.tagline.depth = { size: 0, ...c.tagline.depth };
  if (taglines.length) c.taglines = taglines.map((lines) => (lines.length > 1 ? lines : lines[0]));
  const hue = allowed(colour(), config.accent);
  if (typeof config.palette === "string" && Object.hasOwn(presets.palettes, config.palette)) c.palette = config.palette;
  else if (hue) { delete c.palette; c.accent = hue; }
  for (const [path, kind] of PRESETS) {
    const v = at(c, path);
    if (!v) continue;
    v.preset ??= NONE;
    const { options = {}, takes = {} } = presets[kind][v.preset] ?? {};
    v.options = Object.fromEntries(Object.entries(options).filter(([key]) => Object.hasOwn(v.options ?? {}, key)).map(([key, d]) => [key, optionLike(key, v.options[key], d, takes[key] ?? {})]));
  }
  return complete(c, ctx);
}

export const START = {
  taglines: ["your project"],
  palette: "lagoon",
  tagline: { font: "sans", knockout: 8, depth: { size: 0 }, ...ACROSS },
  field: { preset: "honeycomb" },
  reveal: { preset: "decrypt", seconds: 1.8, hold: 5.2, exit: { preset: "dissolve", seconds: 1.8 } },
};

/** A config at random, of parts that go together. */
export function shuffled(config, ctx, random = Math.random) {
  const { presets } = ctx, c = structuredClone(config), fresh = { presets }; // nothing of what was tuned before
  const any = (names, now) => { const other = names.filter((n) => n !== now && n !== NONE && n !== "infall"); return other[Math.floor(random() * other.length)]; };
  c.field = { preset: c.field.preset };
  choose(c, "field.preset", any(Object.keys(presets.fields), c.field.preset), fresh);
  choose(c, "palette", any(Object.keys(presets.palettes), c.palette), fresh);
  c.tagline = { ...c.tagline, font: any(Object.keys(presets.fonts).filter((n) => presets.fonts[n].kind === "outline"), c.tagline.font), depth: { size: random() < 0.3 ? 3 : 0 } };
  for (const key of ["rows", "ink", "shadow", "layout", "color", "gradient", "shadowColor", "field"]) delete c.tagline[key];
  choose(c, "reveal.preset", any(Object.keys(presets.reveals), c.reveal.preset), fresh);
  return choose(c, "reveal.exit.preset", any(Object.keys(presets.exits), c.reveal.exit.preset), fresh);
}
