// Plugins: entries of every kind by name, what is said of wrong ones, and what
// becomes of errors in their code.
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ConfigError, PluginError, assetPaths, resolveConfig } from "../src/config.mjs";
import { FIELD_PRESETS } from "../src/fields/index.mjs";
import { packagePath } from "../src/fonts.mjs";
import { buildBanner } from "../src/index.mjs";
import { PALETTES } from "../src/palettes.mjs";
import { registryOf } from "../src/registry.mjs";
import { REVEAL_PRESETS } from "../src/reveals/index.mjs";
import { EXIT_PRESETS } from "../src/exits/index.mjs";
import * as wholeModule from "../docs/examples/plugins/pulse.mjs";

const SHORT = { fps: 2, loopSeconds: 2, stillAt: 1 };
const QUICK = { seconds: 0.5, hold: 1 };
const build = (config, options) => buildBanner({ taglines: ["ab", "cd"], ...config, field: { ...SHORT, ...config.field }, reveal: { ...QUICK, ...config.reveal } }, options);

const field = {
  defaults: { x: null, y: null, bars: 3, colour: null },
  inside: { bars: 9 },
  ramp: "beads",
  bands: 2,
  validate(o, v) {
    v.spot();
    v.posInt("bars");
    v.check(o.colour === null || typeof o.colour === "string", "colour", "must be a string");
  },
  place: (text, lib) => lib.beside(0.7)(text),
  focus: (g, o) => ({ x: o.x * g.W, y: o.y * g.H, radius: 10 }),
  make: (g, o, cfg, { TAU, space }) => {
    const sp = space(g);
    return (col, row, f) => 0.5 + 0.5 * Math.sin(TAU * (o.bars * sp.x(col) + f / g.NF));
  },
};
const reveal = {
  defaults: { late: 0 },
  validate: (o, v) => v.unit("late"),
  render({ lib, o, figs, layout: { SLOT_T, TDUR }, H, pct, wrap, textRows, knockRows, delays, cfg }) {
    if (!figs.length) return lib.EMPTY;
    const at = cfg.reveal.seconds * (0.5 + o.late / 2), hidden = lib.offCanvas(H);
    const group = (p, body) => wrap(p, `<g class="x-pop x-pop-d${p}">${body}</g>`);
    return {
      ...lib.EMPTY,
      css: `\n.x-pop{${hidden}}${lib.animate("x-pop", TDUR)}` +
        lib.keyframes("x-pop", [["0", hidden], [pct(at), "transform:none"], [pct(SLOT_T), hidden], ["100", hidden]]) + delays("x-pop-d"),
      overlay: figs.map((_, p) => group(p, textRows(p))).join(""),
      knockout: figs.map((_, p) => group(p, knockRows(p))).join(""),
      reducedMotionCss: { stop: [".x-pop"], settle: ".x-pop-d0{transform:none}" },
    };
  },
};
const exit = {
  defaults: {},
  render(ctx) {
    const { lib, figs, exitTicks: N, exitSeconds } = ctx;
    const pieces = figs.map((_, p) => lib.inked(ctx, p).map((cell) => ({ ...cell, from: 0, to: 1 + (cell.c % N) })));
    return { ...lib.cellFrames(ctx, pieces, "x-comb"), stop: ["[class^=x-comb]"], extraGlyphs: "", knockOut: exitSeconds };
  },
};
const palette = { accent: "#112233", letters: ["#112233", "#445566"], field: ["#778899", "#aabbcc"], inside: ["#010203", "#040506", "#070809"] };
const file = packagePath("fonts/figlet/small.flf"), ttf = packagePath("fonts/outline/sans.ttf");
const kit = {
  name: "kit",
  fields: { bars: field }, reveals: { pop: reveal }, exits: { comb: exit },
  glyphSets: { beads: ". o O @" },
  fonts: { tiny: { file }, wide: { file: pathToFileURL(ttf), rows: 5, ink: "solid", shadow: "line" } },
  palettes: { slate: palette },
};
const plugins = [kit];

