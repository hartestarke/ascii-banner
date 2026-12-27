// What stands on the shelf beside the config: for the value that is picked, or for
// the keys a block could still have, everything it can be, each on the banner as it is.
import { at, built, isObj, put, textOf } from "./config.mjs";
import { SCENES, choose, missing, valuesOf } from "./knobs.mjs";

const SMALL = { width: 384, height: 108 }, LOW = { width: 420, height: 90 };
const NONE = "none", MOST = 11; // tiles a number gets at most, besides its own

/** Views of letters with depth: { name: [tagline.depth without its size, with nothing else moving either] }. */
const DEEP = 3; // columns, for letters that were flat
const DEPTHS = {
  flat: null,
  sways: [{}],
  still: [{ sway: 0 }],
  "still, no reveal": [{ sway: 0 }, true],
  "from the left": [{ turn: -1, perspective: 0, sway: 0 }],
  "from the right": [{ turn: 1, perspective: 0, sway: 0 }],
  "from above": [{ tilt: -0.7, sway: 0 }],
};

/** The start of a line that is too long for a tile, up to a word's end. */
const LONGEST = 16;
function short(entry) {
  const text = textOf(entry).split("\n")[0], cut = text.length <= LONGEST ? text : text.slice(0, LONGEST + 1).replace(/\s+\S*$/, "").slice(0, LONGEST);
  return isObj(entry) ? { ...entry, text: cut } : cut;
}

/** What a tile of the value at `path` shows of a config: → the config of a small banner. */
function sampler(path, ctx) {
  const line = /^taglines\.(\d+)/.exec(path)?.[1];
  return (c) => {
    const lines = built(c).taglines, own = c.taglines[line];
    const taglines = [short(own && textOf(own).trim() ? own : lines[0] ?? "text")], base = { ...c, taglines, size: SMALL };
    delete base.reveal;
    const still = { ...base, reveal: { preset: NONE } }, flat = { ...still, size: LOW, field: { preset: NONE } };
    const letters = (own) => ({ ...flat, tagline: { fill: 0.9, maxHeight: 0.8, ...own } });
    const unmoved = (config, alpha) => ({ ...config, field: { ...config.field, ...(config.field.preset !== NONE && { fps: 0, stillAt: undefined, ...(alpha && { alpha }) }) } });
    if (path === "field.preset") return unmoved({ ...still, taglines: c.field.preset === NONE ? taglines : [], tagline: {} }, { lo: 0.45, hi: 1 });
    if (path === "palette") return unmoved(still, { lo: 0.45, hi: 1 });
    if (path === "tagline.font") return letters({ font: c.tagline.font });
    if (path.startsWith("tagline.depth")) return letters({ font: c.tagline.font, depth: c.tagline.depth });
    if (path.startsWith("reveal.exit")) return { ...letters({ font: c.tagline.font }), reveal: { preset: NONE, seconds: 0.5, hold: 2.5, exit: c.reveal.exit } };
    if (path.startsWith("reveal")) return { ...letters({ font: c.tagline.font }), reveal: { ...c.reveal, hold: 1.4, exit: undefined } };
    return path.startsWith("field") ? still : unmoved(still);
  };
}

const TIMES = [0.25, 0.5, 0.75, 1.25, 1.5, 2, 3, 4], ROUND = [1, 2, 5, 10, 20, 50, 100];
/** Values a number could have, its own among them: from its least to its most, or around its own where these are not told. */
export function sweep(value, { step, min = -Infinity, max = Infinity, integer }) {
  const counted = integer && Math.abs(value) < MOST && !Number.isFinite(max), from = Number.isFinite(min) ? min : 0;
  const [least, most] = counted ? [from, from + MOST - 1] : [min, max];
  const by = Number.isFinite(most - least) && ROUND.map((n) => (integer ? 1 : 0.1 ** Math.ceil(-Math.log10(step))) * n).find((n) => (most - least) / n < MOST);
  const all = by ? Array.from({ length: MOST + 1 }, (_, i) => (Math.ceil(least / by - 1e-9) + i) * by)
    : TIMES.map((f) => Math.round((f * value) / step) * step);
  return [...new Set([value, ...all.map((v) => +v.toFixed(4))])].filter((v) => v === value || (v >= least && v <= most)).sort((a, b) => a - b);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * → { size, tiles: [{ name, config, now, pick }] }, or null where a picture would tell
 * nothing. config = of its small banner; now = it is what the config has;
 * pick(config) makes it that; opens = the path of a key it adds. `path` = of a value, or of a block with a "+" after it.
 */
export function shelfOf(path, knob, config, ctx) {
  const { presets } = ctx;
  const shelf = (key, size, choices) => {
    const small = sampler(key, ctx);
    return { size, tiles: choices.map(({ name, now = false, pick, opens }) => {
      const c = structuredClone(config);
      pick(c);
      return { name, now, pick, opens, config: small(c) };
    }) };
  };
  const sizeFor = (key) => (/^(reveal|tagline\.(font|depth\.size)$)/.test(key) ? LOW : SMALL);

  if (path.endsWith("+")) return shelf("tagline", SMALL, missing(config, path.slice(0, -1), ctx).map(({ path: to, key, start }) => ({ name: key, opens: to, pick: (c) => choose(c, to, structuredClone(start), ctx) })));
  if (!knob || knob.kind === "text" || path.startsWith("size.")) return null;
  const now = path === "palette" ? config.palette ?? config.accent : at(config, path);
  if (path === "tagline.depth.size") {
    const { size, ...view } = config.tagline.depth, usual = presets.defaults.tagline.depth;
    return shelf(path, LOW, Object.entries(DEPTHS).map(([name, look]) => {
      if (!look) return { name, now: !size, pick: (c) => choose(c, path, 0, ctx) };
      const [own, alone] = look, { size: _, ...rest } = { ...usual, ...own };
      const calm = config.reveal.preset === NONE && config.reveal.exit.preset === NONE;
      return { name, now: size > 0 && same(rest, view) && (own.sway !== 0 || own.turn || own.tilt || calm === !!alone), pick: (c) => {
        c.tagline.depth = { size: size || DEEP, ...rest };
        if (alone) choose(c, "reveal.preset", NONE, ctx);
      } };
    }));
  }
  const values = knob.kind === "number" ? sweep(now, knob)
    : knob.kind === "colour" ? Object.values(presets.palettes).map((p) => p.accent)
      : valuesOf(knob, presets);
  return shelf(path, sizeFor(path), values.map((value) => ({ name: String(value), now: value === now, pick: (c) => choose(c, path, value, ctx) })));
}
