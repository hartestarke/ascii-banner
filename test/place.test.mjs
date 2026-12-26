import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveConfig } from "../src/config.mjs";
import { cellBrightness, fieldFocus, fieldGrid, placeField } from "../src/field.mjs";
import { FIELD_PRESETS } from "../src/fields/index.mjs";
import { buildBanner } from "../src/index.mjs";
import { layoutTaglines } from "../src/layout.mjs";

// 900 px hold whole columns of a 10 px font, so a mirrored grid lands on itself.
const SIZE = { width: 900, height: 240 };
const FIELD = { fontSize: 10, rowPitch: 12, fps: 2, loopSeconds: 4, stillAt: 1 };
const resolve = (preset, tagline = {}, field = {}, taglines = ["hi"]) =>
  resolveConfig({ size: SIZE, taglines, tagline, field: { ...FIELD, preset, ...field } });
const where = (cfg) => placeField(cfg, fieldGrid(cfg));
const placed = Object.keys(FIELD_PRESETS).filter((n) => FIELD_PRESETS[n].place);

test("a subject takes the middle on its own, and the side the text leaves free", () => {
  assert.deepEqual(placed.sort(), ["blackhole", "eye", "fire", "halo", "interference", "jellyfish", "solid", "tornado", "vortex"]);
  for (const name of placed.filter((n) => n !== "halo")) {
    const at = (...args) => { const f = where(resolve(name, ...args)); return [f.options.x, f.flip]; };
    assert.deepEqual(at({}, {}, []), [0.5, false], name);
    const [left] = at({ x: 0 });
    assert.ok(left > 0.7, name);
    assert.deepEqual(at({ x: 0 }), [left, false], name);
    assert.deepEqual(at({ x: 1 }), [1 - left, true], name);
    assert.deepEqual(at({ y: 1 }), [0.5, false], name);
    // what the user says stands
    assert.deepEqual(at({}, { options: { x: 0.2 } }), [0.2, true], name);
    assert.deepEqual(at({}, { options: { x: 0.9 } }), [0.9, false], name);
    assert.deepEqual(at({ x: 1 }, { flip: false }), [1 - left, false], name);
  }
  assert.equal(where(resolve("halo", { x: 1 })).options.x, 1); // round the text
  assert.equal(where(resolve("waves", { x: 1 })).flip, false);
});

test("text at the right gives the mirror image of text at the left", () => {
  for (const name of placed) {
    const [a, b] = [0, 1].map((x) => resolve(name, { x }));
    const g = fieldGrid(a);
    const [l, r] = [a, b].map((c) => cellBrightness(c, g));
    let most = 0;
    for (let row = 0; row < g.ROWS; row++)
      for (let col = 0; col < g.COLS; col++) {
        const v = l(col, row, 3);
        most = Math.max(most, v);
        // halo's grain is per cell, so it only stands on the other side
        if (name !== "halo") assert.ok(Math.abs(v - r(g.COLS - 1 - col, row, 3)) < 1e-6, `${name} ${col},${row}`);
      }
    assert.ok(most > 0.3, name);
    const [p, q] = [a, b].map((c) => fieldFocus(c, g));
    if (!p) continue;
    assert.ok(Math.abs(p.x + q.x - SIZE.width) < 1e-6 && p.y === q.y && p.spin === -q.spin && p.sin === -q.sin, name);
  }
});

test("flip mirrors any field, a sample of your own included", () => {
  for (const field of [{ preset: "sharks" }, { sample: (x, y, t) => (x / 900) * 0.5 + 0.1 * Math.sin(Math.PI * t) }]) {
    const [a, b] = [false, true].map((flip) => resolve("waves", {}, { ...field, flip }));
    const g = fieldGrid(a), [l, r] = [a, b].map((c) => cellBrightness(c, g));
    for (let col = 0; col < g.COLS; col++) assert.ok(Math.abs(l(col, 7, 1) - r(g.COLS - 1 - col, 7, 1)) < 1e-9);
  }
});

test("tagline.y moves the text to the edge and leaves its margin", () => {
  const rows = (y) => {
    const cfg = resolve("waves", { y, margin: 2 });
    const l = layoutTaglines(cfg, [Array(6).fill("█".repeat(20))]);
    return { top: l.rowY(0) - l.TPY / 2, bottom: 240 - l.rowY(5) - l.TPY / 2, margin: 2 * l.TPX };
  };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);
  near(rows(0).top, rows(0).margin);
  near(rows(1).bottom, rows(1).margin);
  near(rows(0.5).top, rows(0.5).bottom);
});