test("a plugin's entries are named like the bundled ones, alone and together", async () => {
  const uses = {
    field: { field: { preset: "bars" } },
    inside: { tagline: { field: { preset: "bars", fps: 2, loopSeconds: 2 } }, field: { preset: "stars" } },
    glyphs: { field: { ramp: "beads", preset: "waves" }, reveal: { preset: "decrypt", pool: "beads" } },
    reveal: { reveal: { preset: "pop", options: { late: 1 } } },
    exit: { reveal: { exit: { preset: "comb", seconds: 0.5 } } },
    font: { tagline: { font: "tiny" } },
    outline: { tagline: { font: "wide" } },
    lines: { taglines: [[{ text: "ab", font: "wide" }, { text: "cd", font: "tiny" }]] },
    palette: { palette: "slate" },
    focus: { field: { preset: "bars" }, reveal: { preset: "infall" } },
    all: { palette: "slate", tagline: { font: "wide", x: 0 }, field: { preset: "bars" }, reveal: { preset: "pop", exit: { preset: "comb", seconds: 0.5 } } },
  };
  for (const [name, config] of Object.entries(uses)) {
    const { svg, warnings } = await build({ plugins, ...config });
    assert.deepEqual(warnings, [], name);
    assert.doesNotMatch(svg, /NaN|undefined/, name);
    assert.equal(svg, (await build({ plugins, ...config })).svg, `${name}: the same again`);
  }
});

test("a plugin that is a copy of a bundled preset draws what that draws", async () => {
  const copies = [{ name: "copies", fields: { water: FIELD_PRESETS.waves, hole: FIELD_PRESETS.vortex }, reveals: { sweep: REVEAL_PRESETS.wipe }, exits: { sand: EXIT_PRESETS.crumble }, palettes: { coal: PALETTES.ember } }];
  for (const [mine, theirs] of [
    [{ field: { preset: "water" } }, { field: { preset: "waves" } }],
    [{ field: { preset: "hole", cells: "shape" }, tagline: { x: 0 } }, { field: { preset: "vortex", cells: "shape" }, tagline: { x: 0 } }],
    [{ reveal: { preset: "sweep", exit: { preset: "sand" } } }, { reveal: { preset: "wipe", exit: { preset: "crumble" } } }],
    [{ palette: "coal" }, { palette: "ember" }],
  ]) assert.equal((await build({ plugins: copies, ...mine })).svg, (await build(theirs)).svg);
});

test("a config with plugins leaves them as they are and resolves to itself", () => {
  const relative = { name: "near", fonts: { near: { file: "small.flf" } } };
  const user = { plugins: [kit, relative], tagline: { font: "near" }, field: { preset: "bars", cells: "half", fontSize: 10, rowPitch: 12, options: { colour: "red" } } };
  const baseDir = packagePath("fonts/figlet"), once = resolveConfig(user, { baseDir });
  assert.equal(relative.fonts.near.file, "small.flf");
  assert.equal(assetPaths(once).tagline, join(baseDir, "small.flf"));
  assert.equal(once.field.ramp, kit.glyphSets.beads);
  assert.equal(once.field.options.colour, "red");
  assert.deepEqual(resolveConfig(once, { baseDir: "/" }), once);
  assert.equal(once.plugins[0].fonts.wide.file, ttf);
});

test("options that differ inside letters are the preset's own to say", () => {
  const c = resolveConfig({ plugins, tagline: { field: { preset: "bars" } }, field: { preset: "bars" } });
  assert.deepEqual([c.field.options.bars, c.tagline.field.options.bars], [3, 9]);
});

test("the registry says which plugin an entry is from, and is the bundled one without any", () => {
  const { plugin, fields } = registryOf(resolveConfig({ plugins }));
  assert.deepEqual([plugin.fields, plugin.fonts], [{ bars: "kit" }, { tiny: "kit", wide: "kit" }]);
  assert.equal(fields.waves, FIELD_PRESETS.waves);
  assert.equal(registryOf(resolveConfig()), registryOf());
  assert.deepEqual(Object.keys(registryOf().fields), Object.keys(FIELD_PRESETS));
});

