import assert from "node:assert/strict";
import { test } from "node:test";
import { EXIT_PRESETS } from "../src/exits/index.mjs";
import { buildBanner } from "../src/index.mjs";

const PRESETS = ["encrypt", "erase", "dissolve"];
const PREFIX = { encrypt: "xn", erase: "xe", dissolve: "xv" };
const SECONDS = 1, HOLD = 5;
/** A banner whose exit has `ticks` frames of 0.1 s; `config` = its other blocks. */
const build = (preset, { ticks = 18, options, ...config } = {}) => buildBanner({
  size: { width: 880, height: 240 },
  taglines: ["hello world", "bye"],
  field: { preset: "none" },
  budget: { maxBytes: 0 },
  ...config,
  reveal: { preset: "none", seconds: SECONDS, hold: HOLD, exit: { preset, seconds: ticks / 10, fps: 10, options } },
});

const plain = (s) => s.replace(/<[^>]*>/g, "").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
/** The rows of some <text>s as "x,y" → glyph, x in whole columns. */
function cellsOf(markup, pitch, into = new Map()) {
  for (const [, attrs, body] of markup.matchAll(/<text([^>]*)>(.*?)<\/text>/g)) {
    const at = (name) => (new RegExp(` ${name}="([^"]*)"`).exec(attrs)?.[1] ?? "0").split(" ").map(Number);
    const xs = at("x"), [y] = at("y");
    [...plain(body)].forEach((glyph, n) => {
      if (glyph === " ") return;
      const col = xs.length > 1 ? xs[n] / pitch : xs[0] / pitch + n;
      assert.ok(Math.abs(col - Math.round(col)) < 0.02, `a glyph off the grid: column ${col}`);
      const key = `${Math.round(col)},${y}`;
      assert.ok(!into.has(key), `two glyphs in cell ${key}`);
      into.set(key, glyph);
    });
  }
  return into;
}
/**
 * What an exit shows: films[p] = { line, ticks }, line = tagline p settled and
 * ticks[k] = { settled, drawn } at tick k, each a map of cells.
 */
function read(svg, preset, ticks) {
  const pitch = +/\.tg\{font-size:([\d.]+)px\}/.exec(svg)[1] * 0.6;
  const lines = [...svg.replace(/<mask.*?<\/mask>/s, "").matchAll(/<g class="xs xd(\d)">(.*?)<\/g><\/g>/gs)].map((m) => cellsOf(m[2], pitch));
  const layers = [...svg.matchAll(new RegExp(`<g class="${PREFIX[preset]}(\\d+) (\\w+)" style="animation-delay:([\\d.]+)s">(.*?)</g>`, "g"))];
  return lines.map((line, p) => {
    const film = Array.from({ length: ticks }, () => ({ settled: new Map(), drawn: new Map(), all: new Map() }));
    for (const [, last, look, delay, body] of layers) {
      const from = (+delay - p * (SECONDS + HOLD) - (SECONDS + HOLD - ticks / 10)) * 10;
      if (from < -0.5 || from > ticks) continue; // another tagline's
      assert.ok(Math.abs(from - Math.round(from)) < 0.02);
      assert.ok(Math.round(from) + +last <= ticks, "a layer outlives the slot");
      for (let k = Math.round(from); k < Math.round(from) + +last; k++) {
        cellsOf(body, pitch, film[k].all);
        cellsOf(body, pitch, look === "tx" ? film[k].settled : film[k].drawn);
      }
    }
    return { line, film };
  });
}
const share = (part, whole) => part.size / whole.size;
const ERASED = { cursor: "" }; // without its cursor erase draws settled letters alone

const SHAPES = {
  plain: {},
  "ASCII strokes": { tagline: { font: "standard" } },
  slanted: { tagline: { font: "slant" } },
  "an outline font in ASCII": { tagline: { font: "sans", ink: "ascii" } },
  "a font with a shade shadow": { tagline: { font: "poster", shadow: "shade" } },
  "several lines, at the left": { taglines: ["two\nlines", "one"], tagline: { font: "poster", maxHeight: 0.8, x: 0.1, y: 0.8 } },
  "one letter, at the right": { taglines: ["i"], tagline: { font: "block", x: 0.9 } },
  "wider than the canvas": { tagline: { fill: 1.4, maxHeight: 2 } },
  "a gradient": { tagline: { gradient: ["#22d3ee", "#a855f7"] } },
};

