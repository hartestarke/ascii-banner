import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveConfig } from "../src/config.mjs";
import { cellBrightness, fieldGrid } from "../src/field.mjs";
import { noise, rnd } from "../src/fields/util.mjs";

const SIZE = { width: 880, height: 240 };
const scene = (preset, options = {}, field = {}) => {
  const cfg = resolveConfig({ size: SIZE, taglines: [], field: { cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 4, loopSeconds: 4, stillAt: 1, preset, options, ...field } });
  const g = fieldGrid(cfg);
  return { g, at: cellBrightness(cfg, g) };
};
/** Mean brightness over cells whose centre (x, y), fractions of the banner, passes `where`, at frames `fs`. */
const light = ({ g, at }, where, fs = [0, 5, 10]) => {
  let sum = 0, n = 0;
  for (const f of fs)
    for (let row = 0; row < g.ROWS; row++)
      for (let col = 0; col < g.COLS; col++)
        if (where(((col + 0.5) * g.PX) / SIZE.width, (g.y0 + (row + 0.5) * g.PY) / SIZE.height)) [sum, n] = [sum + at(col, row, f), n + 1];
  return sum / n;
};

test("noise wraps where it is given a period, and is rnd() on the lattice", () => {
  for (const [x, y] of [[0.3, 2.7], [6.9, 0.1], [3, 4]]) assert.ok(Math.abs(noise(x, y, 5, 7, 6) - noise(x + 7, y - 6, 5, 7, 6)) < 1e-12);
  assert.equal(noise(3, -4, 9), rnd(9, 3, -4));
});

test("fire burns up from its foot, as wide and as high as it is told", () => {
  const near = (x) => Math.abs(x - 0.5) < 0.15;
  const fire = scene("fire");
  const foot = light(fire, (x, y) => near(x) && y > 0.85), top = light(fire, (x, y) => near(x) && y < 0.2);
  assert.ok(foot > 0.45 && foot > 3 * top, `${foot} ${top}`);
  assert.ok(light(fire, (x) => x < 0.15 || x > 0.85) < 0.02);
  assert.ok(light(scene("fire", { width: 1 }), (x, y) => (x < 0.15 || x > 0.85) && y > 0.85) > 0.15);
  assert.ok(light(scene("fire", { size: 0.4 }), (x, y) => near(x) && y < 0.5) < 0.5 * light(fire, (x, y) => near(x) && y < 0.5));
});

test("a fire far wider than high goes on in its own mirror image, without a gap, and ends where it should", () => {
  const cfg = resolveConfig({ size: { width: 1760, height: 120 }, taglines: [], field: { fps: 2, loopSeconds: 2, stillAt: 1, preset: "fire", options: { width: 0.7, x: 0.5, sparks: 0 } } });
  const g = fieldGrid(cfg), at = cellBrightness(cfg, g), row = g.ROWS - 1;
  const column = (x) => at(Math.floor((x * 1760) / g.PX), row, 1);
  const part = (from, to) => { let sum = 0; for (let k = 0; k < 40; k++) sum += column(from + ((to - from) * (k + 0.5)) / 40); return sum / 40; };
  for (const x of [0.2, 0.3, 0.4, 0.5, 0.6, 0.7]) assert.ok(part(x, x + 0.1) > 0.2, `${x}: ${part(x, x + 0.1)}`);
  assert.ok(part(0, 0.13) < 0.02 && part(0.87, 1) < 0.02);
  const cells = Array.from({ length: g.COLS }, (_, c) => at(c, row, 1));
  assert.ok(new Set(cells).size > 20, "and it is no flat glow");
});

test("a still fire shows the frame the film has there", () => {
  const film = scene("fire"), still = scene("fire", {}, { fps: 0 });
  for (let row = 0; row < film.g.ROWS; row++)
    for (let col = 0; col < film.g.COLS; col += 3) assert.equal(still.at(col, row, 0), film.at(col, row, 4));
});

test("fire comes back to its first frame, and no further from the last one than any frame is from the next", () => {
  for (const loopSeconds of [4, 1]) {
    const { g, at } = scene("fire", {}, { fps: 8, loopSeconds, stillAt: 0 });
    const step = (a, b) => {
      let sum = 0;
      for (let row = 0; row < g.ROWS; row++) for (let col = 0; col < g.COLS; col++) sum += Math.abs(at(col, row, a) - at(col, row, b));
      return sum / (g.ROWS * g.COLS);
    };
    assert.equal(step(0, g.NF), 0);
    const steps = Array.from({ length: g.NF }, (_, f) => step(f, f + 1));
    assert.ok(steps.at(-1) < 1.2 * Math.max(...steps.slice(0, -1)), steps.map((s) => s.toFixed(3)).join(" "));
  }
});

test("what a jellyfish trails is behind it, whichever way it swims", () => {
  for (const [tilt, behind] of [[90, (x) => x < 0.45], [-90, (x) => x > 0.55]]) {
    const jelly = scene("jellyfish", { others: 0, snow: 0, tilt });
    const ahead = light(jelly, (x) => (behind(0) ? x > 0.75 : x < 0.25));
    assert.ok(light(jelly, behind) > 0.03 && ahead === 0, `${tilt}: ${light(jelly, behind)} ${ahead}`);
  }
});

test("the jellyfish draws in and opens with every pulse", () => {
  const jelly = scene("jellyfish", { others: 0, snow: 0, tentacles: 0, tilt: 0, pulses: 1 }, { fps: 8 });
  const wide = (f) => {
    let from = 1, to = 0;
    for (let row = 0; row < jelly.g.ROWS / 2; row++)
      for (let col = 0; col < jelly.g.COLS; col++) if (jelly.at(col, row, f) > 0.3) [from, to] = [Math.min(from, col / jelly.g.COLS), Math.max(to, col / jelly.g.COLS)];
    return to - from;
  };
  const NF = jelly.g.NF, drawn = wide(Math.round(0.32 * NF));
  assert.ok(drawn < 0.85 * wide(0), `${drawn} ${wide(0)}`);
  assert.ok(Math.abs(wide(NF - 1) - wide(0)) < 0.02);
});

test("scene options out of range name their key", () => {
  for (const [preset, options, message] of [
    ["fire", { width: 0 }, /field\.options\.width/], ["fire", { size: 0 }, /field\.options\.size/],
    ["jellyfish", { others: 3 }, /field\.options\.others: must be an integer from 0 to 2/], ["jellyfish", { pulses: 1.5 }, /field\.options\.pulses/],
    ["eye", { pupil: 1 }, /field\.options\.pupil/], ["tornado", { turns: 0 }, /field\.options\.turns/],
  ]) assert.throws(() => scene(preset, options), message);
});

test("without a stillAt of its own a short loop is still at a moment it has", () => {
  const at = (field) => resolveConfig({ field }).field.stillAt;
  assert.deepEqual([at({}), at({ loopSeconds: 8 }), at({ loopSeconds: 6 }), at({ loopSeconds: 6, stillAt: 5 })], [7, 7, 0.7 * 6, 5]);
  assert.throws(() => at({ loopSeconds: 6, stillAt: 6 }), /field\.stillAt: must be within \[0, loopSeconds\) = \[0, 6\), got 6/);
  assert.throws(() => at({ loopSecs: 6 }), /unknown config key "field\.loopSecs"; field takes .*loopSeconds/);
});
