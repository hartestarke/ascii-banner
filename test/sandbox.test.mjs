// The page on the web, as far as it runs without a browser: the config it prints is
// the config it builds, every key and every tile it offers builds, and a config from a
// stranger's link brings nothing but values.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULTS, resolveConfig } from "../src/config.mjs";
import { buildBanner } from "../src/index.mjs";
import { listAll } from "../src/presets.mjs";
import { at, below, built, drop, lineIn, linesOf, pack, put, unpack } from "../site/config.mjs";
import { KINDS, MANY, ROOT, START, choose, complete, known, mend, missing, print, remember, shuffled, smaller, sourceOf, stepOf, valuesOf, wrongWith } from "../site/knobs.mjs";
import { shelfOf, sweep } from "../site/shelves.mjs";

const ctx = { presets: JSON.parse(JSON.stringify(listAll())) }; // as it comes from the worker, without functions
const start = () => complete(structuredClone(START), ctx);
const buttons = (config, what) => print(config, ctx).flatMap(({ parts }) => parts).filter((p) => p[what] !== undefined).map((p) => p[what]);
const values = (config) => print(config, ctx).flatMap(({ parts }) => parts).filter((p) => p.path !== undefined);
const read = async (source) => (await import(`data:text/javascript,${encodeURIComponent(source)}`)).default;
/** A banner of the config in a size that builds fast. */
const buildSmall = (config) => buildBanner({ ...config, size: { width: 384, height: 108 } });
/** The config with every key of its blocks, as far as they go together. */
function crowded(config = start()) {
  for (let next; (next = buttons(config, "add").flatMap((path) => missing(config, path, ctx)).find(({ key }) => !["dither", "ramp"].includes(key)));) choose(config, next.path, next.start, ctx);
  return config;
}

test("what the panel prints is the config, whatever is in it", async () => {
  for (const config of [start(), crowded(), choose(start(), "field.preset", "solid", ctx), choose(start(), "field.preset", "waves", ctx), { ...start(), taglines: ['"quoted"\n\\', { text: "b", font: "plain" }] }, { ...start(), taglines: [["a", { text: "b", font: "plain" }, "c"], "d"] }]) {
    assert.deepEqual(await read(sourceOf(print(config, ctx))), config);
    assert.deepEqual(unpack(pack(config)), config);
  }
});

test("every key of the tool's config is on the panel, but those a page has no use for", () => {
  const here = (block, path = "") => block.rows.flatMap((row) => Object.entries(row)).flatMap(([key, knob]) => (knob.kind === "block" ? here(knob, `${path}${key}.`) : [`${path}${key}`]));
  const there = (o, path = "") => Object.entries(o).flatMap(([key, v]) => (v !== null && typeof v === "object" && !Array.isArray(v) && key !== "options" ? there(v, `${path}${key}.`) : [`${path}${key}`]));
  const keys = here(ROOT), left = there(DEFAULTS).filter((path) => !keys.includes(path));
  assert.deepEqual(left, ["accent", "tagline.shadowGlyphs", "tagline.width", "tagline.height", "field.sample", "font.file", "font.advance", "font.blockHeight", "budget.maxBytes", "data", "cards", "plugins"]);
  assert.deepEqual(keys.filter((path) => !there(DEFAULTS).includes(path)), []);
});

test("every key that is offered builds, and goes again without a trace", async () => {
  const config = start(), all = buttons(config, "add").flatMap((path) => missing(config, path, ctx));
  assert.ok(all.length > 30);
  for (const { path, start: value, key } of all) {
    const c = choose(start(), path, structuredClone(value), ctx);
    if (key === "dither") c.field.cells = "ramp"; // which the shape cells of the start have no use for
    if (key === "layout") c.tagline.font = "slant";
    await (key === "size" ? buildBanner(c) : buildSmall(c));
    assert.ok(buttons(c, "drop").includes(path), path);
    drop(c, path);
    if (key === "dither") drop(c, "field.cells");
    assert.deepEqual(complete(c, ctx), { ...start(), tagline: c.tagline }, path);
  }
});

