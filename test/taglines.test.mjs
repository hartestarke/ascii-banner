import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildBanner } from "../src/index.mjs";
import { stackLines } from "../src/layout.mjs";

const line = (...rows) => ({ rows, spans: [[0, rows[0].length]] });

test("one-line taglines pass through untouched", () => {
  const a = line("ab", "cd"), b = line("x");
  assert.deepEqual(stackLines([[a], [b]], 0.5), [a, b].map(({ rows, spans }) => ({ rows, lines: [{ from: 0, height: 2, spans }] })));
  assert.deepEqual(stackLines([], 0.5), []);
});

test("lines stack on one row pitch, narrower ones aligned by x", () => {
  const lines = [[line("aaaa", "aaaa"), line("bb")]];
  assert.deepEqual(stackLines(lines, 0)[0].rows, ["aaaa", "aaaa", "bb  "]);
  assert.deepEqual(stackLines(lines, 0.5)[0].rows, ["aaaa", "aaaa", " bb "]);
  assert.deepEqual(stackLines(lines, 1)[0].rows, ["aaaa", "aaaa", "  bb"]);
  assert.deepEqual(stackLines(lines, 1)[0].lines, [{ from: 0, height: 2, spans: [[0, 4]] }, { from: 2, height: 2, spans: [[2, 4]] }]);
  // a short first line still leaves room for the tallest
  assert.deepEqual(stackLines([[line("bb"), line("aa", "aa")]], 0)[0].rows, ["bb", "  ", "aa", "aa"]);
});

test("a tagline with fewer lines sits half way down", () => {
  const one = line("a", "a"), two = [line("b", "b"), line("b", "b")];
  assert.deepEqual(stackLines([[one], two], 0)[0].rows, [" ", "a", "a"]);
});

const FIELD = { fps: 2, loopSeconds: 2, stillAt: 1 };
const REVEAL = { seconds: 1.3, hold: 2.7 };

test("every reveal takes a tagline of several lines, and its label stays on one", async () => {
  for (const preset of ["scramble", "decrypt", "typewriter", "wipe", "dissolve", "fall", "glitch", "infall", "none"]) {
    const { svg } = await buildBanner({ taglines: ["two\nlines", "one"], tagline: { maxHeight: 0.6 }, field: FIELD, reveal: { ...REVEAL, preset } });
    assert.match(svg, /aria-label="two lines"/, preset);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/, preset);
  }
});

test("a blank line is an error, and so is a character XML has no place for; any line break will do", async () => {
  await assert.rejects(buildBanner({ taglines: ["a\n\nb"] }), /taglines\[0\]/);
  await assert.rejects(buildBanner({ taglines: ["a\uffff"] }), /taglines\[0\]/);
  const [unix, windows] = [await buildBanner({ taglines: ["a\nb"], field: FIELD }), await buildBanner({ taglines: ["a\r\nb"], field: FIELD })];
  assert.equal(windows.svg, unix.svg);
});

test("margin keeps a tagline moved aside off the edge", async () => {
  const left = async (margin) => {
    const { svg } = await buildBanner({ taglines: ["hi"], tagline: { x: 0, margin }, field: FIELD, reveal: { ...REVEAL, preset: "none" } });
    return +/<g transform="translate\(([\d.]+)\)">/.exec(svg)[1];
  };
  const [one, five] = [await left(1), await left(5)];
  assert.ok(Math.abs(five - 5 * one) < 0.3, `${one} ${five}`);
});

test("a big banner builds with a warning, a huge one fails", async () => {
  const big = { taglines: ["hi"], field: { cells: "half", fontSize: 10, rowPitch: 12, bands: 1, fps: 30, loopSeconds: 20 } };
  const { stats, warnings } = await buildBanner(big);
  assert.ok(stats.rawBytes > 2 ** 20 && warnings.some((w) => w.includes(`${stats.rawBytes} bytes`)));
  await assert.rejects(buildBanner({ ...big, field: { ...big.field, fps: 50 } }), /over budget\.maxBytes/);
});

test("letters too small to read: the warning names what holds them down", async () => {
  const small = async (taglines) => (await buildBanner({ taglines, field: FIELD, reveal: { ...REVEAL, preset: "none" } })).warnings.join();
  assert.match(await small(["a\nb\nc"]), /tagline font is .* raise tagline\.maxHeight/);
  assert.match(await small(["a line much too long for a banner of this width"]), /tagline font is .* raise size\.width/);
});

test("a character the font draws as nothing is named in a warning", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ascii-banner-blank-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // One row a glyph, itself but for an empty "+" and "'".
  const glyphs = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).map((c) => (c === "+" || c === "'" ? " " : c === "@" ? "a" : c) + "@@");
  const holed = join(dir, "holed.flf");
  writeFileSync(holed, ["flf2a$ 1 1 5 -1 0", ...glyphs, ""].join("\n"));
  const warned = async (text, font, own = {}) => (await buildBanner({ taglines: [text], tagline: { font, ...own }, field: { preset: "none" }, reveal: { preset: "none" } })).warnings.join();
  assert.match(await warned("c++ it's", holed), /holed\.flf" draws nothing for "\+" "'"; pick a font/);
  assert.equal(await warned("c++ it's", "ansi-shadow"), "");
  assert.match(await warned("a_b", "slab", { rows: 3 }), /"_" in tagline font "slab" is too fine to show at 3 rows; raise tagline\.rows/);
  assert.equal(await warned("c++ it's", "standard"), "");
});

test("typewriter types one line after another", async () => {
  const { svg } = await buildBanner({ taglines: ["ab\ncd"], tagline: { maxHeight: 0.6 }, field: { preset: "none" }, reveal: { preset: "typewriter", seconds: 2, hold: 2, fps: 20 } });
  const moves = (name) => [...new RegExp(`@keyframes ${name}\\{(.*?\\})\\}`).exec(svg)[1].matchAll(/([\d.]+)%\{/g)].map((m) => +m[1]);
  const [first, second] = [moves("tw0_0"), moves("tw0_1")];
  // stops: 0 %, a keystroke each, then the end of the slot
  assert.deepEqual([first.length, second.length], [5, 5]);
  assert.ok(first[2] < second[1], `${first} | ${second}`);
  // Each line has a cursor, as tall as its letters, and only one of the two shows.
  const cursor = (name) => [...new RegExp(`@keyframes ${name}\\{(.*?\\})\\}`).exec(svg)[1].matchAll(/([\d.]+)%\{opacity:(\d)/g)].map((m) => [+m[1], m[2]]);
  const [one, two] = [cursor("twc0_0"), cursor("twc0_1")];
  assert.equal(one[0][1] + two[0][1], "10");
  assert.equal(two.find(([, on]) => on === "1")[0], one.find(([, on]) => on === "0")[0]);
});
