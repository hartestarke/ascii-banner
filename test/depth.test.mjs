// Letters with depth: where their sides go, when they are out, what they are painted in.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfigError, NO_FIELD, resolveConfig } from "../src/config.mjs";
import { EXIT_PRESETS } from "../src/exits/index.mjs";
import { buildBanner } from "../src/index.mjs";
import { REVEAL_PRESETS } from "../src/reveals/index.mjs";
import { SX, SY } from "../src/shape.mjs";

const STILL = { preset: "none", seconds: 0.5, hold: 2 };
const svgOf = async (config) => (await buildBanner({ taglines: ["HI"], field: { preset: NO_FIELD }, budget: { maxBytes: 0 }, reveal: STILL, ...config })).svg;
/** A banner whose letters have the depth given, seen from the front, in a font of whole blocks. */
const deep = (depth, { tagline, ...rest } = {}) =>
  svgOf({ ...rest, tagline: { font: "blocks", ...tagline, depth: { size: 2, turn: 0, tilt: 0, perspective: 0, sway: 0, ...depth } } });

/** The dots of the depth's first frame on, in dots of the tagline: { dots: [[x, y]…], X, Y } with X × Y the letters' box. */
function picture(svg) {
  const rows = [...svg.matchAll(/<text class="tg tx" y="[\d.]+">(.*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]*>/g, ""));
  const [, dx, scale, body] = /<g class="zg" transform="translate\(([-\d.]+) [-\d.]+\) scale\(([\d.]+) [\d.]+\)">\n([\s\S]*?)\n<\/g>/.exec(svg);
  const margin = Math.round(-dx / scale), dots = [];
  for (const [, d] of body.split("\n")[0].matchAll(/ d="([^"]+)"/g)) {
    let x = 0, y = 0;
    for (const [, op, a, b, w] of d.matchAll(/([Mm])([-\d]+) ([-\d]+)h(\d+)/g)) {
      [x, y] = op === "M" ? [+a, +b] : [x + +a, y];
      for (let k = 0; k < +w; k++) dots.push([x + k - margin, y - margin]);
      x += +w; // where a run ends the next move starts
    }
  }
  return { dots, rows, X: Math.max(...rows.map((r) => r.length)) * SX, Y: rows.length * SY };
}
const across = ({ dots }) => [Math.min(...dots.map(([x]) => x)), Math.max(...dots.map(([x]) => x))];
const down = ({ dots }) => [Math.min(...dots.map(([, y]) => y)), Math.max(...dots.map(([, y]) => y))];
/** [from, to) in percent of the loop a class shows, from its keyframes. */
const windows = (svg, name) => {
  const steps = [...new RegExp(`@keyframes ${name}\\{(.*?\\})\\}`).exec(svg)[1].matchAll(/([\d.]+)%\{visibility:(\w+)\}/g)].map(([, at, v]) => [+at, v]);
  return steps.flatMap(([at, v], i) => (v === "visible" ? [[at, steps[i + 1][0]]] : []));
};
const frames = (svg) => [...new Set([...svg.matchAll(/@keyframes (z\d+)\{/g)].map((m) => m[1]))];

test("the depth goes to the side and down as far as it is told", async () => {
  const right = picture(await deep({ turn: 1 }));
  assert.equal(across(right)[1], right.X - 1 + 2 * SX, "two columns out of the last letter");
  assert.ok(across(right)[0] > 0 && down(right)[0] >= 0 && down(right)[1] < right.Y);
  const left = picture(await deep({ turn: -1 }));
  assert.equal(across(left)[0], -2 * SX);
  const under = picture(await deep({ tilt: 1 }));
  assert.equal(down(under)[1], under.Y - 1 + 2 * SX, "dots are as high as wide");
  assert.equal(down(picture(await deep({ tilt: -1 })))[0], -2 * SX);
});

test("the sides go on under the edges of the faces, on either hand", async () => {
  const wide = async (turn) => { // the widest side of an "I", in dots
    const per = new Map();
    for (const [, y] of picture(await deep({ turn }, { taglines: ["I"] })).dots) per.set(y, (per.get(y) ?? 0) + 1);
    return Math.max(...per.values());
  };
  assert.equal(await wide(1), 2 * SX + 1);
  assert.equal(await wide(-1), 2 * SX + 1);
});

test("in perspective the far edges run together: nothing sticks out at the ends", async () => {
  const seen = picture(await deep({ perspective: 1 }));
  assert.ok(seen.dots.length > 0);
  const [from, to] = across(seen);
  assert.ok(from > 0 && to < seen.X - 1, `${from}…${to} of ${seen.X}`);
});

test("the layout leaves room for the depth, and between lines", async () => {
  const y = (svg) => [...svg.matchAll(/<text class="tg tx" y="([\d.]+)"/g)].map((m) => +m[1]);
  const flat = y(await svgOf({ tagline: { font: "blocks" } })), lower = y(await deep({ tilt: -1, size: 4 })), upper = y(await deep({ tilt: 1, size: 4 }));
  assert.ok(upper[0] < flat[0] && lower.at(-1) > flat.at(-1));
  const two = y(await deep({ tilt: 1, size: 4 }, { taglines: ["HI\nHO"] }));
  const pitch = two[1] - two[0], gaps = two.slice(1).map((v, i) => Math.round((v - two[i]) / pitch));
  assert.ok(Math.max(...gaps) >= 3, "two rows of depth between the lines");
});

test("the sides fit into the banner and count for its middle", async () => {
  const W = 880, H = 240;
  for (const [depth, tagline] of [[{ size: 8, turn: 1 }, {}], [{ size: 8, turn: -1, sway: 0.5 }, {}], [{ size: 6, turn: 1, tilt: 1 }, { x: 1, y: 1 }], [{ size: 6, turn: -1, tilt: -1 }, { x: 0, y: 0 }]]) {
    const svg = await deep(depth, { taglines: ["KRAFTWERK"], tagline: { fill: 1, maxHeight: 1, margin: 0, ...tagline } });
    const left = +/<g transform="translate\(([-\d.]+)\)"><g class="zg"/.exec(svg)[1];
    const [, dx, dy, sx, sy, body] = /<g class="zg" transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+) ([\d.]+)\)">\n([\s\S]*?)\n<\/g>/.exec(svg);
    const xs = [], ys = [];
    for (const [, d] of body.matchAll(/ d="([^"]+)"/g)) {
      let x = 0, y = 0;
      for (const [, op, a, b, w] of d.matchAll(/([Mm])([-\d]+) ([-\d]+)h(\d+)/g)) {
        [x, y] = op === "M" ? [+a, +b] : [x + +a, y];
        xs.push(x, x += +w), ys.push(y);
      }
    }
    const px = (x) => left + +dx + x * sx, py = (y) => +dy + (y + 0.5) * sy;
    assert.ok(px(Math.min(...xs)) >= -1 && px(Math.max(...xs)) <= W + 1, `${JSON.stringify(depth)}: ${px(Math.min(...xs))} to ${px(Math.max(...xs))}`);
    assert.ok(py(Math.min(...ys)) >= -1 && py(Math.max(...ys)) <= H + 1, `${JSON.stringify(depth)}: ${py(Math.min(...ys))} to ${py(Math.max(...ys))}`);
  }
});