test("a plugin of the wrong shape is a config error at its path", () => {
  const wrong = [
    [{}, /^plugins: expected an array/],
    [["kit"], /^plugins\[0\]: must be a plugin \{ name, fields/],
    [[{ name: "Kit" }], /^plugins\[0\]\.name: must match/],
    [[{ name: "a", field: {} }], /^plugins\[0\]\.field: unknown key; a plugin takes name, fields.*; did you mean "fields"\?$/],
    [[kit, kit], /^plugins\[1\]\.name: "kit" is the name of an earlier plugin/],
    [[{ name: "a", fields: { waves: field } }], /^plugins\[0\]\.fields\.waves: there is a field preset "waves" already, a bundled one/],
    [[{ name: "a", fields: { none: field } }], /field preset "none" already, a bundled one/],
    [[{ name: "a", reveals: { none: reveal } }], /reveal preset "none" already, a bundled one/],
    [[kit, { name: "b", fonts: { tiny: { file } } }], /^plugins\[1\]\.fonts\.tiny: there is a font "tiny" already, from plugin "kit"/],
    [[{ name: "a", fields: { "two words": field } }], /must match/],
    [[{ name: "a", glyphSets: { x: ". o" } }], /the name of a glyph set must match/],
    [[{ name: "a", fields: { b: { ...field, ramp: ". o", make: 1 } } }], /^plugins\[0\]\.fields\.b\.make: must be a function, got 1/],
    [[{ name: "a", fields: { b: { ...field, bands: 4 } } }], /\.bands: must be 1, 2 or 3, got 4/],
    [[{ name: "a", fields: { b: { ...field, ramp: "beads" } } }], /^plugins\[0\]\.fields\.b\.ramp: unknown glyph set "beads".* or a string of glyphs$/],
    [[{ name: "a", fields: { b: { ...field, ramp: "clasic" } } }], /^plugins\[0\]\.fields\.b\.ramp: unknown glyph set "clasic".*; did you mean "classic"\?$/],
    [[{ name: "a", fonts: { b: { file: ttf, ink: "Solid" } } }], /^plugins\[0\]\.fonts\.b\.ink: must be one of .*, got "Solid"; did you mean "solid"\?$/],
    [[{ name: "a", fields: { b: { ...field, inside: { bar: 1 } } } }], /\.inside\.bar: is no option/],
    [[{ name: "a", fields: { b: { ...field, defaults: { ...field.defaults, x: 0.5 } } } }], /\.defaults\.x: must be null with place/],
    [[{ name: "a", fields: { b: { ...field, place: undefined, scene: true } } }], /\.scene: needs place/],
    [[{ name: "a", reveals: { b: { ...reveal, renders: 1 } } }], /\.renders: unknown key; a reveal preset takes defaults, validate, render/],
    [[{ name: "a", exits: { b: { render() {} } } }], /^plugins\[0\]\.exits\.b\.defaults: must be an object of options/],
    [[{ name: "a", glyphSets: { bs: " " } }], /needs at least one level/],
    [[{ name: "a", glyphSets: { letters: "abc" } }], /^plugins\[0\]\.glyphSets\.letters: one lowercase word is read as the name of a set.*"a b c"/],
    [[{ name: "a", fields: { b: { ...field, inside: { bars: "9" } } } }], /\.inside\.bars: must be of the type its default has, number, got "9"/],
    [[, kit], /^plugins\[0\]: must be a plugin/],
    [[wholeModule], /^plugins\[0\]: is a whole module; import what it exports/],
    [[{ name: "a", fonts: { b: { file, rows: 5 } } }], /\.rows: is for outline \(\.ttf\) fonts/],
    [[{ name: "a", fonts: { b: { file: ttf, rows: 99 } } }], /\.rows: must be an integer from 3 to 24, got 99/],
    [[{ name: "a", fonts: { b: { file: new URL("https://example.com/a.flf") } } }], /\.file: must be the path/],
    [[{ name: "a", palettes: { b: { ...palette, letters: ["#112233"] } } }], /\.letters: must hold 2 to 8/],
    [[{ name: "a", palettes: { b: { ...palette, inside: undefined } } }], /\.inside: must be a list of 2 to 8/],
  ];
  for (const [list, message] of wrong)
    assert.throws(() => resolveConfig({ plugins: list }), (e) => e instanceof ConfigError && message.test(e.message) || assert.fail(`${message}\n${e.message}`));
});

test("options of a plugin's preset are checked like any other's", () => {
  const f = (options) => () => resolveConfig({ plugins, field: { preset: "bars", options } });
  assert.throws(f({ bar: 1 }), /unknown option for preset "bars" \(it takes x, y, bars, colour\)/);
  assert.throws(f({ bars: "3" }), /field\.options\.bars: expected number, got "3"/);
  assert.throws(f({ bars: 0 }), /field\.options\.bars: must be an integer >= 1, got 0/);
  assert.throws(f({ colour: 3 }), /field\.options\.colour: must be a string/);
  assert.throws(f({ x: "left" }), /field\.options\.x: expected number or null/);
  assert.throws(() => resolveConfig({ plugins, field: { preset: "waves", options: { bars: 2 } } }), /it belongs to "bars"/);
  assert.throws(() => resolveConfig({ plugins, field: { preset: "bar" } }), /field\.preset: must be one of waves, .*bars, none.*takes its plugin in `plugins`; did you mean "bars"\?$/);
});

test("defaults and options are copies, whatever is in them", () => {
  const given = [3, 1, 2], paint = () => 1;
  const sorts = { ...field, inside: undefined, ramp: ". o", defaults: { x: null, y: null, list: [paint, 2], glow: { colour: null, size: 1 }, any: null }, validate: (o) => void o.list.sort() };
  const options = (o) => resolveConfig({ plugins: [{ name: "a", fields: { b: sorts } }], field: { preset: "b", options: o } }).field.options;
  const o = options({ list: given, glow: { colour: ["#fff", { at: 1 }] }, any: undefined });
  assert.deepEqual(o, { x: o.x, y: o.y, list: [1, 2, 3], glow: { colour: ["#fff", { at: 1 }], size: 1 }, any: null });
  assert.deepEqual(given, [3, 1, 2], "the user's own stays as it was");
  assert.ok(options({}).list.includes(paint));
  assert.equal(sorts.defaults.list[0], paint);
});

test("what goes wrong in a plugin's code names the plugin and the preset", async () => {
  const oops = () => { throw new TypeError("oops"); };
  const cases = [
    ["fields", { ...field, make: oops }, 'plugin "bad", field preset "b": make() threw: oops', true],
    ["fields", { ...field, make: () => oops }, 'plugin "bad", field preset "b": the function of make() threw: oops', true],
    ["fields", { ...field, make: () => 0.5 }, 'plugin "bad", field preset "b": make() returned 0.5, not a function (col, row, f) => brightness'],
    ["fields", { ...field, make: () => (col) => 1 / (col - 3) - 1 / (col - 3) }, 'plugin "bad", field preset "b": the function of make() returned NaN at column 3, row 0, frame 0, not a number'],
    ["fields", { ...field, validate: oops }, 'plugin "bad", field preset "b": validate() threw: oops', true],
    ["fields", { ...field, place: () => ({ x: 1 }) }, 'plugin "bad", field preset "b": place() returned undefined for y, not a number'],
    ["reveals", { ...reveal, render: oops }, 'plugin "bad", reveal preset "b": render() threw: oops', true],
    ["reveals", { ...reveal, render: () => ({ overlay: "" }) }, 'plugin "bad", reveal preset "b": render() returned undefined for defs, not a string'],
    ["fields", { ...field, make: () => () => TAU }, 'plugin "bad", field preset "b": the function of make() threw: TAU is not defined; it is one of the helpers, lib.TAU', "TAU is not defined"],
    ["fields", { ...field, validate: (o, v) => v.positive("size") }, 'plugin "bad", field preset "b": validate() threw: validate() checks "size", which is not in defaults', 'validate() checks "size", which is not in defaults'],
    ["reveals", { ...reveal, render: ({ lib }) => lib.EMPTY }, 'plugin "bad", reveal preset "b": render() returned no overlay: the letters are the reveal\'s to draw, ctx.textRows(p) for each tagline p'],
    ["reveals", { ...reveal, render: ({ lib }) => ({ ...lib.EMPTY, overlay: "<g><text>a</text>" }) }, 'plugin "bad", reveal preset "b": render() returned overlay that is not well-formed: <g> that is not closed'],
    ["exits", { ...exit, render: () => ({ css: "", extraGlyphs: "", stop: [], knockOut: 0, frames: () => "<text>R & D</text>" }) }, 'plugin "bad", exit preset "b": frames() returned markup that is not well-formed: a bare & at "& D</text>"; write it &amp;'],
    ["exits", { ...exit, render() {} }, 'plugin "bad", exit preset "b": render() returned undefined, not an object { frames, stop, knockOut, css, extraGlyphs }'],
    ["reveals", { ...reveal, render: ({ lib }) => ({ ...lib.EMPTY, reducedMotionCss: null }) }, 'plugin "bad", reveal preset "b": render() returned null for reducedMotionCss, not an object { stop, settle }'],
    ["exits", { ...exit, render: () => ({ css: "", extraGlyphs: "", stop: [], knockOut: NaN }) }, 'plugin "bad", exit preset "b": render() returned NaN for knockOut, not a number'],
    ["exits", { ...exit, render: () => ({ css: "", extraGlyphs: "", stop: [], knockOut: 0, frames: () => null }) }, 'plugin "bad", exit preset "b": frames() returned null, not a string'],
  ];
  for (const [kind, preset, message, thrown] of cases) {
    const config = { plugins: [{ name: "bad", glyphSets: { beads: ". o" }, [kind]: { b: preset } }],
      ...(kind === "fields" ? { field: { preset: "b" } } : { reveal: kind === "reveals" ? { preset: "b" } : { exit: { preset: "b", seconds: 0.5 } } }) };
    await assert.rejects(build(config), (e) => {
      assert.equal(e.message, message);
      assert.ok(e instanceof PluginError && e instanceof ConfigError);
      assert.deepEqual([e.plugin, e.preset], ["bad", "b"]);
      assert.equal(e.cause?.message, thrown === true ? "oops" : thrown);
      return true;
    });
  }
});

test("helpers cannot be changed by a plugin", async () => {
  const greedy = { ...field, ramp: ". o", make: (g, o, cfg, lib) => { lib.TAU = 1; return () => 0; } };
  await assert.rejects(build({ plugins: [{ name: "greedy", fields: { b: greedy } }], field: { preset: "b" } }), /make\(\) threw: Cannot assign to read only/);
  const adds = { ...reveal, render: ({ lib }) => { lib.EMPTY.reducedMotionCss.stop.push(".x"); } };
  await assert.rejects(build({ plugins: [{ name: "adds", reveals: { b: adds } }], reveal: { preset: "b" } }), /render\(\) threw: Cannot add property 0/);
});

test("a range is checked by whichever ends it has", () => {
  const size = (v, range, hint) => () => resolveConfig({ field: { preset: "b", options: { size: v } }, plugins: [{ name: "p", fields: { b: { ...field, defaults: { size: 1 }, inside: undefined, ramp: ". o", validate: (o, c) => c.within("size", range, hint) } } }] });
  for (const [v, range] of [[0, { min: 0, max: 1 }], [1, { min: 0, max: 1 }], [0.1, { above: 0 }], [-5, { below: 0 }], [3, { min: 3, integer: true }]]) assert.doesNotThrow(size(v, range));
  for (const [v, range, message, hint] of [[2, { min: 0, max: 1 }, "must be from 0 to 1, got 2"], [0, { above: 0, below: 0.8 }, "must be above 0 and below 0.8, got 0"], [1.5, { min: 1, max: 6, integer: true }, "must be an integer from 1 to 6, got 1.5"], [1, { min: 1.5 }, "must be at least 1.5 (radii), got 1", "radii"]])
    assert.throws(size(v, range, hint), (e) => e.message === `field.options.size: ${message}` || assert.fail(e.message));
});