test("everything on the shelves can be picked and builds", async () => {
  const config = start(), without = new Set();
  let tiles = 0;
  for (const path of [...values(config).map((p) => p.path), ...buttons(config, "add").map((p) => `${p}+`)]) {
    const shelf = shelfOf(path, values(config).find((p) => p.path === path)?.knob, config, ctx);
    if (!shelf) { without.add(path); continue; }
    const now = shelf.tiles.filter((t) => t.now);
    assert.equal(now.length, path.endsWith("+") ? 0 : 1, `${path}: ${now.length} are what the config has`);
    const seen = new Set();
    for (const { name, config: small, pick } of shelf.tiles) {
      tiles++;
      const c = structuredClone(config);
      pick(c);
      resolveConfigOr(c, path, name);
      // Pictures that differ in the name alone are not drawn twice.
      const key = JSON.stringify(small);
      if (!seen.has(key) && seen.add(key) && /^(tagline\.depth|reveal\.exit\.preset|palette|field\+|tagline\+)/.test(path)) await buildBanner(JSON.parse(key)).catch((e) => assert.match(e.message, /"shape"|fonts, and/, `${path} ${name}`));
    }
  }
  assert.ok(tiles > 250);
  assert.deepEqual([...without], ["taglines.0"]);
});
/** What cannot be is said of the key that was picked, so that the shelf can leave it out. */
function resolveConfigOr(c, path, name) {
  try {
    resolveConfig(c);
  } catch (e) {
    assert.match(e.message, /reveal\.options\.lanes|field\.dither|taglines\[0\]\.layout/, `${path} ${name}`);
  }
}

test("letters in 3D that stand still are one pick", async () => {
  const config = start(), tile = (name) => shelfOf("tagline.depth.size", { kind: "number" }, config, ctx).tiles.find((t) => t.name === name);
  tile("still, no reveal").pick(config);
  config.field = { preset: "none" };
  assert.doesNotMatch((await buildBanner(config)).svg, /@keyframes|animation/);
  assert.ok(tile("still, no reveal").now && !tile("still").now);
  choose(config, "tagline.depth.size", 0, ctx);
  assert.deepEqual(config.tagline.depth, { size: 0 });
});

test("a pick makes room for itself", async () => {
  const c = start();
  choose(c, "tagline.rows", 12, ctx);
  choose(c, "tagline.font", "slant", ctx);
  assert.equal(c.tagline.rows, undefined, "rows are for outline fonts");
  choose(c, "tagline.depth.size", 3, ctx);
  const failed = () => { try { resolveConfig(c); return ""; } catch (e) { return e.message; } };
  const { message } = await assert.rejects(buildBanner(c)).then(() => buildBanner(c)).catch((e) => e);
  const out = mend(c, message, "tagline.font", ctx);
  assert.equal(out.path, "tagline.depth", "letters of thin strokes have no sides");
  out.without(c);
  await buildBanner(c);
  choose(c, "tagline.depth.size", 3, ctx);
  choose(c, "tagline.font", "plain", ctx);
  assert.deepEqual(c.tagline.depth, { size: 0 });
  choose(c, "field.dither", 4, ctx);
  choose(c, "field.cells", "shape", ctx);
  const { path, without } = mend(c, failed(), "field.cells", ctx);
  assert.equal(path, "field.dither");
  without(c);
  without(c);
  assert.equal(failed(), "", "it can be said twice");
  assert.equal(mend(c, "field.preset: no", "field.cells", ctx), null, "what is always there stays");

  choose(c, "field.fps", 5, ctx);
  choose(c, "field.preset", "eye", ctx);
  assert.deepEqual([c.field.cells, c.field.fps, c.tagline.x], ["shape", 5, 0], "one's own fps, and the text beside the scene");
  choose(c, "field.preset", "helix", ctx);
  assert.deepEqual([c.field.fontSize, c.field.fps, c.tagline.x], [undefined, 5, 0.5]);
});

