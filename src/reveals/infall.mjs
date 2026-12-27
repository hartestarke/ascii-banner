// Infall: a line streams out of the disc around the field's focus and settles
// left to right (src/infall.mjs). Exit "infall" is the way back.
import { MATTER_GLYPHS, ORBIT_OPTIONS, flipCss, flipbook, matterCss, matterFrames, validateOrbit } from "../infall.mjs";
import { EMPTY, animate, keyframes, offCanvas } from "./common.mjs";

export default {
  defaults: ORBIT_OPTIONS,
  validate: validateOrbit,

  render(ctx) {
    const { o, cfg, layout, figs, H, CUT, fill, pct, wrap, textRows, knockRows, delays } = ctx;
    if (!figs.length) return EMPTY;
    const { SLOT_T, TDUR, NT } = layout;
    const { seconds } = cfg.reveal;
    const tick = seconds / NT;
    const times = Array.from({ length: NT }, (_, k) => [1 - (k + 1) / (NT + 1), 1 - k / (NT + 1)]);
    const way = (p) => flipbook(ctx, matterFrames(ctx, o, p, times, -1, "i"), p, 0, tick, "if");

    const HIDE = offCanvas(H);
    // The hole for the letters opens as most of them have landed.
    const show = (name, from) => animate(name, TDUR) +
      keyframes(name, [["0", HIDE], [pct(from), "transform:none"], [pct(SLOT_T), HIDE], ["100", HIDE]]);
    return {
      defs: "",
      css: `\n${matterCss(fill, "i")}\n${flipCss(ctx, tick, "if")}` +
        `\n.is,.ik{${HIDE}}${show("is", seconds)}${CUT > 0 ? show("ik", seconds * 0.7) : ""}\n${delays("id")}`,
      overlay: figs.map((_, p) => wrap(p, `${way(p)}<g class="is id${p}">${textRows(p)}</g>`)).join("\n"),
      knockout: CUT > 0 ? figs.map((_, p) => wrap(p, `<g class="ik id${p}">${knockRows(p)}</g>`)).join("") : "",
      reducedMotionCss: { stop: [".if", ".is", ".ik"], settle: ".is.id0,.ik.id0{transform:none}" },
      extraGlyphs: MATTER_GLYPHS,
    };
  },
};
