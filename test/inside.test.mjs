import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfigError, resolveConfig } from "../src/config.mjs";
import { EXIT_PRESETS } from "../src/exits/index.mjs";
import { FIELD_PRESETS } from "../src/fields/index.mjs";
import { buildBanner } from "../src/index.mjs";
import { REVEAL_PRESETS } from "../src/reveals/index.mjs";

const SHORT = { fps: 2, loopSeconds: 1 };
const config = (field, own = {}) => ({
  size: { width: 440, height: 120 }, taglines: ["Hi", "yo"], budget: { maxBytes: 0 },
  field: { preset: "stars", fps: 1, loopSeconds: 2, stillAt: 1 }, reveal: { preset: "none", seconds: 1, hold: 1 }, ...own,
  tagline: { font: "sans", ...own.tagline, field: { ...SHORT, ...field } },
});
const build = async (field, own) => (await buildBanner(config(field, own))).svg;
const frames = (svg) => [...svg.matchAll(/<g class="lf(?: lfs)?" style="animation-delay:([\d.]+)s">(.*?)<\/g>/g)].map(([, at, body]) => ({ at: +at, body }));
const classes = (s) => new Set([...s.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(" ")));

test("every field preset shows through the letters of every reveal and exit", async () => {
  for (const preset of Object.keys(FIELD_PRESETS)) {
    const svg = await build({ preset });
    assert.equal(frames(svg).length, SHORT.fps * SHORT.loopSeconds, preset);
    assert.match(svg, /<g mask="url\(#ink\)"><rect class="lf0"/);
  }
  for (const reveal of Object.keys(REVEAL_PRESETS))
    for (const exit of Object.keys(EXIT_PRESETS)) {
      const own = { reveal: { preset: reveal, seconds: 1, hold: 1, exit: { preset: exit, seconds: 0.5 } } };
      const painted = await build({ preset: "waves" }, own), plain = await build({ preset: "none" }, own);
      // the mask holds what the plain banner draws, letter for letter
      const ink = /<mask id="ink"[^>]*>([\s\S]*?)<\/mask><\/defs>/.exec(painted)[1];
      const bare = (s) => s.replace(/ fill="#\w+"/g, "");
      assert.ok(bare(plain).includes(bare(ink)), `${reveal} + ${exit}`);
      // and no class of the paint is one of theirs
      const paint = classes(/<g mask="url\(#ink\)">([\s\S]*?)\n<\/g><\/g>/.exec(painted)[1]);
      for (const c of paint) assert.ok(!classes(plain).has(c), `class ${c} is taken by ${reveal} + ${exit}`);
    }
});