test("a line of plain text at the end leaves no room for a depth it has not", async () => {
  const y = (svg) => [...svg.matchAll(/<text class="tg tx" y="([\d.]+)"/g)].map((m) => +m[1]);
  const taglines = [[{ text: "HI" }, { text: "plain", font: "plain" }]];
  const [low, flat] = [y(await deep({ tilt: 1, size: 4 }, { taglines })), y(await svgOf({ taglines, tagline: { font: "blocks" } }))];
  assert.ok(Math.abs(low[0] + low.at(-1) - 240) < 2, `${low[0]} and ${low.at(-1)}`);
  assert.ok(low.at(-1) > flat.at(-1), "two more rows between them");
});

test("the depth is out while the line stands, one frame at a time, and gone before the exit", async () => {
  const svg = await deep({ size: 3, sway: 0.8, seconds: 1.5 }, { reveal: { preset: "wipe", seconds: 1, hold: 4, exit: { preset: "wind", seconds: 1 } } });
  const all = frames(svg).flatMap((name) => windows(svg, name)).sort((a, b) => a[0] - b[0]);
  assert.equal(all[0][0], 20, "from the end of the reveal, 1 s of 5");
  assert.equal(all.at(-1)[1], 80, "to the start of the exit");
  all.slice(1).forEach(([from], i) => assert.ok(Math.abs(from - all[i][1]) < 0.002, `${all[i]} then ${from}`));
  assert.deepEqual(windows(svg, "zc").map((w) => w.map(Math.round)), [[20, 80]]);
});

