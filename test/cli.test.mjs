import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { didYouMean } from "../src/checks.mjs";
import { ConfigError, resolveConfig } from "../src/config.mjs";
import { SHADES, STROKES } from "../src/fields/looks.mjs";

const BIN = fileURLToPath(new URL("../bin/ascii-banner.mjs", import.meta.url));

test("an output that cannot be written is the user's error: one line, exit 1", () => {
  const dir = mkdtempSync(join(tmpdir(), "ascii-banner-"));
  try {
    writeFileSync(join(dir, "banner.config.mjs"), `export default { taglines: ["hi"], field: { preset: "none" }, reveal: { preset: "none" } };`);
    writeFileSync(join(dir, "file"), "");
    for (const args of [["build", "--out", "."], ["build", "--out", "file/b.svg"], ["init", "file/sub"]]) {
      const { status, stderr } = spawnSync(process.execPath, [BIN, ...args], { cwd: dir, encoding: "utf8" });
      assert.equal(status, 1, `${args}: ${stderr}`);
      assert.match(stderr, /^ascii-banner: cannot write .*\n$/);
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("an option left over from another preset is named as such", () => {
  assert.throws(() => resolveConfig({ field: { preset: "blackhole", options: { waves: [] } } }), /field\.options\.waves: .* it belongs to "waves": .*delete/);
  assert.throws(() => resolveConfig({ field: { preset: "blackhole", options: { nope: 1 } } }), (e) => !/belongs/.test(e.message));
  // "seed" is one of its options and close, but `speed` is no slip: other presets have it
  assert.throws(() => resolveConfig({ field: { preset: "blackhole", options: { speed: 1 } } }), (e) => /belongs/.test(e.message) && !/did you mean/.test(e.message));
});

test("a slip in a name is answered with the name", () => {
  for (const [config, path, name] of [
    [{ field: { preset: "honeycom" } }, "field.preset: ", "honeycomb"], [{ field: { preset: "Honeycomb" } }, "field.preset: ", "honeycomb"],
    [{ field: { preset: "waevs" } }, "field.preset: ", "waves"], [{ tagline: { field: { preset: "firee" } } }, "tagline.field.preset: ", "fire"],
    [{ reveal: { preset: "scrambel" } }, "reveal.preset: ", "scramble"], [{ reveal: { exit: { preset: "Burn" } } }, "reveal.exit.preset: ", "burn"],
    [{ tagline: { font: "ANSI Shadow" } }, "tagline.font: ", "ansi-shadow"], [{ taglines: [{ text: "a", font: "sanz" }] }, "taglines[0].font: ", "sans"],
    [{ tagline: { layout: "smsh" } }, "tagline.layout: ", "smush"], [{ tagline: { width: "Half" } }, "tagline.width: ", "half"],
    [{ palette: "embre" }, "palette: ", "ember"], [{ field: { ramp: "clasic" } }, "field.ramp: ", "classic"], [{ reveal: { pool: "digit" } }, "reveal.pool: ", "digits"],
    [{ taglnes: [] }, 'unknown config key "taglnes"; ', "taglines"], [{ field: { loopSecs: 6 } }, 'unknown config key "field.loopSecs"; ', "loopSeconds"],
    [{ field: { preset: "honeycomb", options: { lihgt: 1 } } }, "field.options.lihgt: ", "light"],
    [{ tagline: { field: { preset: "fire", options: { widht: 1 } } } }, "tagline.field.options.widht: ", "width"],
    [{ reveal: { preset: "wipe", options: { Direction: "left" } } }, 'unknown option "reveal.options.Direction" ', "direction"],
    [{ reveal: { exit: { preset: "burn", options: { flame: 1 } } } }, 'unknown option "reveal.exit.options.flame" ', "flames"],
  ]) assert.throws(() => resolveConfig(config), (e) => e instanceof ConfigError && e.message.startsWith(path) && e.message.endsWith(`; did you mean ${JSON.stringify(name)}?`) || assert.fail(e.message));
});

test("a name that is close to none is left at that", () => {
  for (const config of [{ field: { preset: "foo" } }, { tagline: { field: { preset: "foo" } } }, { reveal: { preset: "foo" } }, { tagline: { font: "foo" } }, { palette: "foo" },
    { field: { ramp: "foo" } }, { foo: 1 }, { field: { foo: 1 } }, { field: { options: { foo: 1 } } }, { field: { dither: 3 } }, { constructor: 1 }])
    assert.throws(() => resolveConfig(config), (e) => e instanceof ConfigError && !/did you mean/.test(e.message) || assert.fail(e.message));
  assert.equal(didYouMean("x", ["y"]), "", "one letter for another is no slip");
  assert.equal(didYouMean("wave".repeat(1e5), ["waves"]), "");
  assert.equal(didYouMean("shapes", ["shade", "shape"]), '; did you mean "shape"?', "the closest, not the first");
});

test("a value given in short is answered with how to write it", () => {
  const long = "a text that is a good deal longer than a name";
  for (const [config, message] of [
    [{ field: "honeycomb" }, /^field: expected an object, got "honeycomb"; write \{ preset: "honeycomb" \}$/],
    [{ reveal: "wipe" }, /^reveal: .*; write \{ preset: "wipe" \}$/], [{ reveal: { exit: "burn" } }, /^reveal\.exit: .*; write \{ preset: "burn" \}$/],
    [{ tagline: { field: "fire" } }, /^tagline\.field: .*; write \{ preset: "fire" \}$/], [{ field: null }, /^field: .* got null; write \{ preset: "\.\.\." \}$/],
    [{ field: long }, /^field: .*; write \{ preset: "\.\.\." \}$/], [{ field: { alpha: 0.4 } }, /^field\.alpha: expected an object, got number; write \{ lo: \.\.\., hi: \.\.\. \}$/],
    [{ taglines: "Quill" }, /^taglines: expected an array, got "Quill"; write \["Quill"\]$/], [{ taglines: 'a "b"' }, /; write \["a \\"b\\""\]$/],
    [{ taglines: { text: "Quill" } }, /^taglines: expected an array, got object; write \[\{ \.\.\. \}\]$/],
    [{ tagline: "Quill" }, /^tagline: expected an object, got "Quill"; the text goes into taglines: \["Quill"\]$/],
    [{ tagline: { text: "Quill" } }, /^unknown config key "tagline\.text"; tagline takes fill, .*; the text goes into taglines: \["Quill"\]$/],
    [{ size: "big" }, /^size: expected an object, got "big"$/],
  ]) assert.throws(() => resolveConfig(config), (e) => e instanceof ConfigError && message.test(e.message) || assert.fail(`${message}\n${e.message}`));
});

test("`presets --json` says what each option takes", () => {
  const { fields, reveals, exits } = JSON.parse(spawnSync(process.execPath, [BIN, "presets", "--json"], { encoding: "utf8" }).stdout);
  assert.deepEqual(fields.eye.takes, {
    x: { min: 0, max: 1 }, y: { min: 0, max: 1 }, size: { above: 0 }, slit: { min: 0, max: 1 }, pupil: { above: 0, below: 0.8 }, look: { min: 0, max: 1 },
    blinks: { oneOf: [0, 1] }, skin: { min: 0, max: 1 }, seed: { integer: true },
  });
  assert.deepEqual(reveals.dissolve.takes, { matrix: { oneOf: [2, 4, 8] }, order: { oneOf: ["bayer", "random"] } });
  assert.deepEqual([reveals.decrypt.takes.lanes, fields.honeycomb.takes.size], [{ min: 1, max: 6, integer: true }, { min: 0.01, max: 1 }]);
  for (const [name, { options, takes }] of Object.entries({ ...fields, ...reveals, ...exits })) {
    for (const key of Object.keys(takes)) assert.ok(Object.hasOwn(options, key), `${name}.${key}`);
    // A word is one of a few: its preset says which. A cursor is any glyph.
    for (const [key, v] of Object.entries(options)) assert.ok(typeof v !== "string" || key === "cursor" || takes[key]?.oneOf.includes(v), `${name}.${key}`);
  }
});

test("`presets` says how each field is drawn, a plugin's too", () => {
  const dir = mkdtempSync(join(tmpdir(), "ascii-banner-"));
  try {
    writeFileSync(join(dir, "banner.config.mjs"), `const grid = { defaults: {}, ramp: ". #", bands: 1, make: () => () => 0.5 };
      export default { plugins: [{ name: "mine", fields: { plain: grid, tight: { ...grid, look: { fontSize: 7, loopSeconds: 5 } } } }] };`);
    const presets = (...args) => spawnSync(process.execPath, [BIN, "presets", "--config", "banner.config.mjs", ...args], { cwd: dir, encoding: "utf8" }).stdout;
    const { fields } = JSON.parse(presets("--json")), tight = { ...SHADES, fontSize: 7, rowPitch: 8, loopSeconds: 5 };
    assert.deepEqual(["waves", "honeycomb", "plain", "tight"].map((name) => fields[name].look), [SHADES, STROKES, SHADES, tight]);
    for (const { look } of Object.values(fields)) assert.deepEqual(Object.keys(look), Object.keys(SHADES));
    const text = presets(), line = (name) => text.split("\n").find((l) => l.startsWith(`  ${name} `));
    for (const key of Object.keys(SHADES)) assert.ok(text.split("\n")[0].includes(`field.${key}`), key);
    assert.match(line("waves"), /, bands 3, gamma 1\.35$/);
    assert.match(line("honeycomb"), /, gamma 1, cells "shape", fontSize 8, rowPitch 9\.5, fps 8, loopSeconds 8$/);
    assert.match(line("plain"), /, gamma 1\.35 {2}\[plugin mine\]$/);
    assert.match(line("tight"), /, gamma 1\.35, fontSize 7, rowPitch 8, loopSeconds 5 {2}\[plugin mine\]$/);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