test("a value is typed, and goes up and down", () => {
  const { number, name, palette, colour, text } = KINDS, knob = { step: 0.05, min: 0, max: 1 };
  assert.deepEqual(["0,5", " .25 ", "", "x", "1e999"].map((t) => number.read(t, {})), [0.5, 0.25, undefined, undefined, undefined]);
  assert.deepEqual([number.step(0.3, 1, knob), number.step(0.98, 1, knob), number.step(0.3, 1, knob, null, 0.1), number.step(3, -9, { step: 1, integer: true, min: 0 }), number.step(8, 1, { step: 1, integer: true }, null, 0.1)], [0.35, 1, 0.305, 0, 9]);
  const rows = { kind: "number", step: 1, min: 3, max: 24, integer: true }, most = { kind: "number", step: 0.1, min: 0, most: 60 }, speed = { kind: "number", step: 1, most: 100, integer: true };
  assert.deepEqual([number.read("2", rows), number.read("5.5", rows), number.read("24", rows), number.read("61", most), number.step(59.9, 5, most), number.read("-7", speed), number.read("-101", speed)], [undefined, undefined, 24, undefined, 60, -7, undefined]);
  assert.deepEqual([wrongWith("tagline.rows", "99", rows, ctx.presets), wrongWith("a", " ", most, ctx.presets), wrongWith("b", "x", speed, ctx.presets)], ["tagline.rows: must be a whole number from 3 to 24, got 99", "a: must be a number from 0 to 60, got nothing", "b: must be a whole number between -100 and 100, got x"]);
  const fonts = { kind: "name", values: "fonts" };
  assert.deepEqual([name.read(" Sans", fonts, ctx.presets), name.read("san", fonts, ctx.presets), name.read("false", { values: [true, false] }), name.read(". : #", { values: "glyphSets", free: true }, ctx.presets)], ["sans", undefined, false, ". : #"]);
  assert.equal(name.step(valuesOf(fonts, ctx.presets).at(-1), 1, fonts, ctx.presets), valuesOf(fonts, ctx.presets)[0]);
  assert.deepEqual([palette.read("#f60", { kind: "palette" }, ctx.presets), palette.read("Neon", { kind: "palette" }, ctx.presets), palette.read("ff660", { kind: "palette" }, ctx.presets)], ["#FF6600", "neon", undefined]);
  assert.equal(colour.step("#FF0000", 12), "#00FF00");
  assert.equal(text.read(text.write("two\nlines")), "two\nlines");
  assert.deepEqual([0.036, 2.4, 0.85, 7.5, 230, 0].map((v) => stepOf(v)), [0.002, 0.2, 0.05, 0.5, 20, 0.05]);
  assert.deepEqual([stepOf(3, true), stepOf(230, true)], [1, 20]);
  assert.deepEqual(sweep(0.5, { step: 0.05, min: 0, max: 1 }), [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]);
  assert.deepEqual(sweep(-0.4, { step: 0.02 }).filter((v) => v > 0), []);
});

test("a line gets a look of its own and loses it", () => {
  const c = start();
  put(c, "taglines.0.font", "plain");
  assert.deepEqual(c.taglines, [{ text: "your project", font: "plain" }]);
  drop(c, "taglines.0.font");
  assert.deepEqual(c.taglines, ["your project"]);
  c.taglines.push("  ");
  assert.deepEqual(built(c).taglines, ["your project"], "a line nobody has written yet is not built");
  assert.equal(at(c, "taglines.1"), "  ");
});

test("a small line stands under the name", async () => {
  const c = start(), under = below(c, "taglines.0", { font: "plain" });
  assert.equal(under, "taglines.0.1.text");
  assert.deepEqual(built(c).taglines, ["your project"], "not before it is written");
  put(c, under, "a line about it");
  assert.deepEqual(c.taglines, [["your project", { text: "a line about it", font: "plain" }]]);
  assert.match((await buildBanner(c)).svg, /a line about it/);
  put(c, below(c, "taglines.0.0", {}), "between");
  put(c, "taglines.0.0.depth", 3);
  assert.deepEqual(c.taglines[0].map((l) => l.text), ["your project", "between", "a line about it"]);
  assert.deepEqual([...values(c).map((p) => p.path).filter(lineIn), ...buttons(c, "below"), ...buttons(c, "drop").filter(lineIn)],
    ["taglines.0.0.text", "taglines.0.0.depth", "taglines.0.1.text", "taglines.0.2.text", "taglines.0.2.font", "taglines.0.2", "taglines.0.0.depth", "taglines.0.0", "taglines.0.1", "taglines.0.2.font", "taglines.0.2"]);
  assert.deepEqual(known(unpack(pack(c)), ctx).taglines, c.taglines);
  put(c, below(c, "taglines.0.2", smaller(c, ctx)), "small");
  assert.deepEqual(c.taglines[0].at(-1), { text: "small", rows: 4 });
  choose(c, "tagline.font", "block", ctx);
  assert.deepEqual([c.taglines[0].at(-1), smaller(c, ctx)], [{ text: "small", font: "plain" }, { font: "plain" }], "and in a font without rows");
  for (const path of ["taglines.0.1", "taglines.0.0.depth", "taglines.0.1", "taglines.0.1"]) drop(c, path);
  assert.deepEqual(c.taglines, ["your project"], "one line is no list");
  assert.deepEqual([missing(c, "taglines.0", ctx).some(({ key }) => key === "depth"), missing({ ...c, taglines: [["a", { text: "b", font: "plain" }]] }, "taglines.0.1", ctx).some(({ key }) => key === "depth")], [true, false], "plain text has no sides");
});