test("the line leaves whole from its own cells, never comes back, and all is gone at the end", async () => {
  for (const preset of PRESETS) for (const [name, config] of Object.entries(SHAPES)) for (const ticks of [1, 2, 3, 7, 18, 40]) {
    const what = `${preset}, ${name}, ${ticks} ticks`;
    const { svg } = await build(preset, { ...config, ticks, options: preset === "erase" ? ERASED : undefined });
    const films = read(svg, preset, ticks);
    assert.equal(films.length, (config.taglines ?? ["", ""]).length, what);
    for (const { line, film } of films) {
      assert.ok(line.size > 0, what);
      assert.deepEqual([...film[0].settled].sort(), [...line].sort(), `${what}: the first frame is not the settled line`);
      film.forEach(({ settled }, k) => {
        for (const [key, glyph] of settled) assert.equal(line.get(key), glyph, `${what}, tick ${k}`);
        if (k) for (const key of settled.keys()) assert.ok(film[k - 1].settled.has(key), `${what}, tick ${k}: a letter came back`);
      });
      if (ticks >= 18 && line.size > 40) assert.ok(share(film.at(-1).all, line) < 0.15, `${what}: ${share(film.at(-1).all, line)} of the line is cut off`);
    }
  }
});

test("frames start with the exit and each ends as the next shows, whatever the tick", async () => {
  for (const [seconds, fps] of [[1.8, 10], [1.3, 7], [0.7, 9.5]]) for (const preset of PRESETS) {
    const { svg } = await buildBanner({
      taglines: ["hello"], field: { preset: "none" }, budget: { maxBytes: 0 },
      reveal: { preset: "none", seconds: 1, hold: 4, exit: { preset, seconds, fps } },
    });
    const ticks = Math.round(seconds * fps), cls = PREFIX[preset];
    for (const [, n, end] of svg.matchAll(new RegExp(`@keyframes ${cls}(\\d+)\\{0%\\{visibility:visible\\}([\\d.]+)%`, "g")))
      assert.ok(Math.abs((+end / 100) * 5 - (+n * seconds) / ticks) < 0.001, `${preset}: a layer of ${n} ticks`);
    for (const [, delay] of svg.matchAll(new RegExp(`class="${cls}\\d+ \\w+" style="animation-delay:([\\d.]+)s"`, "g"))) {
      const k = ((+delay - (5 - seconds)) * ticks) / seconds;
      assert.ok(Math.abs(k - Math.round(k)) < 0.02, `${preset}: a layer starts at tick ${k}`);
    }
  }
});

test("encrypt spreads from the end of the line, is all noise, then thins out", async () => {
  const { svg } = await build("encrypt");
  const [{ line, film }] = read(svg, "encrypt", 18);
  const column = (cells) => [...cells.keys()].reduce((sum, key) => sum + parseInt(key, 10), 0) / cells.size;
  assert.ok(column(film[4].drawn) > column(film[4].settled) + 20);
  const noise = film.findIndex(({ settled }) => !settled.size);
  assert.ok(noise > 5 && noise < 11, `all noise at tick ${noise}`);
  for (let k = 1; k < noise; k++) assert.equal(film[k].all.size, line.size, `tick ${k}: a cell is blank before all is noise`);
  for (const k of [noise, noise + 1]) assert.deepEqual([...film[k].drawn.keys()].sort(), [...line.keys()].sort());
  for (let k = noise + 2; k < 18; k++) assert.ok(film[k].all.size <= film[k - 1].all.size);
  assert.ok(film[14].all.size < 0.6 * line.size);
  // the noise cycles until the line is locked
  const changed = [...film[noise - 1].drawn].filter(([key, glyph]) => film[noise - 3].drawn.has(key) && film[noise - 3].drawn.get(key) !== glyph);
  assert.ok(changed.length > 0.5 * film[noise - 3].drawn.size);
});

test("encrypt draws its noise from the pool", async () => {
  const { svg } = await build("encrypt", { options: { spread: 0, noiseAlpha: 0.5 } });
  assert.match(svg, /\.xnn\{fill:rgb\([^)]*\/ 0\.50\)\}/);
  const { svg: own } = await buildBanner({
    taglines: ["hello"], field: { preset: "none" }, budget: { maxBytes: 0 },
    reveal: { preset: "none", seconds: 1, hold: 5, pool: "x y z", exit: { preset: "encrypt" } },
  });
  const [{ film }] = read(own, "encrypt", 18);
  assert.deepEqual([...new Set(film.flatMap(({ drawn }) => [...drawn.values()]))].sort(), ["x", "y", "z"]);
});

