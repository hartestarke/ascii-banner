import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfigError, resolveConfig } from "../src/config.mjs";
import { buildBanner } from "../src/index.mjs";
import { cellBrightness, fieldGrid } from "../src/field.mjs";
import { FIELD_PRESETS } from "../src/fields/index.mjs";
import { SHADES, STROKES } from "../src/fields/looks.mjs";
import { over } from "../src/fields/braid.mjs";
import { TAU, pen, stroke } from "../src/fields/util.mjs";

// The fields that fill the banner, each with its options pushed about.
const PATTERNS = {
  aurora: [{}, { curtains: 1, speed: 3 }, { height: 0.4, seed: 9 }],
  ridges: [{}, { speed: -2, lines: 2 }, { lines: 20, height: 0.9 }],
  currents: [{}, { strokes: 40, length: 1 }, { swirl: 3, seed: 1 }],
  labyrinth: [{}, { speed: 0, light: 0 }, { walls: 60, speed: -2, light: -1 }],
  honeycomb: [{}, { light: -2, glow: 1 }, { size: 0.2, light: 0, glow: 0 }],
  scales: [{}, { rings: 0, light: -1 }, { speed: -2, size: 0.3 }],
  mosaic: [{}, { turns: -3, light: 2 }, { turns: 0, light: 0, size: 0.5 }],
  braid: [{}, { ropes: 2, speed: -1 }, { ropes: 5, swings: 0.4, size: 0.1 }],
  strings: [{}, { twist: 0, speed: -5 }, { twist: -0.5, spans: 2, strings: 6 }],
  helix: [{}, { rungs: 0, speed: -1 }, { turns: 0.7, size: 1, speed: 0 }],
};
// What is told to stand still does.
const STILL = new Set([PATTERNS.labyrinth[1], PATTERNS.honeycomb[2], PATTERNS.mosaic[2], PATTERNS.helix[2]]);
const resolve = (field, own = {}) => resolveConfig({ taglines: ["hi"], ...own, field });
const look = ({ field }) => Object.fromEntries(Object.keys(SHADES).map((key) => [key, field[key]]));

test("a pattern fills the banner, moves, and closes its loop whatever its options", () => {
  for (const [preset, variants] of Object.entries(PATTERNS))
    for (const options of variants) {
      const name = `${preset} ${JSON.stringify(options)}`, cfg = resolve({ preset, options, fps: 3, loopSeconds: 4 });
      const g = fieldGrid(cfg), at = cellBrightness(cfg, g), thirds = [0, 0, 0];
      let moved = 0;
      for (let row = 0; row < g.ROWS; row++)
        for (let col = 0; col < g.COLS; col++) {
          const [first, later, wrapped] = [0, 5, g.NF].map((f) => at(col, row, f));
          for (const v of [first, later, wrapped]) assert.ok(v >= 0 && v <= 1, `${name}: ${v}`);
          assert.ok(Math.abs(wrapped - first) < 1e-6, `${name}: seam at ${col},${row}`);
          moved = Math.max(moved, Math.abs(later - first));
          thirds[Math.floor((3 * col) / g.COLS)] = Math.max(thirds[Math.floor((3 * col) / g.COLS)], first, later);
        }
      assert.ok(thirds.every((v) => v > 0.2), `${name} fills ${thirds}`);
      if (STILL.has(options)) assert.equal(moved, 0, name);
      else assert.ok(moved > 0.1, name);
    }
});

test("options that would break the loop or the picture are errors", () => {
  const wrong = {
    aurora: { curtains: 0, speed: 1.5, height: 0 }, ridges: { lines: 1, speed: 0.5, height: 2 }, currents: { strokes: 0, length: 0, swirl: -1 },
    labyrinth: { walls: 0, speed: 0.5, light: 0.5 }, honeycomb: { size: 0, light: 0.5, glow: 2 }, scales: { size: 0, rings: -1, speed: 0.5, light: 0.5 },
    mosaic: { size: 0, turns: 0.5, light: 0.5 }, braid: { ropes: 1, swings: 0, speed: 0.5, size: 0 }, strings: { spans: 0, strings: 1, twist: 0.6, speed: 0.5 },
    helix: { turns: 0, speed: 0.5, size: 0, rungs: -1 },
  };
  assert.deepEqual(Object.keys(wrong), Object.keys(PATTERNS));
  for (const [preset, options] of Object.entries(wrong))
    for (const [key, v] of Object.entries(options))
      assert.throws(() => resolve({ preset, options: { [key]: v } }), (e) => e instanceof ConfigError && e.message.startsWith(`field.options.${key}: must be`) || assert.fail(`${preset}.${key}: ${e.message}`));
});

