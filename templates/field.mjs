// __NAME__: a plugin for ascii-banner with one field preset, a double helix
// turning across the banner. Yours to change: `ascii-banner dev` shows every save.
//
//   import __IDENT__ from "./__FILE__";
//   export default { plugins: [__IDENT__], field: { preset: "__NAME__", cells: "shape" } };
//
// cells: "shape" draws it in strokes and blocks; without it, in the glyphs of `ramp`.
// No imports: the helpers come as `lib`, so the file works wherever it is put.
// The whole contract: https://github.com/hartestarke/ascii-banner/blob/main/docs/plugins.md

const STRAND = 0.022; // how thick a strand is, in widths of the banner
const FAR = 0.25; // brightness of a strand at its farthest, 1 at its nearest
const RUNG = 0.4; // brightness of the rungs between them

export default {
  name: "__NAME__",
  fields: {
    "__NAME__": {
      // field.options: a key that is not here, or a value of another type, is an error.
      defaults: {
        turns: 2, // of the helix over the width
        speed: 2, // turns per loop, a whole number; below 0 = the other way
        size: 0.8, // of the height
        rungs: 13, // to a turn; 0 = none
      },
      ramp: ".: -~ += *o O0 #@", // glyphs dark to bright, a space between the levels, or a glyph set: "classic"
      bands: 3, // steps of opacity the ramp is drawn in: 1, 2 or 3
      gamma: 1, // above 1 = darker; 1.35 if left out

      // What the types do not say. Each check names field.options.<key> by itself.
      validate(o, v) {
        v.positive("turns");
        v.int("speed", null, "a part of a turn would jump where the loop starts again");
        v.fraction("size");
        v.int("rungs", 0);
      },

      // Runs once and returns the brightness, 0 to 1, of the cell at (col, row) in frame f.
      // g: COLS x ROWS cells of PX x PY px on a banner of W x H px, and NF frames, the loop.
      // Frame NF has to look like frame 0, so everything makes whole turns in f / g.NF.
      make(g, o, cfg, { TAU, frac, space, smooth }) {
        const at = space(g); // cells in widths of the banner on both axes, so a circle is round
        const reach = o.size * at.cy;
        const rungs = o.turns * o.rungs, thin = (rungs * g.PX) / g.W; // a rung is one cell wide
        return (col, row, f) => {
          const angle = TAU * (o.turns * at.x(col) + (o.speed * f) / g.NF);
          const y = at.y(row) - at.cy;
          const strand = (a) => {
            const near = 0.5 + 0.5 * Math.cos(a);
            return smooth(STRAND, 0, Math.abs(y - reach * Math.sin(a))) * (FAR + (1 - FAR) * near);
          };
          const rung = frac(rungs * at.x(col)) < thin && Math.abs(y) < reach * Math.abs(Math.sin(angle)) ? RUNG : 0;
          return Math.max(strand(angle), strand(angle + Math.PI), rung);
        };
      },
    },
  },
};
