import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfigError, resolveConfig } from "../src/config.mjs";
import { bakeField, cellBrightness, fieldFocus, fieldGrid } from "../src/field.mjs";

const setup = (options = {}, field = {}) => {
  const cfg = resolveConfig({
    size: { width: 880, height: 240 },
    field: { preset: "blackhole", fps: 2, loopSeconds: 4, stillAt: 1, options: { stars: 0, ...options }, ...field },
  });
  return { cfg, g: fieldGrid(cfg) };
};
/** Mean brightness of the disc left and right of the hole. */
const sides = (options) => {
  const { cfg, g } = setup({ x: 0.5, roll: 0, ...options });
  const at = cellBrightness(cfg, g), hole = fieldFocus(cfg, g);
  let left = 0, right = 0;
  for (let row = 0; row < g.ROWS; row++)
    for (let col = 0; col < g.COLS; col++) {
      const x = (col + 0.5) * g.PX - hole.x;
      if (Math.abs(x) > hole.radius) x < 0 ? (left += at(col, row, 0)) : (right += at(col, row, 0));
    }
  return { left, right };
};

test("the loop closes exactly, over any number of flows", () => {
  for (const flows of [1, 3]) for (const cells of ["ramp", "shape"]) {
    const { cfg, g } = setup({ flows, stars: 1 }, cells === "shape" ? { cells, fontSize: 8, rowPitch: 9.5 } : {});
    assert.ok(bakeField(cfg, g).seam < 1e-9);
  }
});

test("the upper half of the shadow is dark and the disc arches over it", () => {
  const { cfg, g } = setup({ roll: 0 });
  const at = cellBrightness(cfg, g), hole = fieldFocus(cfg, g);
  const lit = (dy) => {
    let sum = 0;
    for (let f = 0; f < g.NF; f++) sum += at(Math.floor(hole.x / g.PX), Math.floor((hole.y + dy * hole.radius - g.y0) / g.PY), f);
    return sum / g.NF;
  };
  assert.ok(lit(-0.4) < 0.01, `inside the shadow: ${lit(-0.4)}`);
  assert.ok(lit(-1.3) > 0.1, `over it: ${lit(-1.3)}`);
});

test("spin picks the bright side, beaming 0 evens them out", () => {
  const plus = sides({ spin: 1 }), minus = sides({ spin: -1 });
  assert.ok(plus.left > 2 * plus.right);
  assert.ok(minus.right > 2 * minus.left);
  const even = sides({ beaming: 0, contrast: 0.01 });
  assert.ok(Math.abs(even.left / even.right - 1) < 0.1, JSON.stringify(even));
});

test("options out of range are config errors that name the key", () => {
  for (const [options, key] of [[{ tilt: 0 }, "tilt"], [{ inner: 1 }, "inner"], [{ outer: 2 }, "outer"], [{ spin: 0 }, "spin"], [{ flows: 1.5 }, "flows"]])
    assert.throws(() => setup(options), (e) => e instanceof ConfigError && e.message.includes(`field.options.${key}`), key);
});

test("shape cells refuse what has no effect or cannot tile", () => {
  assert.throws(() => setup({}, { cells: "shape", fontSize: 8, rowPitch: 9.5, dither: 4 }), /field\.dither/);
  assert.throws(() => setup({}, { cells: "shape", fontSize: 8, rowPitch: 11 }), /field\.rowPitch/);
  assert.doesNotThrow(() => setup({}, { cells: "shape", fontSize: 8, rowPitch: 11, ramp: "classic" })); // no blocks, no bound
  assert.throws(() => setup({}, { cells: "shape", ramp: "é" }), /field\.ramp/);
});

test("shape cells keep their bands whatever the ramp's levels", () => {
  assert.equal(setup({}, { cells: "shape", fontSize: 8, rowPitch: 9.5, ramp: ".:-=+*#%@" }).cfg.field.bands, 3);
  assert.equal(setup({}, { ramp: ".:-=+*#%@" }).cfg.field.bands, 1);
});