test("erase takes whole letters, from the last to the first and the last line first", async () => {
  // full-width letters with blank columns between them, so a letter can be told by its columns
  const { svg } = await build("erase", { taglines: ["ab cd", "xy\nzw"], tagline: { font: "blocks", maxHeight: 0.8 }, options: ERASED });
  const films = read(svg, "erase", 18);
  const letters = (cells) => {
    const cols = [...new Set([...cells.keys()].map((key) => parseInt(key, 10)))].sort((a, b) => a - b);
    return cols.filter((c, i) => c - 1 !== cols[i - 1]).length;
  };
  const counts = films[0].film.map(({ settled }) => letters(settled));
  assert.deepEqual([...new Set(counts)], [4, 3, 2, 1, 0]);
  const right = films[0].film.map(({ settled }) => Math.max(-1, ...[...settled.keys()].map((key) => parseInt(key, 10))));
  for (let k = 1; k < 18; k++) assert.ok(right[k] <= right[k - 1]);
  // slowly at first: the first letter it takes is followed by a longer wait than the later ones
  const left = (n) => counts.filter((c) => c === n).length;
  assert.ok(left(3) > left(1), `${counts}`);

  const rows = ({ settled }) => new Set([...settled.keys()].map((key) => key.split(",")[1]));
  const whole = rows(films[1].film[0]).size;
  const step = films[1].film.findIndex((frame) => rows(frame).size < whole);
  assert.equal(rows(films[1].film[step]).size, whole / 2);
  const upper = [...films[1].line].filter(([key]) => rows(films[1].film[step]).has(key.split(",")[1]));
  assert.deepEqual([...films[1].film[step].settled].sort(), upper.sort(), "the first line is still whole when the last one is gone");
});

test("erase's cursor stands behind the letters left, is alone at the end and blinks", async () => {
  const { svg } = await build("erase", { tagline: { font: "poster" }, options: { cursor: "@" } });
  const [{ line, film }] = read(svg, "erase", 18);
  const split = ({ all }) => [true, false].map((mine) => [...all].filter(([, glyph]) => (glyph === "@") === mine).map(([key]) => parseInt(key, 10)));
  const rows = new Set([...line.keys()].map((key) => key.split(",")[1])).size;
  const alone = film.findIndex((frame) => !split(frame)[1].length);
  assert.ok(alone > 10 && alone < 17);
  film.forEach((frame, k) => {
    const [cursor, letters] = split(frame);
    if (k === 16) return assert.equal(cursor.length, 0, "the blink");
    assert.ok(cursor.length >= rows, `tick ${k}`);
    assert.equal(new Set(cursor).size, 1);
    assert.ok(cursor[0] > Math.max(-1, ...letters), `tick ${k}: the cursor is among the letters`);
  });
  const { svg: none } = await build("erase", { tagline: { font: "poster" }, options: ERASED });
  assert.doesNotMatch(none, /@</);
});

test("dissolve runs along the line in the order of the reveal, through thinner glyphs", async () => {
  const config = { taglines: ["mmmmm"], tagline: { font: "poster", shadow: "none" } };
  const { svg } = await build("dissolve", config);
  const [{ line, film }] = read(svg, "dissolve", 18);
  const column = ({ settled }) => [...settled.keys()].reduce((sum, key) => sum + parseInt(key, 10), 0) / settled.size;
  assert.ok(column(film[8]) > column(film[0]) + 5);
  for (let k = 1; k < 18; k++) assert.ok(film[k].all.size <= film[k - 1].all.size);
  const seen = new Map(); // a solid cell's glyphs in time
  for (const { all } of film) for (const [key, glyph] of all) if (line.get(key) === "█" && seen.get(key)?.at(-1) !== glyph) seen.set(key, [...(seen.get(key) ?? []), glyph]);
  assert.deepEqual([...new Set([...seen.values()].map((s) => s.join("")))], ["█▒░·"]);

  // all at once, the cells go by their rank in the tile alone, the last ones on a grid of its size
  const { svg: once } = await build("dissolve", { ...config, options: { stagger: 0, matrix: 4 } });
  const [{ film: flat }] = read(once, "dissolve", 18);
  const last = flat.findLast(({ settled }) => settled.size).settled;
  assert.ok(new Set([...last.keys()].map((key) => parseInt(key, 10) % 4)).size <= 2);
  const { svg: random } = await build("dissolve", { ...config, options: { order: "random" } });
  assert.notEqual(random, svg);
});