test("an exit takes the letters away at once, however long it keeps the field out of their place", async () => {
  const svg = await build({ preset: "waves" }, { reveal: { preset: "none", seconds: 1, hold: 2, exit: { preset: "infall", seconds: 1 } } });
  assert.match(svg, /#cut \.xs\{animation-name:xk\}/);
  assert.doesNotMatch(svg, /[^#\w]mask \.xs/); // it would hold the letters of #ink as well
});

test("the letters are a white mask, and the knockout's rule leaves it alone", async () => {
  const svg = await build({ preset: "waves" }, { accent: "#123456", tagline: { font: "marquee" }, reveal: { preset: "scramble", seconds: 1, hold: 1 } });
  assert.match(svg, /\.tx\{fill:#ffffff\}\.s\{fill:rgb\(255 255 255 \/ 0\.50\)\}/);
  assert.match(svg, /\.nz\{fill:rgb\(255 255 255 \/ 0\.65\)\}/);
  assert.match(svg, /\n#cut text\{fill:#000/);
  assert.doesNotMatch(svg, /\bmask text\{/);
  assert.match(svg, /\.lf0\{fill:#123456;fill-opacity:0\.35\}/);
});

test("colours replace the shades of one, darkest first", async () => {
  const svg = await build({ preset: "waves", colors: ["#000001", "#000002", "#000003"] });
  assert.match(svg, /\.lf0\{fill:#000001\}\.lfg\{fill:none\}\.lfo\{fill:#000002\}\.lf1\{stroke:#000002\}\.lf2\{stroke:#000003\}/);
  assert.doesNotMatch(svg, /class="lf3"/);
});

test("the colours lie on one another, each brighter one within the last", async () => {
  const dots = (d) => {
    const lit = new Set();
    for (const [, x, y, rest] of d.matchAll(/M(\d+) (\d+)((?:h\d+|m\d+ 0)*)/g)) {
      let at = +x;
      for (const [, op, n] of rest.matchAll(/(h|m)(\d+)/g)) {
        if (op === "h") for (let k = 0; k < +n; k++) lit.add(`${at + k},${y}`);
        at += +n;
      }
    }
    return lit;
  };
  const svg = await build({ preset: "waves", dither: 0 });
  for (const { body } of frames(svg)) {
    const layers = [...body.matchAll(/<path class="lf(\d)" d="([^"]*)"\/>/g)];
    assert.deepEqual(layers.map((m) => +m[1]), layers.map((_, i) => i + 1)); // in order, none skipped below a brighter one
    layers.slice(1).forEach((m, i) => {
      const under = dots(layers[i][2]);
      assert.ok([...dots(m[2])].every((dot) => under.has(dot)), "every brighter dot lies on a dimmer one");
    });
  }
});

test("fps 0 is one still frame, and reduced motion shows one of a flipbook", async () => {
  const still = await build({ preset: "waves", fps: 0 });
  assert.doesNotMatch(still, /class="lf"|@keyframes lfk/);
  assert.match(still, /<path class="lf1"/);
  const svg = await build({ preset: "waves" });
  assert.equal((svg.match(/class="lf lfs"/g) ?? []).length, 1);
  assert.match(svg, /prefers-reduced-motion:reduce\)\{[^{]*\.lf\{animation:none\}.*\.lfs\{visibility:visible\}/);
});

test("without it, and without taglines, nothing of it is drawn", async () => {
  assert.doesNotMatch(await build({ preset: "none" }), /lf\d|id="ink"/);
  assert.doesNotMatch(await build({ preset: "waves" }, { taglines: [] }), /class="lf|id="ink"/);
});

test("fire burns in every letter, down to the baseline", async () => {
  const svg = await build({ preset: "fire" }, { taglines: ["mmmm"] });
  const rows = Math.max(...[...frames(svg)[0].body.matchAll(/M\d+ (\d+)/g)].map((m) => +m[1]));
  for (const { body } of frames(svg)) {
    const low = [...body.matchAll(/M(\d+) (\d+)h/g)].filter((m) => +m[2] === rows);
    assert.ok(low.length, "the bottom row is lit");
  }
});

test("what cannot work is said", () => {
  const rejects = (tagline, message) =>
    assert.throws(() => resolveConfig({ tagline }), (e) => e instanceof ConfigError && message.test(e.message), String(message));
  const field = { preset: "rain" };
  rejects({ field: { preset: "firee" } }, /^tagline\.field\.preset: must be one of waves, /);
  rejects({ field: { preset: "rain", options: { width: 1 } } }, /^tagline\.field\.options\.width: unknown option for preset "rain".*it belongs to .*"fire"/);
  rejects({ field: { colors: ["#111111", "#222222"] } }, /^tagline\.field\.colors: needs tagline\.field\.preset/);
  rejects({ field: { ...field, colors: ["#111111"] } }, /^tagline\.field\.colors: must hold 2 to 8/);
  rejects({ field: { ...field, fps: 7, loopSeconds: 0.5 } }, /^tagline\.field\.fps: fps × loopSeconds/);
  rejects({ field: { preset: "waves", options: { waves: [] } } }, /^tagline\.field\.options\.waves: needs at least one wave$/);
  rejects({ field: { ...field, dither: 3 } }, /^tagline\.field\.dither: /);
  rejects({ field: { ...field, dot: 0 } }, /^tagline\.field\.dot: /);
  rejects({ field, gradient: ["#111111", "#222222"] }, /^tagline\.gradient: has no effect with tagline\.field/);
  rejects({ field, shadowColor: "#111111" }, /^tagline\.shadowColor: has no effect with tagline\.field/);
  rejects({ field: { ...field, colors: ["#111111", "#222222"] }, color: "#111111" }, /^tagline\.color: has no effect with tagline\.field\.colors/);
  assert.equal(resolveConfig({ tagline: { field, color: "#111111" } }).tagline.color, "#111111");
});

test("a config with a field or a gradient in its letters resolves to itself", () => {
  for (const tagline of [{ field: { preset: "fire", colors: ["#111111", "#222222"] } }, { field: { preset: "rain" } }, { gradient: ["#111111", "#222222"] }]) {
    const once = resolveConfig({ tagline });
    assert.deepEqual(resolveConfig(once), once);
  }
});

test("a line behind a mask of its own moves until it has settled: Chromium repaints no mask for what moves in a mask inside it", async () => {
  const masked = [];
  for (const preset of Object.keys(REVEAL_PRESETS)) {
    const svg = await build({ preset: "waves" }, { taglines: ["Hi"], reveal: { preset, seconds: 0.5, hold: 0.5 } });
    for (const [, cls] of svg.matchAll(/<g class="(\w+) \w+" mask="url\(#\w+0\)">/g)) {
      masked.push(preset);
      assert.match(svg, new RegExp(`@keyframes ${cls}\\{0%\\{transform:none;animation-timing-function:linear\\}49\\.999%\\{transform:translateX\\(\\.01px\\)\\}50\\.000%`), preset);
    }
  }
  assert.deepEqual([...new Set(masked)].sort(), ["dissolve", "wipe"]);
});

test("its loop is as long as told, to the last digit: rounded, it would end on a blank", async () => {
  const svg = await build({ preset: "waves", fps: 8, loopSeconds: 1.875 });
  assert.match(svg, /animation:lfk 1\.875s /);
  assert.equal(frames(svg).length, 15);
});

test("beside the letters there is one colour out of the middle, clear of the letters themselves", async () => {
  const svg = await build({ preset: "waves", colors: ["#000001", "#000002", "#000003", "#000004", "#000005"] }, { taglines: ["Hi"], reveal: { preset: "none", seconds: 0.5, hold: 0.5 } });
  assert.match(svg, /\.lfo\{fill:#000003\}/);
  const [, x0, y0, sx, sy] = /<g class="lfg" transform="translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+) ([\d.]+)\)">/.exec(svg).map(Number);
  const boxes = [.../<path class="lfo" d="([^"]*)"/.exec(svg)[1].matchAll(/M(-?\d+) (-?[\d.]+)h(\d+)V(-?[\d.]+)H-?\d+z/g)]
    .map(([, x, top, w, bottom]) => ({ l: x0 + x * sx, r: x0 + (+x + +w) * sx, t: y0 + top * sy, b: y0 + bottom * sy }));
  const beside = (x, y) => boxes.some((b) => x > b.l && x < b.r && y > b.t && y < b.b);
  const font = +/\.tg\{font-size:([\d.]+)px\}/.exec(svg)[1], left = +/<mask id="ink"[^>]*><g transform="translate\(([\d.]+)\)">/.exec(svg)[1];
  let cells = 0;
  for (const [, y, row] of svg.matchAll(/<text class="tg tx" y="([\d.]+)">([^<]*)<\/text>/g))
    [...row].forEach((c, i) => {
      if (c === " ") return;
      cells++;
      for (const dy of [-0.65, 0, 0.65]) assert.ok(!beside(left + (i + 0.5) * font * 0.6, +y + dy * font), "under a letter's ink");
    });
  assert.ok(cells > 20);
  for (const [x, y] of [[1, 1], [439, 1], [1, 119], [439, 119], [220, 3], [left - 4, 60]]) assert.ok(beside(x, y), `${x} ${y}`);
});