test("a line that stands for hours comes to rest, at the same size as one that stands for minutes", async () => {
  const at = async (hold) => (await deep({ tilt: 1, sway: 0.5, seconds: 1 }, { reveal: { ...STILL, hold } }));
  const [minutes, hours] = [await at(300), await at(36000)];
  assert.ok(Math.abs(minutes.length - hours.length) < 200, `${minutes.length} and ${hours.length}`);
  const last = frames(hours).flatMap((name) => windows(hours, name)).sort((a, b) => a[0] - b[0]).at(-1);
  assert.ok(last[1] - last[0] > 99, `the last view stands for ${last}`);
});

test("a banner too large for its budget by its depth is told so", async () => {
  await assert.rejects(deep({ size: 6, sway: 1 }, { budget: { maxBytes: 15000 } }), /depth of the letters takes \d+: lower tagline\.depth/);
});

test("a banner that stands still sways without a jump", async () => {
  const svg = await deep({ size: 3, tilt: 1, sway: 0.8, seconds: 1 }, { reveal: { ...STILL, hold: 3.5 } });
  const shown = frames(svg).map((name) => windows(svg, name));
  const first = shown.findIndex((w) => w[0][0] === 0), last = shown.findIndex((w) => w.at(-1)[1] === 100);
  assert.ok(first >= 0 && last >= 0);
  const at = (k) => across(picture(svg.replace(/(<g class="zg"[^>]*>\n)([\s\S]*?)(\n<\/g>)/, (_, a, body, b) => a + body.split("\n")[k] + b)))[1];
  assert.ok(Math.abs(at(first) - at(last)) <= 1, "at most a dot from the last frame to the first");
});

test("without a sway a banner that stands still does not move at all", async () => {
  assert.doesNotMatch(await deep({ turn: 1 }), /@keyframes|animation/);
});

test("with no reveal the depth neither grows nor folds, however many lines there are", async () => {
  const svg = await deep({ turn: 1 }, { taglines: ["HI", "HO"] });
  assert.deepEqual(frames(svg), ["z0"], "one view");
  assert.deepEqual(windows(svg, "z0"), [[0, 50]], "for the whole of a line's slot");
  assert.deepEqual(windows(svg, "zc"), [[0, 50]]);
});