test("the field closes in behind the letters", async () => {
  const field = { preset: "stars", fps: 1, loopSeconds: 2, stillAt: 1 };
  for (const preset of PRESETS) {
    const { svg } = await build(preset, { field, taglines: ["hello", "two\nlines"], tagline: { maxHeight: 0.8 } });
    const name = `${PREFIX[preset]}k`;
    for (const p of [0, 1]) {
      assert.ok(svg.includes(`#cut .xs.xd${p}{animation-name:xk,${name}${p}}`), preset);
      const film = new RegExp(`@keyframes ${name}${p}\\{(.*?\\})\\}`).exec(svg)[1];
      const stops = [...film.matchAll(/([\d.]+)%\{([^}]*)\}/g)].map((m) => [+m[1], m[2]]);
      assert.deepEqual(stops[0], [0, preset === "encrypt" ? "opacity:1" : "clip-path:none"], preset);
      assert.ok(stops.length > 4 && stops[1][0] >= ((SECONDS + HOLD - 1.8) / 12) * 100, preset);
      const ids = stops.flatMap(([, decl]) => /url\(#(.*?)\)/.exec(decl)?.[1] ?? []);
      for (const id of ids) assert.equal(svg.split(`<clipPath id="${id}">`).length, 2, id);
      const reduced = /@media \(prefers-reduced-motion:reduce\)\{(.*)\}/.exec(svg)[1];
      assert.ok(reduced.includes(`#cut .xs.xd${p}`) && reduced.includes(`[class^=${PREFIX[preset]}]`), preset);
    }
    const { svg: bare } = await build(preset, { field, tagline: { knockout: 0 } });
    assert.ok(!bare.includes("clipPath") && !bare.includes(`${name}0`), preset);
  }
});

test("options are checked", async () => {
  for (const [preset, options, message] of [
    ["encrypt", { spread: -1 }, /reveal\.exit\.options\.spread/],
    ["encrypt", { noiseAlpha: 2 }, /reveal\.exit\.options\.noiseAlpha/],
    ["encrypt", { lanes: 3 }, /unknown option "reveal\.exit\.options\.lanes" for exit preset "encrypt"/],
    ["erase", { cursor: "ab" }, /reveal\.exit\.options\.cursor: must be one character or ""/],
    ["erase", { cursor: "\n" }, /reveal\.exit\.options\.cursor/],
    ["erase", { pause: 1.5 }, /reveal\.exit\.options\.pause/],
    ["dissolve", { matrix: 3 }, /reveal\.exit\.options\.matrix/],
    ["dissolve", { order: "wave" }, /reveal\.exit\.options\.order/],
    ["dissolve", { stagger: -0.1 }, /reveal\.exit\.options\.stagger/],
  ]) await assert.rejects(build(preset, { options }), message);
  await assert.rejects(build("erase", { options: { cursor: "語" } }), /no glyph for/);
});

test("extremes of the options still leave nothing behind", async () => {
  for (const [preset, options] of [
    ["encrypt", { spread: 0 }], ["encrypt", { spread: 5000, noiseAlpha: 0 }],
    ["erase", { ...ERASED, pause: 0 }], ["erase", { ...ERASED, pause: 1 }],
    ["dissolve", { stagger: 1, matrix: 8 }], ["dissolve", { stagger: 0, matrix: 2, order: "random" }],
  ]) for (const ticks of [2, 18]) {
    const { svg } = await build(preset, { options, ticks });
    for (const { line, film } of read(svg, preset, ticks)) assert.equal(film[0].settled.size, line.size, `${preset} ${JSON.stringify(options)}`);
  }
});

test("the same config gives the same bytes, and an exit stays light", async () => {
  const banner = (exit) => buildBanner({ taglines: ["hello world", "ascii banner", "make it yours"], field: { preset: "stars", fps: 1, loopSeconds: 2, stillAt: 1 }, reveal: { exit } });
  const bytes = ({ svg }) => Buffer.byteLength(svg);
  const without = bytes(await banner({ preset: "none" }));
  for (const [preset, kilobytes] of [["encrypt", 50], ["erase", 35], ["dissolve", 50]]) {
    const [a, b] = [await banner({ preset }), await banner({ preset })];
    assert.equal(a.svg, b.svg);
    assert.ok(bytes(a) - without < kilobytes * 1000, `${preset}: ${bytes(a) - without} bytes`);
  }
});

test("every exit takes several lines in every kind of font, the last one short of the others or not", async () => {
  for (const font of ["sans", "brush", "horror", "ansi-shadow", "standard", "blocks-3d"])
    for (const preset of Object.keys(EXIT_PRESETS)) {
      const { svg } = await buildBanner({
        taglines: ["two\nlines", "- _ -"], tagline: { font }, field: { preset: "none" }, budget: { maxBytes: 0 },
        reveal: { preset: "none", seconds: 0.5, hold: 1, exit: { preset, seconds: 0.6 } },
      });
      assert.doesNotMatch(svg, /NaN|undefined|Infinity/, `${font} ${preset}`);
    }
});
