import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BUNDLED_GLYPHS } from "../src/config.mjs";
import { GLYPH_SETS } from "../src/glyphsets.mjs";
import { despeckle, hasShape, isBlock, shapeCells } from "../src/shape.mjs";

const SET = [...GLYPH_SETS.shape.replaceAll(" ", "")];
// Samples row by row, two to a row.
const cell = (...rows) => Float64Array.from(rows.flat());
const draw = (samples, bands = 1, at = 0) => {
  const c = shapeCells(SET, bands);
  const band = c.bandOf(samples);
  return band < 0 ? " " : c.glyph(samples, band, at);
};

test("the shape of every glyph of the bundled font is known", () => {
  const lack = [...readFileSync(BUNDLED_GLYPHS, "utf8").replace(/[\r\n]/g, "")].filter((c) => !hasShape(c));
  assert.deepEqual(lack, [], "rerun tools/mkshapes.mjs");
});

test("a cell draws what it shows, whichever cell it is", () => {
  for (let at = 0; at < 200; at++) {
    assert.equal(draw(cell([0, 0], [0, 0], [0, 0], [0, 0]), 1, at), " ");
    assert.equal(draw(cell([1, 1], [1, 1], [1, 1], [1, 1]), 1, at), "█");
    assert.equal(draw(cell([1, 1], [1, 1], [0, 0], [0, 0]), 1, at), "▀");
    assert.equal(draw(cell([1, 0], [1, 0], [1, 1], [1, 1]), 1, at), "▙");
    assert.equal(draw(cell([0, 0], [0, 0], [0, 0], [0.4, 0.4]), 3, at), "_");
  }
});

test("blocks draw the brightest band only", () => {
  const { bandOf, glyph } = shapeCells(SET, 3);
  for (let v = 0.02; v <= 1; v += 0.02) {
    const samples = new Float64Array(8).fill(v);
    const band = bandOf(samples);
    if (band < 2) assert.ok(!isBlock(glyph(samples, band, 5)), `${glyph(samples, band, 5)} at ${v.toFixed(2)}`);
  }
});

test("despeckle takes over short runs inside one band and nothing else", () => {
  assert.deepEqual(despeckle([0, 0, 1, 0, 0]), [0, 0, 0, 0, 0]);
  assert.deepEqual(despeckle([0, 1, 1, 0]), [0, 0, 0, 0]);
  assert.deepEqual(despeckle([0, 1, 1, 1, 0]), [0, 1, 1, 1, 0]);
  assert.deepEqual(despeckle([0, 1, 2]), [0, 1, 2]); // a gradient
  assert.deepEqual(despeckle([0, -1, 1, -1, 0]), [0, -1, 0, -1, 0]); // blanks stay blank and end no run
  assert.deepEqual(despeckle([1, 1]), [1, 1]);
  assert.deepEqual(despeckle([-1, -1]), [-1, -1]);
});