test("reduced motion shows the letters with their depth out", async () => {
  const svg = await deep({ sway: 0.5, turn: 0.5, size: 3 }, { taglines: ["HI", "HO"], reveal: { preset: "wipe", seconds: 1, hold: 2 } });
  const reduced = /prefers-reduced-motion:reduce\)\{(.*)\}\n/.exec(svg)[1];
  assert.match(reduced, /[,}.]z[,{]/);
  assert.match(reduced, /\.zr\.zd0,\.zc\.zd0\{visibility:visible\}/);
  assert.equal(svg.match(/ zr zd0"/g).length, 1);
});

test("thin text has no depth, and a banner of nothing else is an error", async () => {
  const svg = await deep({ tilt: 1 }, { taglines: [[{ text: "HI" }, { text: "in plain text", font: "plain" }]] });
  const { dots, rows } = picture(svg);
  assert.ok(Math.max(...dots.map(([, y]) => y)) < (rows.length + 1) * SY);
  assert.match(svg, /in plain text/);
  for (const font of ["plain", "standard"])
    await assert.rejects(deep({ tilt: 1 }, { tagline: { font } }), (e) => e instanceof ConfigError && /tagline\.depth\.size.*blocks/.test(e.message));
  await assert.rejects(deep({ tilt: 1 }, { taglines: ["█ online"], tagline: { font: "plain" } }), /in blocks/, "a block in plain text is no letter");
  assert.throws(() => resolveConfig({ taglines: [{ text: "x", font: "plain", depth: 2 }] }), /^ConfigError: taglines\[0\]\.depth: has no effect on "plain"/);
  assert.doesNotMatch(await deep({ tilt: 1 }, { taglines: [], field: { preset: "stars", fps: 1, loopSeconds: 1, stillAt: 0 } }), /class="zg"/);
});

test("depth takes the place of a shadow", async () => {
  const drawn = await deep({ tilt: 1 }, { tagline: { font: "ansi-shadow" } });
  assert.doesNotMatch(drawn, /[═║╔╗╚╝]/);
  for (const [config, message] of [
    [{ tagline: { shadow: "line", depth: { size: 2 } } }, /^tagline\.shadow: give either tagline\.shadow or tagline\.depth, not both/],
    [{ taglines: [{ text: "HI", shadow: "shade" }], tagline: { depth: { size: 2 } } }, /^taglines\[0\]\.shadow: give either taglines\[0\]\.shadow or tagline\.depth, not both/],
    [{ taglines: [{ text: "HI", shadow: "shade", depth: 2 }] }, /^taglines\[0\]\.shadow: give either taglines\[0\]\.shadow or taglines\[0\]\.depth, not both/],
  ]) assert.throws(() => resolveConfig(config), (e) => e instanceof ConfigError && message.test(e.message) || assert.fail(e.message));
});

test("a flat depth changes nothing, and the config resolves to itself", async () => {
  assert.equal(await svgOf({ tagline: { depth: { size: 0, turn: 1, tilt: 1 } } }), await svgOf({}));
  const once = resolveConfig({ taglines: [[{ text: "HI" }, { text: "ho", font: "plain" }]], tagline: { depth: { size: 3 } } });
  assert.deepEqual(resolveConfig(once), once);
});

test("what depth takes is checked", () => {
  for (const [depth, key] of [[{ size: 0.4 }, "size"], [{ size: 9 }, "size"], [{ size: 2, turn: 1.2 }, "turn"], [{ size: 2, tilt: -2 }, "tilt"],
    [{ size: 2, perspective: -0.1 }, "perspective"], [{ size: 2, sway: 2 }, "sway"], [{ size: 2, seconds: 0 }, "seconds"],
    [{ size: "2" }, "size"], [{ deep: 1 }, "deep"], [9, "size"]])
    assert.throws(() => resolveConfig({ tagline: { depth } }), (e) => e instanceof ConfigError && e.message.includes(`depth.${key}`), JSON.stringify(depth));
  const front = { turn: 0, tilt: 0, perspective: 0, sway: 0 };
  assert.throws(() => resolveConfig({ tagline: { depth: { size: 2, ...front } } }), /^ConfigError: tagline\.depth: none of it shows/);
  assert.throws(() => resolveConfig({ taglines: [{ text: "HI", depth: 2 }], tagline: { depth: front } }), /tagline\.depth: none of it shows/);
  resolveConfig({ tagline: { depth: front } });
  assert.throws(() => resolveConfig({ taglines: [{ text: "HI", depth: 0.5 }] }), /^ConfigError: taglines\[0\]\.depth: must be 0 .*, got 0\.5$/);
});

test("a number is short for the size", () => {
  assert.deepEqual(resolveConfig({ tagline: { depth: 3 } }), resolveConfig({ tagline: { depth: { size: 3 } } }));
  const user = { tagline: { depth: 3 } };
  resolveConfig(user);
  assert.deepEqual(user, { tagline: { depth: 3 } });
});

test("a line much lower than the one beside it is flat, unless it says otherwise", async () => {
  const strokes = async (small) => (await deep({ turn: 1, size: 3 }, { taglines: [[{ text: "HI", font: "sans" }, { text: "low", font: "sans", rows: 3, color: "#00aa00", ...small }]] })).match(/<g stroke="#00aa00">/g)?.length ?? 0;
  assert.equal(await strokes({}), 0);
  assert.ok(await strokes({ depth: 2 }) > 0);
  const alone = await svgOf({ taglines: [[{ text: "HI", depth: 3 }, { text: "HO" }]], tagline: { font: "blocks" } });
  const { dots, rows } = picture(alone);
  assert.ok(dots.length > 0 && Math.max(...dots.map(([, y]) => y)) < (rows.length / 2 + 2) * SY, "one line can have it on its own");
});

test("the sides are in the colours of their letters, or in shadowColor", async () => {
  const flat = await deep({ turn: 1 }, { accent: "#ff0000" });
  assert.match(flat, /\.zt3\{stroke:rgb\(255 0 0 \/ 0\.56\)\}/);
  assert.match(await deep({ turn: 1 }, { tagline: { shadowColor: "#0000ff" } }), /\.zt0\{stroke:rgb\(0 0 255 \/ 0\.14\)\}/);
  const lines = await deep({ turn: 1 }, { taglines: [[{ text: "A", color: "#00aa00" }, { text: "B", gradient: ["#ff0000", "#0000ff"] }]] });
  assert.match(lines, /<g stroke="#00aa00"><path class="zt/);
  assert.match(lines, /<g stroke="url\(#ztp\d\)"><path class="zt/);
});

test("a gradient lies on the sides as it does on the letters", async () => {
  const svg = await deep({ turn: 1 }, { tagline: { gradient: ["#ff0000", "#0000ff"] } });
  const [, y1, y2] = /<linearGradient id="tf"[^>]* y1="([-\d.]+)" y2="([-\d.]+)"/.exec(svg);
  const [, k, dy] = /<linearGradient id="ztf" href="#tf" gradientTransform="scale\([\d.]+ ([\d.]+)\) translate\([-\d.]+ ([-\d.]+)\)"/.exec(svg);
  const [, y0, scale] = /<g class="zg" transform="translate\([-\d.]+ ([-\d.]+)\) scale\([\d.]+ ([\d.]+)\)"/.exec(svg);
  for (const y of [+y1, +y2]) assert.ok(Math.abs(+y0 + (y + +dy) * k * scale - y) < 0.05);
});

test("over a field the depth has a clearing of its own, inside letters it is part of their mask", async () => {
  const field = { preset: "stars", fps: 1, loopSeconds: 1, stillAt: 0 };
  assert.match(/<mask id="cut"[\s\S]*?<\/mask>/.exec(await deep({ turn: 1 }, { field }))[0], /<path d="M/);
  assert.doesNotMatch(await deep({ turn: 1 }, { field, tagline: { knockout: 0 } }), /id="cut"/);
  const inside = await deep({ turn: 1 }, { tagline: { field: { preset: "waves", fps: 1, loopSeconds: 1 } } });
  assert.match(/<mask id="ink"[\s\S]*?<\/mask>/.exec(inside)[0], /class="zg"/);
  assert.match(inside, /\.zt3\{stroke:rgb\(255 255 255 \/ 0\.56\)\}/);
});

test("under a field inside the letters, a line's own colour covers its sides as well", async () => {
  const view = { size: 4, turn: 1, tilt: 1, perspective: 0, sway: 0 };
  const svg = await deep(view, { taglines: [[{ text: "HI", color: "#00aa00" }, { text: "HO" }]], tagline: { field: { preset: "waves", fps: 1, loopSeconds: 1 } } });
  const [x, y, w, h] = /<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="#00aa00"/.exec(svg).slice(1).map(Number);
  const left = +/<g transform="translate\(([-\d.]+)\)"><g class="zg"/.exec(svg)[1];
  const [, dx, dy, sx, sy] = /<g class="zg" transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+) ([\d.]+)\)"/.exec(svg).map(Number);
  const { dots, X, Y } = picture(svg), margin = Math.round(-dx / sx);
  const mine = dots.filter(([, r]) => r < Y / 2 - 1); // the sides of the upper line, its room below it included
  assert.ok(mine.length > 50 && X > 0);
  for (const [c, r] of mine) {
    const px = left + dx + (c + margin + 0.5) * sx, py = dy + (r + margin + 0.5) * sy;
    assert.ok(px > x && px < x + w && py > y && py < y + h, `${px}, ${py} outside ${[x, y, w, h]}`);
  }
});

test("it goes with every reveal and every exit", async () => {
  for (const preset of Object.keys(REVEAL_PRESETS)) for (const exit of Object.keys(EXIT_PRESETS)) {
    const svg = await deep({ sway: 0.4, tilt: 1 }, { taglines: ["HI", "H"], reveal: { preset, seconds: 0.5, hold: 2, exit: { preset: exit, seconds: 0.5 } } });
    const names = [...svg.matchAll(/@keyframes ([\w-]+)\{/g)].map((m) => m[1]);
    assert.equal(new Set(names).size, names.length, `${preset} and ${exit}: ${names}`);
    assert.doesNotMatch(svg, /NaN|undefined/);
    assert.match(svg, /class="zg"/);
  }
});
