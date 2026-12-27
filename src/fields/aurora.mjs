// aurora: curtains of light in folds, bright along their lower edge, rays rising
// from it. For ramp cells: it is all shades and no lines.
import { TAU, noise, perFrame, smooth } from "./util.mjs";
import { GLYPH_SETS } from "../glyphsets.mjs";

const RAYS = 6; // times a ray changes per loop

export default {
  defaults: {
    curtains: 3,
    height: 1, // how high the rays reach
    speed: 1, // sways per loop, an integer
    seed: 6,
  },
  ramp: GLYPH_SETS.classic,
  bands: 3,
  gamma: 1,
  look: { fontSize: 10, rowPitch: 12, fps: 8, loopSeconds: 8 },
  validate(o, v) {
    v.posInt("curtains");
    v.positive("height");
    v.posInt("speed");
    v.int("seed");
  },
  make(g, o) {
    const { COLS, ROWS, PX, PY, W, H, y0 } = g;
    return perFrame(g, (time) => {
      const t = o.speed * time, cells = new Float32Array(COLS * ROWS), wave = (a) => Math.sin(TAU * a);
      for (let k = 0; k < o.curtains; k++)
        for (let col = 0; col < COLS; col++) {
          const x = ((col + 0.5) * PX) / W, fold = x + 0.05 * wave(1.7 * x + 0.3 * k + t);
          const foot = 0.95 - 0.2 * (k % 4) + 0.09 * wave((0.8 + 0.35 * k) * x + 0.37 * k + t) + 0.05 * wave((2.1 - 0.3 * k) * x + 0.71 * k - t); // of the height
          const glow = noise(5 * fold + 9 * k, 2 * t, o.seed + 9 + k, 0, 2), ray = 0.35 + 0.65 * noise((46 - 9 * (k % 4)) * fold + 30 * k, RAYS * t, o.seed + k, 0, RAYS);
          const tall = o.height * (0.32 + 0.5 * glow), light = 0.85 * ray * (0.35 + 0.95 * glow) * Math.max(0.4, 1.15 - 0.18 * k);
          for (let row = 0; row < ROWS; row++) {
            const up = foot - (y0 + (row + 0.5) * PY) / H;
            if (up < -0.03) break;
            cells[row * COLS + col] += light * smooth(-0.03, 0.02, up) * Math.exp((-2.1 * up) / tall);
          }
        }
      return cells.map((v) => Math.min(1, v));
    });
  },
};