test("a line of its own depth has the same looks", async () => {
  const c = start(), shelf = () => shelfOf("taglines.0.depth", { kind: "number" }, c, ctx).tiles;
  choose(c, "taglines.0.depth", 3, ctx);
  assert.deepEqual([c.tagline.depth.size, c.tagline.depth.sway], [0, 0.6], "how it stands is said for all letters");
  assert.equal(shelf().find((t) => t.now).name, "sways");
  shelf().find((t) => t.name === "from the left").pick(c);
  assert.deepEqual([c.taglines[0].depth, c.tagline.depth.size, c.tagline.depth.turn], [3, 0, -1]);
  assert.equal(shelf().find((t) => t.now).name, "from the left");
  await buildSmall(c);
  drop(c, "taglines.0.depth");
  assert.deepEqual(complete(c, ctx).tagline.depth, { size: 0 });
});

test("a look that moves again brings back the reveal the still one took", () => {
  const c = start(), own = { ...ctx, moving: structuredClone(c.reveal) }, pick = (name) => shelfOf("tagline.depth.size", { kind: "number" }, c, own).tiles.find((t) => t.name === name).pick(c);
  pick("still, no reveal");
  assert.equal(c.reveal.preset, "none");
  pick("sways");
  assert.deepEqual(c.reveal, own.moving);
  choose(c, "reveal.preset", "none", own);
  choose(c, "tagline.depth.size", 0, own);
  pick("still");
  assert.equal(c.reveal.preset, "none", "but not one that was taken out by itself");
});

test("a preset comes back as it was tuned, and the text to where it stood", () => {
  let own = { ...ctx, tuned: {} };
  const c = start(), { options } = c.field, pick = (path, value) => { own = { ...ctx, tuned: remember(c, own.tuned) }; choose(c, path, value, own); };
  pick("field.options.size", 0.08);
  pick("tagline.fill", 0.7);
  pick("field.preset", "eye");
  assert.deepEqual([c.tagline.fill, c.tagline.x], [0.5, 0]);
  const before = JSON.stringify(own.tuned);
  pick("field.preset", "honeycomb");
  assert.notEqual(JSON.stringify(own.tuned), before);
  assert.equal(before.includes("eye"), false, "what an edit was made with does not change");
  assert.deepEqual([c.field.options, c.tagline.fill, c.tagline.x], [{ ...options, size: 0.08 }, 0.7, 0.5]);
  pick("reveal.options.lanes", 5);
  pick("reveal.preset", "wipe");
  assert.deepEqual(c.reveal.options, ctx.presets.reveals.wipe.options);
  pick("reveal.preset", "decrypt");
  assert.equal(c.reveal.options.lanes, 5);
});

test("larger cells take their rows with them", () => {
  const c = choose(start(), "field.preset", "eye", ctx), sizes = [];
  for (const size of [8.5, 14, 7, 5]) { choose(c, "field.fontSize", size, ctx); resolveConfig(c); sizes.push(c.field.rowPitch); }
  assert.deepEqual(sizes, [10, 16.4, 8.2, 5.6]);
});

test("a banner's size is picked from the common ones", async () => {
  const c = start();
  choose(c, "size", { width: 700, height: 200 }, ctx);
  const { tiles } = shelfOf("size.width", { kind: "number" }, c, ctx);
  assert.deepEqual([tiles[0].name, tiles[0].now, tiles.at(-1).name], ["700 x 200", true, "1280 x 640, social preview"]);
  tiles.at(-1).pick(c);
  assert.deepEqual(c.size, { width: 1280, height: 640 });
  assert.equal((await buildBanner(tiles[1].config)).stats.size, "880x240");
});

test("nothing of one's own is lost on the way through a link", () => {
  for (const [path, kind] of [["field", "fields"], ["tagline.field", "fields"], ["reveal", "reveals"], ["reveal.exit", "exits"]]) {
    for (const [preset, { options, takes }] of Object.entries(ctx.presets[kind])) {
      const c = start();
      if (path === "tagline.field") c.tagline.field = { preset: "fire" };
      choose(c, `${path}.preset`, preset, ctx);
      for (const [key, d] of Object.entries(options)) {
        const other = takes[key]?.oneOf?.findLast((v) => v !== d) ?? (typeof d === "number" ? KINDS.number.step(d, 1, values(c).find((p) => p.path === `${path}.options.${key}`).knob) : null);
        if (other !== null) choose(c, `${path}.options.${key}`, other, ctx);
      }
      assert.deepEqual(known(unpack(pack(c)), ctx), c, `${path} ${preset}`);
    }
  }
  const c = crowded();
  assert.deepEqual(known(c, ctx), c);
  c.taglines = Array(MANY).fill("x");
  assert.deepEqual([known(c, ctx).taglines.length, buttons(c, "more").includes("taglines")], [MANY, false], "no more than come back");
});

