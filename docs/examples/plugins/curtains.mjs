// curtains: a plugin for ascii-banner with one exit, a line closing like curtains.
// Yours to change: `ascii-banner dev` shows every save.
//
//   import curtainsPlugin from "./curtains.mjs";
//   export default { plugins: [curtainsPlugin], reveal: { exit: { preset: "curtains" } } };
//
// No imports: the helpers come as ctx.lib, so the file works wherever it is put.
// The whole contract: https://github.com/hartestarke/ascii-banner/blob/main/docs/plugins.md

// Classes and keyframes start with a name of their own, clear of everything else in the SVG.
const CLS = "x-curtains";
const THIN = "▒░"; // what a cell turns into on its way out, a tick each

export default {
  name: "curtains",
  exits: {
    "curtains": {
      // reveal.exit.options: a key that is not here, or a value of another type, is an error.
      defaults: {
        from: "sides", // where it begins: "sides" or "middle"
        ragged: 0.25, // how uneven the edge is, 0 to 1
      },

      // What the types do not say. Each check names reveal.exit.options.<key> by itself.
      validate(o, v) {
        v.oneOf("from", ["sides", "middle"]);
        v.unit("ragged");
      },

      // The settled line is taken away for you; these frames take its place for exitTicks
      // ticks. A piece shows `glyph` in the cell at row i, column c for the ticks
      // [from, to), in the class `look` or, without one, as the letters are.
      render(ctx) {
        const { o, figs, exitTicks: N, exitSeconds, fill, jitter, lib } = ctx;
        const thin = Math.min(THIN.length, N - 1); // a very short exit has no time for all
        const pieces = figs.map((rows, p) => {
          const half = (rows[0].length - 1) / 2 || 1;
          return lib.inked(ctx, p).flatMap(({ i, c, glyph }) => {
            const out = Math.abs(c - half) / half; // 0 in the middle, 1 at the sides
            const order = (1 - o.ragged) * (o.from === "sides" ? 1 - out : out) + o.ragged * jitter(i * 389 + c);
            const goes = 1 + Math.round(order * (N - 1 - thin));
            return [
              { i, c, glyph, from: 0, to: goes },
              ...[...THIN].slice(0, thin).map((g, k) => ({ i, c, glyph: g, from: goes + k, to: goes + k + 1, look: `${CLS}-thin` })),
            ];
          });
        });
        const { frames, css } = lib.cellFrames(ctx, pieces, `${CLS}-f`);
        return {
          frames, // (p) => the markup of tagline p
          css: `\n.${CLS}-thin{${fill(1)}}\n${css}`, // fill(alpha) = whatever the letters are painted in
          stop: [`[class^=${CLS}]`], // what stands still for who asks for less motion
          extraGlyphs: THIN, // drawn besides the letters' own: the build checks that the font has them
          knockOut: exitSeconds / 2, // for how long the field stays off the place of the letters
        };
      },
    },
  },
};