test("a preset's look fills what the config leaves out", () => {
  assert.deepEqual(look(resolve({ preset: "honeycomb" })), STROKES);
  assert.deepEqual(look(resolve({ preset: "aurora" })), { ...SHADES, fontSize: 10, rowPitch: 12, fps: 8, loopSeconds: 8 });
  assert.deepEqual(look(resolve({ preset: "honeycomb", cells: "ramp", fps: 0, loopSeconds: 3 })), { ...STROKES, cells: "ramp", fps: 0, loopSeconds: 3 });
  // null is "the preset's" as well, which is what the template has
  assert.deepEqual(look(resolve({ preset: "helix", cells: null, fontSize: null, rowPitch: null, fps: null, loopSeconds: null })), { ...STROKES, fontSize: 10, rowPitch: 12 });
});

test("presets without a look, a sample and no field are drawn as ever", () => {
  for (const [name, { look: own }] of Object.entries(FIELD_PRESETS)) if (!own) assert.deepEqual(look(resolve({ preset: name })), SHADES, name);
  assert.equal(Object.values(FIELD_PRESETS).filter((p) => p.look).length, Object.keys(PATTERNS).length);
  assert.deepEqual(look(resolve({ preset: "none" })), SHADES);
  assert.deepEqual(look(resolve({ preset: "honeycomb", sample: () => 0.5 })), SHADES);
  assert.equal(resolve({ preset: "waves", fontSize: 10 }).field.rowPitch, 16);
});

test("glyphs of another size keep the proportion of a look's rows", () => {
  assert.equal(resolve({ preset: "honeycomb", fontSize: 16 }).field.rowPitch, 19);
  assert.equal(resolve({ preset: "helix", fontSize: 7, rowPitch: 8 }).field.rowPitch, 8);
  assert.equal(resolve({ preset: "helix", fontSize: 7, cells: "ramp" }).field.rowPitch, 8.4);
  // small blocks have to overlap by a whole px, which is more than the proportion gives
  for (let fontSize = 4; fontSize <= 40; fontSize += 0.5) assert.ok(resolve({ preset: "helix", fontSize }), fontSize);
  assert.equal(resolve({ preset: "helix", fontSize: 7 }).field.rowPitch, 8.24);
  assert.equal(resolve({ preset: "honeycomb" }, { font: { blockHeight: 1.2 } }).field.rowPitch, 8.6);
});

test("a config with a look resolves to itself and leaves the user's object alone", () => {
  const field = Object.freeze({ preset: "mosaic", fontSize: 10 }), once = resolve(field);
  assert.deepEqual(resolveConfig(once), once);
  assert.deepEqual(field, { preset: "mosaic", fontSize: 10 });
});

