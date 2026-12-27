// Infall: the line is drawn into the field's focus, the side nearest it going
// first (src/infall.mjs).
import { MATTER_GLYPHS, ORBIT_OPTIONS, flipCss, flipbook, matterCss, matterFrames, validateOrbit } from "../infall.mjs";

const HOLE_CLOSES = 0.2; // share of the way after which the first letters have cleared their place

export default {
  defaults: ORBIT_OPTIONS,
  validate: validateOrbit,

  render(ctx) {
    const { o, fill, exitTicks: N, exitSeconds, leaves } = ctx;
    const tick = exitSeconds / N;
    const times = Array.from({ length: N }, (_, k) => [(k + 1) / (N + 1), k / (N + 1)]);
    return {
      frames: (p) => flipbook(ctx, matterFrames(ctx, o, p, times, 1, "x"), p, leaves, tick, "xf"),
      css: `\n${matterCss(fill, "x")}\n${flipCss(ctx, tick, "xf")}`,
      stop: [".xf"],
      extraGlyphs: MATTER_GLYPHS,
      knockOut: exitSeconds * HOLE_CLOSES,
    };
  },
};
