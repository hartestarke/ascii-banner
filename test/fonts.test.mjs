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
import { stackLines } from "../src/layout.mjs";
import { linesOf } from "../src/lines.mjs";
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
/** Taglines set in one font: the lines of each, with their shadows. */
const set = (font, taglines, tagline = resolveConfig({ tagline: { font } }).tagline) => {
  const f = face(font);
  return layTaglines(taglines.map((text) => linesOf(text, tagline)), () => ({ face: f, missing: new Set() }));
};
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
  rejects({ gradient: ["#ffffff"] }, /tagline\.gradient/);
  rejects({ color: "#111111", gradient: ["#ffffff", "#000000"] }, /not both/);
  const t = resolveConfig({ tagline: { font: "./My.TTF" } }).tagline;
  assert.deepEqual([t.rows, t.ink, t.shadow], [OUTLINE_DEFAULTS.rows, OUTLINE_DEFAULTS.ink, null]);
});

test("a shadow asked for takes the place of the one drawn in", () => {
  const rows = (own) => {
    const { tagline } = resolveConfig({ tagline: { font: "ansi-shadow", ...own } });
    return set("ansi-shadow", ["L"], tagline)[0][0].rows;
  };
  assert.deepEqual(rows({}).slice(-2), ["███████╗", "╚══════╝"]);
  assert.deepEqual(rows({ shadow: "none" }).slice(-2).map((r) => r.trimEnd()), ["██", "███████"]);
  assert.match(rows({ shadow: "shade" }).join(""), /^[ █░]+$/);
});

test("lines keep apart when the shadow between them is taken away", async () => {
  const { svg } = await buildBanner({ taglines: ["Joy\nFull"], tagline: { font: "ansi-shadow", shadow: "none" }, field: { preset: "none" }, reveal: { preset: "none" } });
  const ys = [...svg.matchAll(/<text class="tg tx" y="([\d.]+)"/g)].map((m) => +m[1]);
  assert.equal(ys.length, 10); // five rows a line, and a wider step between the two
  assert.ok(ys[5] - ys[4] > 1.5 * (ys[4] - ys[3]));
});

test("spaces round a line keep their width", () => {
  const f = face("sans"), plain = lay(f, "you").rows[0].length;
  const [before, after] = [lay(f, "  you"), lay(f, "you  ")];
  assert.ok(before.rows.every((r) => !r.slice(0, 6).trim()) && before.rows[0].length > plain + 6);
  assert.equal(before.rows[0].length, after.rows[0].length);
});

test("a character with an empty glyph, or too fine a one, is told apart from one that is missing", () => {
  const neon = face("neon", { rows: 3 }), missing = new Set();
  neon.lay("§1 .語", missing, "");
  assert.deepEqual([[...neon.blank], [...neon.fine], [...missing]], [["§"], ["."], ["語"]]);
});

// sans.ttf with the glyph of `ch` overwritten by a composite of `parts`.
function patched(name, ch, parts) {
  const bytes = Buffer.from(readFileSync(SANS));
  const tables = {};
  for (let i = 0; i < bytes.readUInt16BE(4); i++) tables[bytes.toString("latin1", 12 + i * 16, 16 + i * 16)] = bytes.readUInt32BE(20 + i * 16);
  const gid = (c) => loadTrueType(SANS).gid(c.codePointAt(0));
  const long = bytes.readInt16BE(tables.head + 50) === 1, at = tables.loca + gid(ch) * (long ? 4 : 2);
  let o = tables.glyf + (long ? bytes.readUInt32BE(at) : bytes.readUInt16BE(at) * 2);
  bytes.writeInt16BE(-1, o);
  o += 10;
  parts.forEach(({ of, scale }, i) => {
    const more = i < parts.length - 1 ? 0x20 : 0;
    o = bytes.writeUInt16BE(0x02 | more | (scale ? 0x08 : 0), o);
    o = bytes.writeUInt16BE(gid(of), o);
    o = bytes.writeUInt16BE(0, o);
    if (scale) o = bytes.writeInt16BE(scale * 16384, o);
  });
  return file(name, bytes);
}