test("a line that is gone has no keys", () => {
  for (const [taglines, path] of [[["a"], "taglines.1"], [[["a", "b"]], "taglines.0"], [["ab"], "taglines.0.1"], [["a"], "taglines.0.0.1"]]) assert.deepEqual(missing({ ...start(), taglines }, path, ctx), [], path);
});

test("a stranger's numbers stay within what a browser bears", () => {
  const c = known({ size: { width: 1e9, height: 5 }, taglines: ["x".repeat(5000), ...Array(500).fill("y"), Array(500).fill("z")], field: { preset: "waves", fps: 1e9, fontSize: 0.001, loopSeconds: "9", options: { drive: 1e12, waves: [{ fx: 1e99, fy: "a", k: 1 }, 5] } },
    tagline: { font: "toString", rows: 1e6 }, reveal: { preset: "scramble", options: { noiseFrames: 99999, burst: -4, lead: NaN } } }, ctx);
  assert.deepEqual(c.size, { width: 2000, height: 40 });
  assert.ok(c.taglines.length <= 24 && c.taglines[0].length === 400 && c.taglines.every((t) => linesOf(t).length <= 24));
  assert.deepEqual([c.field.fps, c.field.fontSize, c.field.loopSeconds, c.tagline.font, c.tagline.rows], [30, 4, undefined, "sans", 24]);
  assert.deepEqual([c.field.options.drive, c.field.options.waves], [48, [{ fx: 100, fy: 0.55, k: 1 }, { fx: -0.35, fy: 0.95, k: -1 }]]);
  assert.deepEqual([c.reveal.options.noiseFrames, c.reveal.options.burst, c.reveal.options.lead], [120, 0, 16]);
});

test("of a stranger's config only values come through", async () => {
  const evil = '"><img src=x onerror=alert(1)>]]><script>alert(1)</script>';
  const c = known({ taglines: [evil, 7, { text: evil, font: "plain", onload: evil }], palette: "constructor", accent: evil, plugins: [{ name: "x" }], cards: [{ user: "x" }], data: "/etc/passwd", font: { file: "/etc/passwd" },
    tagline: { font: "sans", depth: { size: { a: 1 } }, gradient: [evil, {}] }, field: { preset: "helix", sample: "x", options: { turns: 3, evil, __proto__: { polluted: 1 } } }, reveal: { preset: "typewriter", exit: 5 } }, ctx);
  assert.deepEqual(Object.keys(c).sort(), ["field", "palette", "reveal", "tagline", "taglines"]);
  assert.deepEqual(c.taglines, [evil, { text: evil, font: "plain" }]);
  assert.equal(c.palette, START.palette);
  assert.equal(c.tagline.gradient, undefined);
  assert.deepEqual([c.field.options.turns, c.field.options.evil, c.field.sample, {}.polluted], [3, undefined, undefined, undefined]);
  const tags = [...(await buildSmall(c)).svg.matchAll(/<(\w+)((?:\s+[\w:-]+="[^"<]*")*)\s*\/?>/g)];
  assert.ok(tags.length > 50);
  assert.deepEqual([...new Set(tags.map(([, name]) => name))].filter((name) => !["svg", "title", "style", "defs", "linearGradient", "stop", "mask", "rect", "g", "text", "tspan", "a", "clipPath"].includes(name)), []);
  assert.deepEqual(tags.filter(([, , attributes]) => /\son\w+=/.test(attributes.replace(/"[^"]*"/g, '""'))).map(([, name]) => name), []);
  for (const other of [null, [], "x", 5]) assert.equal(known(other, ctx), null);
  for (const text of ["", "%%%", "bm90IGpzb24", pack([1])]) assert.equal(unpack(text), null);
  assert.deepEqual(known({}, ctx), start());
});

test("a banner at random builds", async () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0, c = start(); i < 20; i++) await buildSmall(c = shuffled(c, ctx, random));
});
