// Lines with a font, a size and colours of their own, and the palettes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfigError, NO_FIELD, resolveConfig } from "../src/config.mjs";
import { EXIT_PRESETS } from "../src/exits/index.mjs";
import { buildBanner } from "../src/index.mjs";
import { stackLines } from "../src/layout.mjs";
import { textOf } from "../src/lines.mjs";
import { colourAt } from "../src/paint.mjs";
import { PALETTES } from "../src/palettes.mjs";
import { REVEAL_PRESETS } from "../src/reveals/index.mjs";

const FIELD = { preset: "stars", fps: 1, loopSeconds: 2, stillAt: 1 };
const PAIR = [{ text: "Ada", font: "poster", gradient: ["#ff0000", "#0000ff"] }, { text: "builds engines", font: "plain", color: "#00aa00" }];
const build = async (config) => (await buildBanner({ field: FIELD, budget: { maxBytes: 0 }, reveal: { preset: "none", seconds: 0.5, hold: 1 }, ...config })).svg;
/** The rows of the settled letters: [{ y, text }]. */
const rows = (svg) => [...svg.matchAll(/<text class="tg tx" y="([\d.]+)">(.*?)<\/text>/g)].map(([, y, body]) => ({ y: +y, text: body.replace(/<[^>]*>/g, "") }));
/** Colour of a gradient of the SVG at height y. */
const colour = (svg, fill, y) => {
  const id = /^url\(#(\w+)\)$/.exec(fill)?.[1];
  if (!id) return fill;
  const [, y1, y2, body] = new RegExp(`<linearGradient id="${id}"[^>]* y1="([-\\d.]+)" y2="([-\\d.]+)">(.*?)</linearGradient>`).exec(svg);
  const stops = [...body.matchAll(/offset="([\d.]+)" stop-color="(#\w+)"/g)].map(([, at, c]) => ({ y: +y1 + at * (y2 - y1), c }));
  const k = stops.findIndex((s) => s.y >= y);
  if (k < 0) return stops.at(-1).c;
  return k === 0 ? stops[0].c : colourAt([stops[k - 1].c, stops[k].c], (y - stops[k - 1].y) / (stops[k].y - stops[k - 1].y || 1));
};
const fills = (svg) => [...svg.matchAll(/<g transform="translate\([-\d.]+\)" fill="([^"]+)">/g)].map((m) => m[1]);

test("each line is set in its own font, on one grid", async () => {
  const svg = await build({ taglines: [PAIR] });
  const all = rows(svg);
  assert.equal(all.at(-1).text.trim(), "builds engines");
  assert.match(all[0].text, /█/);
  const pitch = all[1].y - all[0].y;
  assert.ok(Math.abs(all.at(-1).y - all.at(-2).y - 2 * pitch) < 0.2, "a blank row between them");
  assert.match(svg, /aria-label="Ada builds engines"/);
});

test("a line's rows are its size", async () => {
  const at = async (n) => rows(await build({ taglines: [[{ text: "Hi", rows: n }, "yo"]], tagline: { font: "sans" } }));
  const [small, big] = [await at(4), await at(12)];
  assert.ok(big.length - small.length >= 7, `${small.length} ${big.length}`);
});

test("each line is in its own colours, whatever the row", async () => {
  const svg = await build({ taglines: [PAIR] });
  const [fill] = fills(svg), all = rows(svg);
  assert.equal(colour(svg, fill, all.at(-1).y), "#00aa00");
  const [r, , b] = [1, 3, 5].map((i) => parseInt(colour(svg, fill, all[0].y).slice(i, i + 2), 16));
  assert.ok(r > 200 && b < 55);
  const pitch = all[1].y - all[0].y, font = +/\.tg\{font-size:([\d.]+)px\}/.exec(svg)[1];
  assert.equal(colour(svg, fill, all.at(-1).y - 0.7 * font), "#00aa00", "to the top of its blocks");
  assert.notEqual(colour(svg, fill, all.at(-2).y + 0.7 * font), "#00aa00");
  assert.ok(pitch > 0);
});

test("a line without colours of its own has the tagline's, its part of a gradient too", async () => {
  const flat = await build({ accent: "#123456", taglines: [["Hi", { text: "yo", color: "#00aa00" }]], tagline: { font: "sans" } });
  assert.equal(colour(flat, fills(flat)[0], rows(flat)[0].y), "#123456");
  const svg = await build({ taglines: [["Hi", { text: "mid", color: "#00aa00" }, "yo"]], tagline: { font: "sans", gradient: ["#ff0000", "#0000ff"] } });
  const all = rows(svg), at = (row) => parseInt(colour(svg, fills(svg)[0], row.y).slice(1, 3), 16);
  assert.ok(at(all[0]) > 220 && at(all.at(-1)) < 35);
});

test("lines of one colour are painted flat, and taglines in turn each in their own", async () => {
  const svg = await build({ taglines: [{ text: "one", color: "#aa0000" }, { text: "two", color: "#00aa00" }, "three"], accent: "#0000aa" });
  assert.deepEqual([...new Set(fills(svg))], ["#aa0000", "#00aa00", "#0000aa"]);
  assert.doesNotMatch(svg, /linearGradient/);
  assert.doesNotMatch(svg, /\.tx\{fill/);
});

test("every reveal and exit takes unlike lines, and what an exit takes off them has the biggest one's colours", async () => {
  for (const preset of Object.keys(REVEAL_PRESETS))
    for (const exit of Object.keys(EXIT_PRESETS)) {
      const svg = await build({ taglines: [PAIR, "Hi"], tagline: { font: "sans" }, reveal: { preset, seconds: 0.5, hold: 1, exit: { preset: exit, seconds: 0.6 } } });
      assert.doesNotMatch(svg, /NaN|undefined|Infinity/, `${preset} ${exit}`);
      const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
      assert.equal(new Set(ids).size, ids.length, `${preset} ${exit}`);
      for (const [, id] of svg.matchAll(/url\(#(\w+)\)/g)) assert.ok(ids.includes(id), `${preset} ${exit}: ${id}`);
    }
  const svg = await build({ taglines: [PAIR], reveal: { preset: "none", seconds: 0.5, hold: 2, exit: { preset: "crumble" } } });
  const loose = [...svg.matchAll(/<g fill="([^"]+)"><text class="xc/g)].map((m) => m[1]);
  assert.ok(loose.length > 5);
  for (const fill of loose) for (let y = 0; y < 240; y += 10) assert.notEqual(colour(svg, fill, y), "#00aa00");
});

test("with a field in the letters a line with colours of its own keeps them", async () => {
  const pair = [{ text: "Ada", font: "poster" }, PAIR[1]];
  const tagline = { font: "poster", field: { preset: "waves", fps: 2, loopSeconds: 1 } };
  const svg = await build({ taglines: [pair], tagline });
  const [, y, height] = /<rect x="[-\d.]+" y="([\d.]+)" width="[\d.]+" height="([\d.]+)" fill="#00aa00"\/>/.exec(svg).map(Number);
  const all = rows(svg);
  assert.ok(y < all.at(-1).y && y + height > all.at(-1).y && y > all.at(-2).y);
  const top = +/<g class="lfg" transform="translate\([-\d.]+ ([-\d.]+)\)/.exec(svg)[1];
  const lowest = Math.max(...[...svg.matchAll(/<path class="lf\d" d="([^"]*)"/g)].flatMap(([, d]) => [...d.matchAll(/M\d+ (\d+)/g)].map((m) => +m[1])));
  const scale = +/scale\([\d.]+ ([\d.]+)\)/.exec(svg)[1];
  assert.ok(top + lowest * scale < y, "the field ends with the lines that show it");
  // in turn with another tagline the box shows in its own slot only, and stays under reduced motion for the first
  const two = await build({ taglines: ["Hi", pair], tagline });
  assert.match(two, /<g class="lb lbd1"><rect [^>]*fill="#00aa00"/);
  assert.match(two, /\.lbd1\{animation-delay:1\.5s\}/);
  assert.match(two, /\.lbd0\{visibility:visible\}/);
});

test("the shadow glyphs of one line's font are letters in another's", async () => {
  const svg = await build({ taglines: [[{ text: "A", font: "ansi-shadow" }, { text: "═║ A", font: "plain" }]] });
  const last = [...svg.matchAll(/<text class="tg tx"[^>]*>.*?<\/text>/g)].at(-1)[0];
  assert.match(last, />\s*═║ A<\/text>/);
  assert.match(svg, /<a class="s">/);
});

test("lines of one look share a pitch, unlike ones a blank row", () => {
  const line = (look, ...r) => ({ look, rows: r, spans: [[0, r[0].length]] });
  const [a] = stackLines([[line("big", "XX", "XX", "XX"), line("small", "x"), line("small", "y")]], 0);
  assert.deepEqual(a.rows, ["XX", "XX", "XX", "  ", "x ", "y "]);
  assert.deepEqual(a.lines.map(({ from, height }) => [from, height]), [[0, 3], [4, 1], [5, 1]]);
  const [, low] = stackLines([[line("big", "XX", "XX", "XX"), line("small", "x")], [line("small", "z")]], 0);
  assert.deepEqual(low.rows, [" ", " ", "z"]);
});

test("plain is the text as it is typed, and says which characters the font lacks", async () => {
  const svg = await build({ taglines: ["as it is"], tagline: { font: "plain" } });
  assert.deepEqual(rows(svg).map((r) => r.text), ["as it is"]);
  await assert.rejects(build({ taglines: ["привет"], tagline: { font: "plain" } }), /no glyph for .*tagline font/);
});

test("a config with styled lines resolves to itself, and to the same banner", async () => {
  for (const config of [
    { taglines: [PAIR, { text: "two\nlines", font: "marquee", rows: 5 }, "three"] },
    { taglines: [["Hi", { text: "yo", rows: 5 }]], tagline: { font: "./fonts/outline/sans.ttf" } },
    { palette: "ember", taglines: ["Hi"], tagline: { field: { preset: "fire" } } }, { palette: "dusk" },
  ]) {
    const once = resolveConfig(config);
    assert.deepEqual(resolveConfig(once), once);
  }
  const [line] = resolveConfig({ taglines: [{ text: "two\nlines", font: "marquee" }] }).taglines;
  assert.deepEqual(line.map((l) => [l.text, l.font, l.shadow, l.rows]), [["two", "marquee", "line", 6], ["lines", "marquee", "line", 6]]);
  assert.equal(textOf(line), "two\nlines");
  // a line in the block's own font has what the block says of it; one in another font does not
  const [[same, other]] = resolveConfig({ taglines: [[{ text: "a", color: "#111111" }, { text: "b", font: "slab" }]], tagline: { font: "sans", rows: 11, ink: "solid" } }).taglines;
  assert.deepEqual([same.rows, same.ink, other.rows, other.ink], [11, "solid", 7, "blocks"]);
});

test("what cannot work is said, by the key that is wrong", () => {
  const rejects = (config, message) => assert.throws(() => resolveConfig(config), (e) => e instanceof ConfigError && message.test(e.message), String(message));
  const line = (own) => ({ taglines: [["one", { text: "two", ...own }]] });
  rejects({ taglines: [3] }, /^taglines\[0\]: must be a string, a line \{ text, font, color, \.\.\. \} or a list of lines, got number/);
  rejects({ taglines: [[]] }, /^taglines\[0\]: .*got an empty list/);
  rejects({ taglines: [["a", null]] }, /^taglines\[0\]\[1\]: must be a string or a line/);
  rejects({ taglines: [{ font: "sans" }] }, /^taglines\[0\]\.text: must be a non-empty string/);
  rejects({ taglines: [{ text: "a", size: 3 }] }, /^unknown config key "taglines\[0\]\.size"/);
  rejects(line({ font: "sanz" }), /^taglines\[0\]\[1\]\.font: must be one of/);
  rejects(line({ rows: 5 }), /^taglines\[0\]\[1\]\.rows: is for outline \(\.ttf\) fonts/);
  rejects(line({ font: "sans", rows: 99 }), /^taglines\[0\]\[1\]\.rows: must be an integer from 3 to 24/);
  rejects(line({ font: "plain", shadow: "line" }), /^taglines\[0\]\[1\]\.shadow: has no effect on "plain"/);
  rejects(line({ color: "red" }), /^taglines\[0\]\[1\]\.color: /);
  rejects(line({ color: "#111111", gradient: ["#222222", "#333333"] }), /give either taglines\[0\]\[1\]\.color or/);
  rejects({ palette: "embre" }, /^palette: must be one of "ember"/);
});

test("a palette fills in the colours left open, and no others", () => {
  const { accent, letters, field, inside } = PALETTES.lagoon;
  const c = resolveConfig({ palette: "lagoon" });
  assert.deepEqual([c.accent, c.tagline.gradient, c.field.gradient, c.field.colors], [accent, letters, field, null]);
  const own = resolveConfig({ palette: "lagoon", accent: "#111111", tagline: { color: "#222222" }, field: { colors: ["#333333"] } });
  assert.deepEqual([own.accent, own.tagline.color, own.tagline.gradient, own.field.colors, own.field.gradient], ["#111111", "#222222", null, ["#333333"], null]);
  const lit = resolveConfig({ palette: "lagoon", tagline: { field: { preset: "rain" } } });
  assert.deepEqual([lit.tagline.field.colors, lit.tagline.gradient], [inside, null]);
  assert.equal(resolveConfig({ palette: "lagoon", field: { preset: NO_FIELD } }).field.preset, NO_FIELD);
});

test("every palette reads on white and on GitHub dark", () => {
  const light = (hex) => [0.2126, 0.7152, 0.0722].reduce((sum, w, i) => {
    const v = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
    return sum + w * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  }, 0);
  const onWhite = (c) => 1.05 / (light(c) + 0.05), onDark = (c) => (light(c) + 0.05) / (light("#0d1117") + 0.05);
  for (const [name, { accent, letters, field, inside }] of Object.entries(PALETTES)) {
    for (const c of [accent, ...letters, ...field]) assert.ok(onWhite(c) > 2.8 && onDark(c) > 2.8, `${name} ${c}: ${onWhite(c)} ${onDark(c)}`);
    assert.deepEqual([...inside].sort((a, b) => light(a) - light(b)), inside, `${name}: dark to bright`);
    assert.ok(onDark(inside[0]) > 1.7 && onWhite(inside.at(-1)) > 1.55, `${name}: ${onDark(inside[0])} ${onWhite(inside.at(-1))}`);
  }
});
