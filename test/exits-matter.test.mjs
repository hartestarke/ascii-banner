import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import template from "../banner.config.mjs";
import { buildBanner } from "../src/index.mjs";

const EXITS = { crumble: "xc", burn: "xb", wind: "xw" };
const FONTS = {
  "ansi-shadow": {}, poster: { font: "poster" }, brush: { font: "brush" }, standard: { font: "standard" }, banner: { font: "banner" },
  ascii: { font: "sans", ink: "ascii" }, shadowed: { font: "sans", shadow: "shade" }, "blocks-3d": { font: "blocks-3d" },
};
const SECONDS = 0.5, HOLD = 2;

const build = (preset, { options = {}, seconds = 1.8, fps = 10, ...config } = {}) => buildBanner({
  size: { width: 880, height: 240 }, taglines: ["hello"], field: { preset: "none" }, ...config,
  reveal: { preset: "none", seconds: SECONDS, hold: HOLD, exit: { preset, seconds, fps, options } },
  budget: { maxBytes: 0 },
});

const unescape = (s) => s.replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
/** Glyphs of some <text> rows as [{ x, y, c, cls }], x and y in px of the canvas. */
function glyphs(rows, dx, pitch) {
  return [...rows.matchAll(/<text class="([^"]*)"(?: x="([-\d.]+)")? y="([-\d.]+)">(.*?)<\/text>/g)].flatMap(([, cls, x, y, body]) =>
    [...unescape(body)].flatMap((c, i) => (c === " " ? [] : [{ x: dx + +(x ?? 0) + (i + 0.5) * pitch, y: +y, c, cls }])));
}
/** The settled lines and the exit's frames, per tagline: { settled, frames: [{ at, still, loose }] }. */
function film(svg, preset) {
  const pitch = +/\.tg\{font-size:([\d.]+)px\}/.exec(svg)[1] * 0.6;
  const overlay = svg.slice(svg.indexOf("</defs>"));
  const lefts = [...overlay.matchAll(/<g transform="translate\(([-\d.]+)\)">/g)].map((m) => ({ at: m.index, x: +m[1] }));
  const groups = overlay.split(/(?=<g transform="translate\()/).slice(1);
  const n = lefts.length / 2; // the reveal's groups, then the exit's
  return Array.from({ length: n }, (_, p) => ({
    settled: glyphs(groups[p].replaceAll("tg tx", "tx"), lefts[p].x, pitch),
    frames: [...groups[n + p].matchAll(new RegExp(`<g class="${EXITS[preset]}f" style="animation-delay:([\\d.]+)s">(.*?)</g>`, "g"))].map(([, at, body]) => {
      const all = glyphs(body, lefts[n + p].x, pitch);
      return { at: +at, still: all.filter((g) => g.cls === "tx"), loose: all.filter((g) => g.cls !== "tx"), all };
    }),
  }));
}
const key = (g) => `${Math.round(g.x * 10)} ${g.y} ${g.c}`;
const mean = (list, axis) => list.reduce((s, g) => s + g[axis], 0) / list.length;

for (const preset of Object.keys(EXITS)) {
  test(`${preset}: the line comes apart from where it stood, and nothing is left`, async () => {
    for (const [name, tagline] of Object.entries(FONTS)) {
      const { svg } = await build(preset, { tagline });
      const [{ settled, frames }] = film(svg, preset);
      const places = new Set(settled.map(key));
      assert.ok(Math.abs(frames[0].at - (SECONDS + HOLD - 1.8)) < 0.001, name);
      assert.ok(frames[0].still.length > 0.6 * settled.length, `${name}: ${frames[0].still.length} of ${settled.length}`);
      frames.forEach(({ still }, k) => {
        assert.ok(still.every((g) => places.has(key(g))), `${name} ${k}: a still glyph moved`);
        if (k) assert.ok(still.length <= frames[k - 1].still.length, `${name} ${k}: a letter came back`);
      });
      const last = frames.at(-1);
      assert.equal(last.still.length, 0, name);
      assert.ok(frames.length < 18 || last.all.length < 0.45 * settled.length, `${name}: ${last.all.length} of ${settled.length} in the last frame`);
      assert.ok(last.all.every((g) => !g.cls.endsWith("2")), `${name}: full light in the last frame`);
    }
  });

  test(`${preset}: odd lines and any number of frames`, async () => {
    const odd = [
      { taglines: ["i"] }, { taglines: ["i"], tagline: { font: "poster", maxHeight: 0.9 } }, { taglines: ["two\nlines", "one"], tagline: { maxHeight: 0.8 } },
      { taglines: ["wide line"], tagline: { fill: 1.3, maxHeight: 2 } }, { tagline: { x: 0 } }, { tagline: { x: 1, y: 1 } }, { tagline: { y: 0 } },
      { size: { width: 880, height: 480 }, tagline: { height: 200, width: "half" } },
      { seconds: 0.1 }, { seconds: 2, fps: 20 },
    ];
    for (const config of odd) {
      const { svg } = await build(preset, config);
      assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
      const lines = film(svg, preset), { height } = { height: 240, ...config.size };
      assert.equal(lines.length, (config.taglines ?? [""]).length);
      for (const { frames } of lines) {
        assert.ok(frames.length >= 1 && frames.length <= Math.round((config.seconds ?? 1.8) * (config.fps ?? 10)));
        if (!config.tagline?.fill) assert.ok(frames.every(({ all }) => all.every((g) => g.y > 0 && g.y < height)), JSON.stringify(config));
      }
    }
  });

  test(`${preset}: a line drawn in letters stays letters`, async () => {
    const blocks = (list) => list.filter((g) => g.c >= "▀" && g.c <= "▟").length;
    const frames = async (tagline) => film((await build(preset, { tagline })).svg, preset)[0].frames.flatMap((f) => f.loose);
    assert.equal(blocks(await frames(FONTS.standard)), 0);
    assert.equal(blocks(await frames(FONTS.ascii)), 0);
    assert.ok(blocks(await frames(FONTS.poster)) > 0);
  });

  test(`${preset}: the same build twice, another film for the same line further on`, async () => {
    const config = { taglines: ["same", "same"] };
    const [a, b] = await Promise.all([build(preset, config), build(preset, config)]);
    assert.equal(a.svg, b.svg);
    const [one, two] = film(a.svg, preset);
    assert.notDeepEqual(one.frames[6].loose, two.frames[6].loose);
  });

  test(`${preset}: drawn in the letters' own colours, stopped by reduced motion`, async () => {
    const { svg } = await build(preset, { tagline: { gradient: ["#E0260B", "#FFD23F"] } });
    const cls = EXITS[preset];
    assert.match(svg, new RegExp(`\\.${cls}2\\{fill:url\\(#tf\\);fill-opacity:1\\.00\\}`));
    assert.doesNotMatch(svg.replace(/<style>.*<\/style>/s, ""), / fill="/);
    assert.ok(/prefers-reduced-motion:reduce\)\{(.*)\}/.exec(svg)[1].includes(`.${cls}f`));
  });

  test(`${preset}: weighs about what infall does, burn a quarter more for its flames`, async () => {
    const weigh = async (exit) => (await buildBanner({ ...template, reveal: { ...template.reveal, exit: { preset: exit } } })).stats.rawBytes;
    const [plain, infall, own] = await Promise.all(["none", "infall", preset].map(weigh));
    assert.ok(own - plain < (preset === "burn" ? 1.25 : 1.1) * (infall - plain), `${own - plain} bytes against ${infall - plain}`);
  });
}

test("crumble: a piece falls ever faster, the sooner the harder gravity pulls", async () => {
  // a chunk larger than its letter: the letter comes down as one, high over a far floor
  const fall = async (gravity) => {
    const { svg } = await build("crumble", { options: { chunk: 60, gravity }, taglines: ["l"], fps: 20, size: { width: 880, height: 480 }, tagline: { height: 200, font: "poster" } });
    const y = film(svg, "crumble")[0].frames.map(({ all }) => mean(all, "y"));
    const from = y.findIndex((v) => v > y[0] + 3), to = y.findIndex((v) => v > 430);
    return y.slice(from, to);
  };
  const [light, even, heavy] = [await fall(0.5), await fall(1), await fall(3)];
  assert.ok(light.length > even.length && even.length > heavy.length, `${light.length} ${even.length} ${heavy.length} frames`);
  // four frames at a time, since matter moves in whole parts of a cell
  for (let k = 8; k < light.length; k += 4) assert.ok(light[k] - light[k - 4] > 1.2 * (light[k - 4] - light[k - 8]), `frame ${k} of ${light.map(Math.round)}`);
});

test("crumble: rubble lies on the floor of the canvas, or on the cards", async () => {
  const lowest = async (config) => {
    const [{ settled, frames }] = film((await build("crumble", config)).svg, "crumble");
    assert.ok(frames[14].all.every((g) => g.y > Math.max(...settled.map((s) => s.y))));
    return Math.max(...frames.flatMap((f) => f.all.map((g) => g.y)));
  };
  const card = { user: "hartestarke", intro: "none" }, data = fileURLToPath(new URL("../docs/examples/cards.json", import.meta.url));
  assert.ok((await lowest({})) > 220);
  assert.ok((await lowest({ size: { width: 880, height: 480 }, tagline: { height: 200 } })) > 460);
  const over = await lowest({ size: { width: 880, height: "auto" }, cards: [card], data });
  assert.ok(over > 220 && over < 240, `${over}`);
});

test("crumble: options at their ends", async () => {
  for (const options of [{ chunk: 0.5 }, { chunk: 60 }, { bounce: 0 }, { bounce: 1 }, { gravity: 0.01 }, { gravity: 100 }]) {
    const last = film((await build("crumble", { options })).svg, "crumble")[0].frames.at(-1);
    assert.ok(last.all.every((g) => g.cls !== "tx" && !g.cls.endsWith("2")), JSON.stringify(options));
  }
});

test("burn: the front comes from the side it is told", async () => {
  const left = async (from) => {
    const [{ settled, frames }] = film((await build("burn", { options: { from }, tagline: { font: "poster" } })).svg, "burn");
    const { still } = frames.find((f) => f.still.length < 0.5 * settled.length);
    return { x: mean(still, "x") - mean(settled, "x"), y: mean(still, "y") - mean(settled, "y") };
  };
  assert.ok((await left("top")).y > 10);
  assert.ok((await left("left")).x > 50);
  assert.ok((await left("right")).x < -50);
});

test("burn: flames stand over the letters, higher when told, and sparks over them", async () => {
  const above = async (options) => {
    const [{ settled, frames }] = film((await build("burn", { options })).svg, "burn");
    const top = Math.min(...settled.map((g) => g.y));
    return frames.flatMap((f) => f.loose).filter((g) => g.y < top).length;
  };
  const [none, some, high] = [await above({ sparks: 0 }), await above({}), await above({ flames: 1.6, sparks: 0 })];
  assert.ok(none > 0 && some > none && high > none, `${none} ${some} ${high}`);
});

test("burn: takes more grains than a call takes arguments", async () => {
  const { svg } = await build("burn", { size: { width: 1280, height: 640 }, taglines: ["Open source\nmaintainer\nand engineer"], tagline: { font: "slab", rows: 24, maxHeight: 0.95 }, seconds: 0.4, fps: 5 });
  assert.match(svg, /class="xb/);
});

test("wind: dust goes the way it blows, by default to where there is room", async () => {
  const way = async (config) => {
    const [{ settled, frames }] = film((await build("wind", config)).svg, "wind");
    return Math.sign(mean(frames[11].all, "x") - mean(settled, "x"));
  };
  assert.equal(await way({}), 1);
  assert.equal(await way({ options: { direction: "left" } }), -1);
  assert.equal(await way({ tagline: { x: 0 } }), 1);
  assert.equal(await way({ tagline: { x: 1 } }), -1);
  assert.equal(await way({ tagline: { x: 1 }, options: { direction: "right" } }), 1);
  for (const options of [{ speed: 0.3 }, { speed: 20 }, { turbulence: 0 }, { turbulence: 4 }])
    assert.equal(film((await build("wind", { options })).svg, "wind")[0].frames.at(-1).still.length, 0);
});

test("options are checked", async () => {
  for (const [preset, options, message] of [
    ["crumble", { gravity: 0 }, /reveal\.exit\.options\.gravity/], ["crumble", { chunk: -1 }, /options\.chunk/], ["crumble", { bounce: 1.5 }, /options\.bounce/],
    ["burn", { from: "above" }, /options\.from: must be one of "top", "left", "right"/], ["burn", { flames: 0 }, /options\.flames/], ["burn", { sparks: 1.5 }, /options\.sparks/],
    ["wind", { direction: "up" }, /options\.direction: must be one of "auto", "right", "left"/], ["wind", { speed: 0 }, /options\.speed/], ["wind", { turbulence: -1 }, /options\.turbulence/],
    ["wind", { gravity: 1 }, /unknown option "reveal\.exit\.options\.gravity" for exit preset "wind".*it belongs to "crumble"/],
  ]) await assert.rejects(build(preset, { options }), message);
});