test("thin lines in the large cells an older template pins are warned about, and the keys named bring them back", async () => {
  const pinned = { cells: "ramp", fontSize: 14, rowPitch: 16 }, grid = { defaults: {}, ramp: ". #", bands: 1, make: () => () => 0.5, look: { cells: "shape", fontSize: 10 } };
  const warned = async (field, own) => (await buildBanner({ taglines: [], ...own, field: { fps: 0, ...field } })).warnings;
  const [said, ...more] = await warned({ preset: "honeycomb", ...pinned });
  assert.match(said, /^field preset "honeycomb" .*field\.fontSize 14.*; delete field\.cells, field\.fontSize and field\.rowPitch for the look .*\(cells "shape", fontSize 8\)$/);
  assert.deepEqual(more, []);
  assert.match((await warned({ preset: "honeycomb", ...pinned, fps: 2, loopSeconds: 3 })).join(), /; delete field\.cells, field\.fontSize, field\.rowPitch, field\.fps and field\.loopSeconds for/);
  assert.match((await warned({ preset: "helix", cells: "ramp", fontSize: 12.6 })).join(), /; delete field\.cells and field\.fontSize for the look .*\(cells "shape", fontSize 10\)$/);
  assert.match((await warned({ preset: "grid", ...pinned }, { plugins: [{ name: "mine", fields: { grid } }] })).join(), /^field preset "grid" is made of thin lines/);
  for (const field of [{}, { cells: "ramp" }, { fontSize: 14 }, { cells: "half", fontSize: 14 }, { ...pinned, fontSize: 10 }, { ...pinned, sample: () => 0.5 }, { ...pinned, preset: "helix", fontSize: 12.5 },
    { ...pinned, preset: "waves" }, { ...pinned, preset: "aurora" }]) assert.deepEqual(await warned({ preset: "honeycomb", ...field }), [], JSON.stringify(field));
  assert.deepEqual(await warned({ ...pinned, preset: "none" }, { taglines: ["hi"] }), []);
});

test("a plugin's look works like a bundled one, and a wrong one is named", () => {
  const plugin = (own) => [{ name: "mine", fields: { grid: { defaults: {}, ramp: ". #", bands: 1, make: () => () => 0.5, look: own } } }];
  assert.deepEqual(look(resolve({ preset: "grid" }, { plugins: plugin({ loopSeconds: 5 }) })), { ...SHADES, loopSeconds: 5 });
  for (const [own, message] of [
    [{ cells: "round" }, /plugins\[0\]\.fields\.grid\.look\.cells: must be one of "ramp", "half", "shape", got "round"/],
    [{ fontSize: 0 }, /plugins\[0\]\.fields\.grid\.look\.fontSize: must be a number > 0, got 0/],
    [{ size: 8 }, /plugins\[0\]\.fields\.grid\.look.*size/],
  ]) assert.throws(() => resolve({ preset: "grid" }, { plugins: plugin(own) }), (e) => e instanceof ConfigError && message.test(e.message) || assert.fail(e.message));
});

test("a stroke is as wide as its pen and shades from end to end", () => {
  const g = { COLS: 40, ROWS: 10, PX: 2, PY: 2, y0: 0 }, buf = new Float32Array(400), at = (col, row) => buf[row * 40 + col];
  stroke(buf, g, 11, 9, 61, 9, 4, 0.2, 0.8);
  for (const [col, light] of [[5, 0.2], [30, 0.8], [17, 0.2 + 0.6 * (24 / 50)]]) assert.ok(Math.abs(at(col, 4) - light) < 1e-6, `${at(col, 4)} at ${col}`);
  assert.equal(at(17, 7), 0);
  assert.equal(at(0, 4), 0);
  // the brighter of two wins, and one that leaves the banner is cut at its edge
  stroke(buf, g, -20, 9, 200, 9, 4, 0.5);
  assert.ok(at(5, 4) === 0.5 && Math.abs(at(30, 4) - 0.8) < 1e-6 && at(39, 4) === 0.5);
  // a point is a dot
  const one = new Float32Array(400);
  stroke(one, g, 21, 9, 21, 9, 2, 1);
  assert.deepEqual([...one].filter(Boolean).length, 1);
  assert.deepEqual([0, 1, 2, 3].map(pen(g, 2)), [1, 0.5, 0, 0]);
});

test("nothing jumps within the loop either, a line that leaves the picture among them", () => {
  // small steps: a thin line moves a part of its width in one, so only what comes or goes at once changes a sample all the way
  const STEPS = 480;
  for (const preset of Object.keys(PATTERNS))
    for (const options of preset === "ridges" ? [{}, { height: 1, lines: 5 }] : [{}]) {
      const cfg = resolve({ preset, options, cells: "ramp", fontSize: 10, rowPitch: 12, fps: STEPS, loopSeconds: 1 }, { size: { width: 440, height: 120 } });
      const g = fieldGrid(cfg), at = cellBrightness(cfg, g), N = g.COLS * g.ROWS;
      let before = null;
      for (let f = 0; f <= STEPS; f++) {
        const now = Float32Array.from({ length: N }, (_, i) => at(i % g.COLS, Math.floor(i / g.COLS), f));
        const jumped = before ? now.filter((v, i) => Math.abs(v - before[i]) > 0.5).length : 0;
        assert.ok(jumped <= N / 100, `${preset} ${JSON.stringify(options)}: ${jumped} of ${N} cells jump at frame ${f}`);
        before = now;
      }
    }
});

