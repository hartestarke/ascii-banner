// Outline fonts, cast shadows, the letters' gradient and the marks drawn for ANSI Shadow.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { loadFace, layTaglines } from "../src/face.mjs";
import { BUNDLED_FONTS, OUTLINE_DEFAULTS, isOutlineFont, packagePath } from "../src/fonts.mjs";
import { BUNDLED_GLYPHS, ConfigError, assetPaths, resolveConfig } from "../src/config.mjs";
import { buildBanner } from "../src/index.mjs";
import { REVEAL_PRESETS } from "../src/reveals/index.mjs";
import { NO_SHADOW, castShadow } from "../src/shadow.mjs";
import { loadTrueType } from "../src/truetype.mjs";

const dir = mkdtempSync(join(tmpdir(), "ascii-banner-fonts-"));
after(() => rmSync(dir, { recursive: true, force: true }));

const SANS = packagePath(BUNDLED_FONTS.sans.file);
const OUTLINES = Object.keys(BUNDLED_FONTS).filter(isOutlineFont);
const PRINTABLE = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i));
const EMBEDDED = new Set(readFileSync(BUNDLED_GLYPHS, "utf8"));

const face = (font, own = {}) => {
  const c = resolveConfig({ tagline: { font, ...own } });
  return loadFace(assetPaths(c).tagline, c.tagline.font, c.tagline);
};
const lay = (f, text) => f.lay(text, new Set(), "text");
const file = (name, bytes) => {
  const path = join(dir, name);
  writeFileSync(path, bytes);
  return path;
};
const rejects = (tagline, message) => assert.throws(() => resolveConfig({ tagline }), (e) => e instanceof ConfigError && message.test(e.message));

test("every bundled font draws every printable ASCII character, in glyphs the banner embeds", () => {
  for (const name of Object.keys(BUNDLED_FONTS)) {
    const f = face(name), missing = new Set();
    for (const ch of PRINTABLE) {
      const { rows } = f.lay(ch, missing, `${name} ${ch}`);
      assert.equal(new Set(rows.map((r) => r.length)).size, 1, `${name} ${ch}: rows of one length`);
      for (const c of rows.join("")) assert.ok(EMBEDDED.has(c), `${name} ${ch}: ${JSON.stringify(c)}`);
    }
    assert.deepEqual([...missing, ...f.blank], [], name);
  }
});

test("an outline font sets a capital on exactly `rows` rows, on the baseline a descender hangs from", () => {
  for (const name of OUTLINES)
    for (const rows of [5, 9]) {
      const f = face(name, { rows });
      const [cap, tail] = [lay(f, "H"), lay(f, "HH,")];
      const inked = cap.rows.filter((r) => r.trim());
      // Drips, swashes and speed lines may reach past the letter itself.
      assert.ok(inked.length >= rows && inked.length <= rows * 2, `${name} at ${rows}: ${inked.length}`);
      assert.equal(tail.rise, cap.rise, `${name}: the comma hangs from the same baseline`);
    }
  assert.equal(lay(face("sans", { rows: 6 }), "H").rows.filter((r) => r.trim()).length, 6);
});

test("a letter looks the same wherever it stands, and the spans tile the line", () => {
  const f = face("sans");
  const { rows, spans } = lay(f, "HaHaH");
  // The line starts at the first letter's ink, the others at their own margin.
  const cut = ([a, b]) => {
    const own = rows.map((r) => r.slice(a, b));
    const margin = Math.min(...own.filter((r) => r.trim()).map((r) => r.search(/\S/)));
    return own.map((r) => r.slice(margin).trimEnd()).join("\n");
  };
  assert.equal(cut(spans[0]), cut(spans[2]));
  assert.equal(cut(spans[1]), cut(spans[3]));
  for (const name of OUTLINES) {
    const l = lay(face(name), "Fly by, jig");
    assert.equal(l.spans[0][0], 0, name);
    l.spans.forEach(([a, b], i) => assert.ok(b >= a && (i === 0 || a === l.spans[i - 1][1]), `${name} ${i}`));
    assert.equal(l.spans.at(-1)[1], l.rows[0].length, name);
  }
});

test("letters beyond ASCII come out of a font that has them; the others fall back to its ?", () => {
  const missing = new Set();
  const f = face("sans");
  assert.notDeepEqual(f.lay("Ж", missing, "").rows, f.lay("?", missing, "").rows);
  assert.equal(missing.size, 0);
  assert.deepEqual(f.lay("語", missing, "").rows, f.lay("?", missing, "").rows);
  assert.deepEqual([...missing], ["語"]);
});

test("marks and accents that reach over the capitals are drawn whole", () => {
  const f = face("poster");
  const [plain, accent] = [lay(f, "E"), lay(f, "É")];
  assert.ok(accent.rise > plain.rise);
  assert.deepEqual(accent.rows.slice(accent.rise - plain.rise).map((r) => r.trim()), plain.rows.map((r) => r.trim()));
});

test("a composite glyph holds its parts", () => {
  const f = loadTrueType(SANS);
  const count = (ch) => f.contours(f.gid(ch.codePointAt(0))).length;
  assert.ok(count("é") > count("e"));
  assert.equal(f.contours(f.gid(32)).length, 0);
});