test("a glyph made of itself, or far larger than the capitals, ends in an error and not in a hang", () => {
  const loop = patched("loop.ttf", "g", Array(8).fill({ of: "g" }));
  assert.throws(() => lay(face(loop), "go"), (e) => e instanceof ConfigError && /damaged: a glyph of more than/.test(e.message));
  const tiny = patched("tiny.ttf", "H", [{ of: "I", scale: 0.005 }]);
  assert.throws(() => lay(face(tiny), "go"), (e) => e instanceof ConfigError && /over 40 times as large as its H/.test(e.message));
});

test("a cast shadow walks round the letter's right and lower edges", () => {
  const spans = [[0, 3]];
  const L = { rows: ["██ ", "██ ", "███"], spans };
  assert.deepEqual(castShadow(L, "line").rows, ["██╗ ", "██║ ", "███╗", "╚══╝"]);
  assert.deepEqual(castShadow(L, "shade").rows, ["██  ", "██░ ", "███ ", " ░░░"]);
  assert.deepEqual(castShadow(L, "line").spans, [[0, 4]]);
});

test("lines share one baseline, with no more room above than the tallest needs", () => {
  const laid = (...taglines) => set("sans", taglines).map(([l]) => l.rows);
  const [low, high] = laid("no", "do");
  assert.equal(low.length, high.length);
  assert.ok(!low[0].trim() && high[0].trim());
  assert.ok(laid("no")[0][0].trim());
});

test("lines of one tagline never touch", () => {
  const stacked = (font, text) => stackLines(set(font, [text]), 0)[0];
  for (const [font, text] of [["slab", "Burn\nafter"], ["poster", "Joy\nFull"], ["slab", "Joy\nBill"]]) {
    const { rows, lines } = stacked(font, text);
    const below = lines[1].from, [over, under] = [rows[below - 1], rows[below]];
    assert.ok([...over].every((c, i) => c === " " || !under.slice(Math.max(0, i - 1), i + 2).trim()), `${font} ${text}`);
  }
  // Nothing to keep apart: no row is spent.
  const { rows, lines } = stacked("sans", "Hi\nno");
  assert.equal(lines[1].from, lines[0].height);
  assert.ok(rows.length <= 2 * lines[0].height);
});

test("marks ANSI Shadow lacks are as tall as its letters", () => {
  const f = face("ansi-shadow");
  assert.deepEqual(lay(f, "|").rows, ["██╗", "██║", "██║", "██║", "██║", "╚═╝"]);
  assert.equal(lay(f, "{A}").rows.length, lay(f, "A").rows.length);
});

test("noise under a gradient has the colour of the row it stands in for", async () => {
  for (const [preset, cls] of [["scramble", "st"], ["decrypt", "dcn"]]) {
    const { svg } = await buildBanner({
      taglines: ["HELLO\nWORLD"], tagline: { font: "sans", gradient: ["#00cc00", "#0000ff"] }, field: { preset: "none" }, reveal: { preset, seconds: 1, hold: 1 },
    });
    const fills = [...svg.matchAll(new RegExp(`<g class="${cls}" fill="#00(..)(..)">`, "g"))].map((m) => [parseInt(m[1], 16), parseInt(m[2], 16)]);
    assert.ok(fills.length > 10 && fills[0][0] > 190 && fills.at(-1)[1] > 230, preset);
    assert.ok(!/\.(nz|dcz)\{fill:/.test(svg), preset);
  }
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

test("runs of a gradient are tspans, since WebKit draws none of it inside an <a>", async () => {
  const stops = ["#2D8CE6", "#DB2777"];
  const base = { size: { width: 440, height: 120 }, taglines: ["hi"], budget: { maxBytes: 0 }, reveal: { preset: "infall", seconds: 1, hold: 2, fps: 4, exit: { preset: "infall", fps: 4 } } };
  const field = { preset: "waves", fps: 1, loopSeconds: 2, stillAt: 1 };
  const runs = async (o) => {
    const { svg } = await buildBanner({ ...base, field, ...o });
    return { a: (svg.match(/<a[ >]/g) ?? []).length, tspan: (svg.match(/<tspan[ >]/g) ?? []).length };
  };
  const both = await runs({ field: { ...field, gradient: stops }, tagline: { font: "marquee", gradient: stops } });
  assert.equal(both.a, 0);
  assert.ok(both.tspan > 0);
  const flat = await runs({ tagline: { font: "marquee" } });
  assert.equal(flat.tspan, 0);
  assert.ok(flat.a > 0);
});