test("a rope of a braid goes over and under the others by turns", () => {
  const turnOf = (k, n) => (TAU * k) / n;
  for (let n = 2; n <= 7; n++)
    for (let i = 0; i < n; i++) {
      const met = [];
      for (let k = 0; k < n; k++)
        if (k !== i) for (const middle of [TAU / 4, (3 * TAU) / 4]) { // both swing at angles that lie evenly round this one: there they cross
          const turn = middle - (turnOf(i, n) + turnOf(k, n)) / 2, a = turn + turnOf(i, n);
          assert.ok(Math.abs(Math.sin(a) - Math.sin(turn + turnOf(k, n))) < 1e-9);
          assert.notEqual(over(i, k, n, turn), over(k, i, n, turn));
          met.push({ a: ((a % TAU) + TAU) % TAU, over: over(i, k, n, turn) });
        }
      met.sort((p, q) => p.a - q.a);
      assert.equal(met.length, 2 * (n - 1));
      met.forEach((m, j) => assert.notEqual(m.over, met[(j + 1) % met.length].over, `rope ${i} of ${n}, crossing ${j}`));
    }
});

test("a look that says only some of it is made whole in proportion", () => {
  const plugin = (own) => ({ plugins: [{ name: "mine", fields: { grid: { defaults: {}, ramp: ". #", bands: 1, make: () => () => 0.5, look: own } } }] });
  const drawn = (own, field = {}) => look(resolve({ preset: "grid", ...field }, plugin(own)));
  assert.deepEqual(drawn({ fontSize: 7 }), { ...SHADES, fontSize: 7, rowPitch: 8 });
  assert.deepEqual(drawn({ cells: "shape", fontSize: 8 }), { ...SHADES, cells: "shape", fontSize: 8, rowPitch: 9.14 });
  assert.deepEqual(drawn({ cells: "half", rowPitch: 9.5 }).rowPitch, 13.86); // the least that rows of blocks 14 px wide take
  assert.equal(drawn({ loopSeconds: 2.25 }).fps, 8);
  assert.throws(() => drawn({ fps: 3, loopSeconds: 0.5 }), /plugins\[0\]\.fields\.grid\.look: fps × loopSeconds must be a whole frame count, got 3 × 0\.5/);
  assert.equal(resolve({ preset: "honeycomb" }, { font: { blockHeight: 1.6 } }).field.rowPitch, 9.6);
});

test("a loop of any length gets a rate that makes it whole frames, and is the one to blame if there is none", () => {
  assert.equal(resolve({ preset: "honeycomb", loopSeconds: 4.1 }).field.fps, 10);
  assert.equal(resolve({ preset: "waves", loopSeconds: 2.25 }).field.fps, 8);
  assert.throws(() => resolve({ preset: "waves", loopSeconds: 4.13 }), /^ConfigError: field\.loopSeconds: fps × loopSeconds must be a whole frame count, got 10 × 4\.13/);
  assert.throws(() => resolve({ preset: "waves", fps: 7, loopSeconds: 4.1 }), /^ConfigError: field\.fps: /);
  // blocks too small for any row pitch at all
  assert.throws(() => resolve({ preset: "waves", cells: "half", fontSize: 3, rowPitch: 3 }), /^ConfigError: field\.fontSize: must be at least 3\.04 .*got 3$/);
  assert.doesNotThrow(() => resolve({ preset: "waves", cells: "half", fontSize: 3.04, rowPitch: 3.01 }));
});

test("a card that comes and goes over a pattern stays long enough to be read", () => {
  const period = (field) => resolve(field, { cards: [{ user: "somebody", intro: "loop" }] }).cards[0].period;
  assert.equal(period({ preset: "honeycomb" }), 24);
  assert.equal(period({ preset: "waves" }), 20);
  assert.equal(period({ preset: "honeycomb", loopSeconds: 12 }), 12);
});