test("the ink decides what the letters are drawn with", () => {
  const glyphs = (ink) => new Set(lay(face("sans", { ink }), "Rag").rows.join(""));
  assert.deepEqual([...glyphs("solid")].sort(), [" ", "█"]);
  assert.ok([...glyphs("ascii")].every((c) => c >= " " && c <= "~"));
  assert.ok([...glyphs("blocks")].every((c) => c === " " || (c >= "▀" && c <= "▟")));
});

test("files that are not TrueType are refused by what they are", () => {
  const good = readFileSync(SANS);
  const cases = [
    ["cff.otf", Buffer.concat([Buffer.from("OTTO"), good.subarray(4)]), /PostScript/],
    ["web.woff2", Buffer.concat([Buffer.from("wOF2"), good.subarray(4)]), /WOFF2/],
    ["text.ttf", Buffer.from("hello"), /not a TrueType/],
    ["empty.ttf", Buffer.alloc(0), /not a TrueType/],
    ["cut.ttf", good.subarray(0, 4000), /damaged/],
    ["header.ttf", good.subarray(0, 40), /damaged/],
  ];
  for (const [name, bytes, message] of cases)
    assert.throws(() => lay(face(file(name, bytes)), "Hello"), (e) => e instanceof ConfigError && message.test(e.message), name);
  assert.throws(() => face(join(dir, "none.ttf")), /cannot read .*ENOENT/);
});

test("settings of the other kind of font, and values out of range, are config errors", () => {
  rejects({ font: "sans", layout: "fit" }, /tagline\.layout: is for figlet/);
  rejects({ font: "slant", rows: 9 }, /tagline\.rows: is for outline/);
  rejects({ font: "slant", ink: "ascii" }, /tagline\.ink: is for outline/);
  rejects({ font: "sans", rows: 2 }, /tagline\.rows: must be an integer from 3/);
  rejects({ font: "sans", rows: 7.5 }, /tagline\.rows/);
  rejects({ font: "sans", ink: "oil" }, /tagline\.ink: must be one of/);
  rejects({ font: "sans", shadow: "long" }, /tagline\.shadow: must be one of/);
  rejects({ font: "ansi-shadow", shadow: "line" }, /has a shadow drawn in/);
  rejects({ gradient: ["#ffffff"] }, /tagline\.gradient/);
  rejects({ color: "#ffffff", gradient: ["#ffffff", "#000000"] }, /not both/);
  const t = resolveConfig({ tagline: { font: "./My.TTF" } }).tagline;
  assert.deepEqual([t.rows, t.ink, t.shadow], [OUTLINE_DEFAULTS.rows, OUTLINE_DEFAULTS.ink, NO_SHADOW]);
  assert.equal(resolveConfig({ tagline: { font: "marquee", shadow: "none" } }).tagline.shadowGlyphs, "");
});

test("a cast shadow walks round the letter's right and lower edges", () => {
  const spans = [[0, 3]];
  const L = { rows: ["██ ", "██ ", "███"], spans };
  assert.deepEqual(castShadow(L, "line").rows, ["██╗ ", "██║ ", "███╗", "╚══╝"]);
  assert.deepEqual(castShadow(L, "shade").rows, ["██  ", "██░ ", "███ ", " ░░░"]);
  assert.deepEqual(castShadow(L, "line").spans, [[0, 4]]);
});

test("lines share one baseline, with no more room above than the tallest needs", () => {
  const f = face("sans");
  const laid = (...taglines) => layTaglines(f, taglines, { shadow: NO_SHADOW, missing: new Set() }).map(([l]) => l.rows);
  const [low, high] = laid("no", "do");
  assert.equal(low.length, high.length);
  assert.ok(!low[0].trim() && high[0].trim());
  assert.ok(laid("no")[0][0].trim());
});

test("lines of one tagline never touch", () => {
  const rows = (shadow) => layTaglines(face("slab"), ["Burn\nafter"], { shadow, missing: new Set() })[0][0].rows;
  assert.equal(rows(NO_SHADOW).at(-1).trim(), "");
  assert.match(rows("line").at(-1), /═/);
});

test("marks ANSI Shadow lacks are as tall as its letters", () => {
  const f = face("ansi-shadow");
  assert.deepEqual(lay(f, "|").rows, ["██╗", "██║", "██║", "██║", "██║", "╚═╝"]);
  assert.equal(lay(f, "{A}").rows.length, lay(f, "A").rows.length);
});

test("a gradient colours the letters in every reveal; without one nothing of it is written", async () => {
  const build = (preset, own) => buildBanner({
    taglines: ["Hi", "there\nyou"], tagline: { font: "slab", ...own }, field: { preset: "waves", fps: 2, loopSeconds: 4, stillAt: 1 },
    reveal: { preset, seconds: 1, hold: 2, exit: { preset: "infall" } },
  });
  await Promise.all(Object.keys(REVEAL_PRESETS).map(async (preset) => {
    const { svg } = await build(preset, { gradient: ["#F59E0B", "#E62D42"], shadow: "line" });
    assert.equal(svg.split('<linearGradient id="tf"').length, 2, preset);
    assert.ok(!/NaN|undefined/.test(svg), preset);
    assert.ok(svg.includes(".tx{fill:url(#tf)}.s{fill:url(#tf);fill-opacity:0.50}"), preset);
    assert.equal(svg, (await build(preset, { gradient: ["#F59E0B", "#E62D42"], shadow: "line" })).svg, `${preset}: deterministic`);
    assert.ok(!(await build(preset, {})).svg.includes("#tf"), preset);
  }));
});