// What buildBanner bakes: the field's rows as text, and the taglines' left edge.
const DATA = fileURLToPath(new URL("../docs/examples/cards.json", import.meta.url));
const CARD = { user: "hartestarke", intro: "none" };
const banner = async (preset, more) =>
  (await buildBanner({ data: DATA, taglines: ["hi"], field: { ...FIELD, fps: 0, preset }, reveal: { preset: "none" }, ...more })).svg;
const fieldRows = (svg) => [...svg.matchAll(/<text class="b\d"[^>]*? y="([\d.]+)">.*?<\/text>/g)].map(([markup, y]) => ({ markup, y: +y }));

test("next to cards a scene keeps to the header, drawn as without them", async () => {
  for (const preset of placed.filter((n) => FIELD_PRESETS[n].scene)) {
    const [alone, over] = [await banner(preset, { tagline: { x: 0 } }), await banner(preset, { tagline: { x: 0 }, cards: [CARD] })].map(fieldRows);
    assert.ok(alone.length > 5, preset);
    assert.deepEqual(over, alone, preset);
  }
  // a card beside the header takes that side
  const cfg = resolve("blackhole", { x: 0 });
  const { grid, options } = placeField({ ...cfg, scene: { stage: { w: 450, h: 240 }, text: { x: 100, y: 120 } } }, fieldGrid(cfg));
  assert.ok(grid.COLS * grid.PX <= 450 && options.x * grid.W < 450);
});

test("halo is drawn round the letters, wherever they landed", async () => {
  for (const tagline of [{}, { x: 0, margin: 8 }, { x: 1, margin: 8 }, { width: "half" }]) {
    const { svg, stats } = await buildBanner({
      size: SIZE, taglines: ["hi"], tagline, reveal: { preset: "none" },
      field: { ...FIELD, fps: 0, preset: "halo", options: { radius: 0.06, breath: 0, softness: 0.02 } },
    });
    const text = +/<g transform="translate\(([\d.]+)\)">/.exec(svg)[1] + (stats.taglineCols * stats.taglineFontPx * 0.6) / 2;
    // the ring on the text's own row: its outermost glyphs are as far on one side as on the other
    const lit = fieldRows(svg).filter(({ y }) => Math.abs(y - 120) <= 6)
      .flatMap(({ markup }) => [...markup.replace(/<[^>]+>/g, "").replace(/&\w+;/g, "&")].flatMap((c, col) => (c === " " ? [] : (col + 0.5) * 6)));
    assert.ok(lit.length > 2);
    const ring = (Math.min(...lit) + Math.max(...lit)) / 2;
    assert.ok(Math.abs(ring - text) < 12, `${JSON.stringify(tagline)}: ring ${ring}, text ${text}`);
  }
});

test("a placed config resolves to itself, and a bad place names its key", () => {
  for (const name of placed) {
    const once = resolve(name, { x: 1 });
    assert.deepEqual(resolveConfig(once), once);
  }
  assert.throws(() => resolve("vortex", {}, { options: { x: 2 } }), /field\.options\.x: must be within \[0, 1\]/);
  assert.throws(() => resolve("tornado", {}, { options: { y: 0.5 } }), /field\.options\.y: unknown option/);
  assert.throws(() => resolve("waves", { y: 2 }), /tagline\.y/);
});

test("the scenes close their loop in every layout", async () => {
  for (const preset of ["eye", "tornado", "jellyfish", "fire"])
    for (const [taglines, tagline] of [[[], {}], [["hi"], { x: 0 }], [["hi"], { x: 1 }], [["hi"], { y: 0 }]]) {
      const { warnings } = await buildBanner({ taglines, tagline, field: { ...FIELD, preset } });
      assert.deepEqual(warnings, [], preset);
    }
});

test("the eye turns to the text, and its pupil draws tight on it", () => {
  const dark = (f) => { // the pupil: the widest dark run on the iris' middle row
    const cfg = resolve("eye", { x: 0 }, { cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 10, options: { blinks: 0 } });
    const g = fieldGrid(cfg), at = cellBrightness(cfg, g), row = Math.floor(g.ROWS / 2) + 1;
    const run = { x: 0, n: 0 };
    for (let col = 0, n = 0; col < g.COLS; col++) {
      const x = ((col + 0.5) * g.PX) / SIZE.width;
      n = x > 0.62 && x < 0.86 && at(col, row, f) < 0.05 && [-8, 8].every((d) => at(col + d, row, f) > 0.2) ? n + 1 : 0;
      if (n > run.n) Object.assign(run, { x: x - (n * g.PX) / 2 / SIZE.width, n });
    }
    return run;
  };
  const rest = dark(0), looking = dark(20);
  assert.ok(looking.x < rest.x - 0.03, `${looking.x} ${rest.x}`);
  assert.ok(looking.n < rest.n, `${looking.n} ${rest.n}`);
});
