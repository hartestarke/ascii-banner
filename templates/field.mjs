// __NAME__: a plugin for ascii-banner with one field preset, a heartbeat on a
// monitor. Yours to change: `ascii-banner dev` shows every save.
//
//   import __IDENT__ from "./__FILE__";
//   export default { plugins: [__IDENT__], field: { preset: "__NAME__" } };
//
// No imports: the helpers come as `lib`, so the file works wherever it is put.
// The whole contract: https://github.com/hartestarke/ascii-banner/blob/main/docs/plugins.md

const LINE = 2.6; // px
// One beat: how far across it each wave stands, how wide it is and how high, below 0 = down.
const WAVES = [[0.2, 0.03, 0.12], [0.36, 0.009, -0.14], [0.4, 0.011, 1], [0.44, 0.011, -0.3], [0.64, 0.05, 0.24]];
const beat = (at) => WAVES.reduce((sum, [mid, wide, high]) => sum + high * Math.exp(-(((at - mid) / wide) ** 2) / 2), 0);

export default {
  name: "__NAME__",
  fields: {
    "__NAME__": {
      // field.options: a key that is not here, or a value of another type, is an error.
      defaults: {
        beats: 4, // over the width
        sweeps: 1, // of the light per loop, a whole number
        height: 0.5, // of a beat, of the banner's
        fade: 1.4, // how fast the line goes out behind the light
      },
      ramp: ".: -~ += *o O0 #@", // glyphs dark to bright, a space between the levels, or a glyph set: "classic"
      bands: 3, // steps of opacity the ramp is drawn in: 1, 2 or 3
      gamma: 1, // above 1 = darker; 1.35 if left out
      // How it is drawn where the config does not say. "shape" cells draw lines as strokes; without a look they are large and "ramp", for soft shades.
      look: { cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8 },

      // What the types do not say. Each check names field.options.<key> by itself.
      validate(o, v) {
        v.positive("beats");
        v.int("sweeps", 1, "a part of one would jump where the loop starts again");
        v.fraction("height");
        v.positive("fade");
      },

      // Runs once and returns the brightness, 0 to 1, of the cell at (col, row) in frame f.
      // g: COLS x ROWS cells of PX x PY px on a banner of W x H px, and NF frames, the loop.
      // Frame NF has to look like frame 0, so everything makes whole turns in f / g.NF.
      make(g, o, cfg, { frac, perFrame, stroke }) {
        const line = Array.from({ length: g.COLS + 1 }, (_, col) => [col * g.PX, g.H * (0.62 - o.height * beat(frac((o.beats * col) / g.COLS)))]);
        // perFrame() asks once a frame, t from 0 to 1, for the brightness of all cells, row by row.
        return perFrame(g, (t) => {
          const cells = new Float32Array(g.COLS * g.ROWS);
          for (let col = 0; col < g.COLS; col++) {
            const age = frac(o.sweeps * t - col / g.COLS); // 0 = the light is here now
            stroke(cells, g, ...line[col], ...line[col + 1], LINE, (1 - age) ** o.fade);
          }
          return cells;
        });
      },
    },
  },
};
