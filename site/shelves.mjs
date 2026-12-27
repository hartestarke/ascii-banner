// What stands on the shelf beside the config: for the value that is picked, or for
// the keys a block could still have, everything it can be, each on the banner as it is.
import { at, built, isObj, lineIn, linesOf, put, textOf } from "./config.mjs";
import { SCENES, choose, missing, valuesOf } from "./knobs.mjs";

const SMALL = { width: 384, height: 108 }, LOW = { width: 420, height: 90 }, WHOLE = { width: 420, height: 210 }; // px, a tile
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

const isDepth = (path) => path === "tagline.depth.size" || /^taglines.*\.depth$/.test(path);

/** Widths and heights in px, with what the last is for. */
const SIZES = [[880, 240], [880, 160], [880, 120], [880, 320], [640, 160], [1280, 320], [1280, 640, "social preview"]];

/** The start of a line that is too long for a tile, up to a word's end. */
const LONGEST = 16;
function short(entry) {
  const text = textOf(entry).split("\n")[0], cut = text.length <= LONGEST ? text : text.slice(0, LONGEST + 1).replace(/\s+\S*$/, "").slice(0, LONGEST);
  return isObj(entry) ? { ...entry, text: cut } : cut;
}

/** What a tile of the value at `path` shows of a config: → the config of a small banner. */
function sampler(path, ctx) {
  const line = lineIn(path);
  return (c) => {
    if (path.startsWith("size")) return { ...built(c), field: { ...c.field, ...(c.field.preset !== NONE && { fps: 0, stillAt: undefined }) }, reveal: { preset: NONE } };
    const own = line && at(c, line), first = built(c).taglines[0] ?? "text";
    const taglines = [short(own && textOf(own)?.trim() ? own : linesOf(first)[0])], base = { ...c, taglines, size: SMALL };
    delete base.reveal;
    const still = { ...base, reveal: { preset: NONE } }, flat = { ...still, size: LOW, field: { preset: NONE } };
    const letters = (own) => ({ ...flat, tagline: { fill: 0.9, maxHeight: 0.8, ...own } });
    const unmoved = (config, alpha) => ({ ...config, field: { ...config.field, ...(config.field.preset !== NONE && { fps: 0, stillAt: undefined, ...(alpha && { alpha }) }) } });
    if (path === "field.preset") return unmoved({ ...still, taglines: c.field.preset === NONE ? taglines : [], tagline: {} }, { lo: 0.45, hi: 1 });
    if (path === "palette") return unmoved(still, { lo: 0.45, hi: 1 });
    if (path === "tagline.font") return letters({ font: c.tagline.font });
    if (path.startsWith("tagline.depth") || isDepth(path)) return letters({ font: c.tagline.font, depth: c.tagline.depth });
    if (path.startsWith("reveal.exit")) return { ...letters({ font: c.tagline.font }), reveal: { preset: NONE, seconds: 0.5, hold: 2.5, exit: c.reveal.exit } };
    if (path.startsWith("reveal")) return { ...letters({ font: c.tagline.font }), reveal: { ...c.reveal, hold: 1.4, exit: undefined } };
    return path.startsWith("field") ? still : unmoved(still);
  };
}

const TIMES = [0.25, 0.5, 0.75, 1.25, 1.5, 2, 3, 4], ROUND = [1, 2, 5, 10, 20, 50, 100];
/** Values a number could have, its own among them: from its least to its most, or around its own where these are not told. */
export function sweep(value, { step, min = -Infinity, max = Infinity, most: end = Infinity, integer }) {
  const counted = integer && Math.abs(value) < MOST && !Number.isFinite(max), from = Number.isFinite(min) ? min : 0;
  const [least, most] = counted ? [from, from + MOST - 1] : [min, max];
  const by = Number.isFinite(most - least) && ROUND.map((n) => (integer ? 1 : 0.1 ** Math.ceil(-Math.log10(step))) * n).find((n) => (most - least) / n < MOST);
  const all = by ? Array.from({ length: MOST + 1 }, (_, i) => (Math.ceil(least / by - 1e-9) + i) * by)
    : TIMES.map((f) => Math.round((f * value) / step) * step);
  return [...new Set([value, ...all.map((v) => +v.toFixed(4))])].filter((v) => v === value || (v >= least && v <= Math.min(most, end))).sort((a, b) => a - b);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * → { size, tiles: [{ name, config, now, pick }] }, or null where a picture would tell
 * nothing. config = of its small banner; now = it is what the config has;
 * pick(config) makes it that; opens = the path of a key it adds. `path` = of a value, or of a block with a "+" after it.
 */
export function shelfOf(path, knob, config, ctx) {
  const { presets, moving } = ctx;
  const shelf = (key, size, choices) => {
    const small = sampler(key, ctx);
    return { size, tiles: choices.map(({ name, now = false, pick, opens }) => {
      const c = structuredClone(config);
      pick(c);
      return { name, now, pick, opens, config: small(c) };
    }) };
  };
  const sizeFor = (key) => (/^(reveal|tagline\.font$)/.test(key) ? LOW : SMALL);

  if (path.endsWith("+")) return shelf(lineIn(path) ?? "tagline", SMALL, missing(config, path.slice(0, -1), ctx).map(({ path: to, key, start }) => ({ name: key, opens: to, pick: (c) => choose(c, to, structuredClone(start), ctx) })));
  if (!knob || knob.kind === "text") return null;
  const now = path === "palette" ? config.palette ?? config.accent : at(config, path);
  if (path.startsWith("size.")) {
    const { width, height } = config.size, usual = SIZES.some(([w, h]) => w === width && h === height);
    return shelf(path, WHOLE, [...(usual ? [] : [[width, height]]), ...SIZES].map(([w, h, what]) =>
      ({ name: [`${w} x ${h}`, ...(what ? [what] : [])].join(", "), now: w === width && h === height, pick(c) { c.size = { width: w, height: h }; } })));
  }
  if (isDepth(path)) {
    const usual = presets.defaults.tagline.depth, view = { ...config.tagline.depth, size: 0 }, calm = config.reveal.preset === NONE && config.reveal.exit.preset === NONE;
    const alike = Object.entries(DEPTHS).filter(([, look]) => look && now && same({ ...usual, ...look[0], size: 0 }, view)); // "still" and "still, no reveal" are, but for what moves besides
    const [is] = (alike.length > 1 ? alike.filter(([, [, alone]]) => calm === !!alone) : alike).map(([name]) => name);
    return shelf(path, LOW, Object.entries(DEPTHS).map(([name, look]) => {
      if (!look) return { name, now: !now, pick: (c) => choose(c, path, 0, ctx) };
      const [own, alone] = look;
      return { name, now: name === is, pick(c) {
        choose(c, path, now || DEEP, ctx);
        Object.assign(c.tagline.depth, usual, own, { size: c.tagline.depth.size });
        if (alone) choose(c, "reveal.preset", NONE, ctx);
        else if (DEPTHS[is]?.[1] && moving) c.reveal = structuredClone(moving); // it went with the look that is left
      } };
    }));
  }
  const values = knob.kind === "number" ? sweep(now, knob)
    : knob.kind === "colour" ? Object.values(presets.palettes).map((p) => p.accent)
      : valuesOf(knob, presets);
  return shelf(path, sizeFor(path), values.map((value) => ({ name: String(value), now: value === now, pick: (c) => choose(c, path, value, ctx) })));
}
