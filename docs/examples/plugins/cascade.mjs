// cascade: a plugin for ascii-banner with one reveal, the rows of a line falling
// into place one after another. Yours to change: `ascii-banner dev` shows every save.
//
//   import cascadePlugin from "./cascade.mjs";
//   export default { plugins: [cascadePlugin], reveal: { preset: "cascade" } };
//
// A README runs no scripts, so a reveal is markup and CSS keyframes. No imports: the
// helpers come as ctx.lib, so the file works wherever it is put.
// The whole contract: https://github.com/hartestarke/ascii-banner/blob/main/docs/plugins.md

// Classes and keyframes start with a name of their own, clear of everything else in the SVG.
const CLS = "x-cascade";
const FIRST = { top: (i) => i, bottom: (i, last) => last - i, middle: (i, last) => Math.floor(Math.abs(i - last / 2)) };

export default {
  name: "cascade",
  reveals: {
    "cascade": {
      // reveal.options: a key that is not here, or a value of another type, is an error.
      defaults: {
        first: "top", // the row that lands first: "top", "bottom" or "middle"
        drop: 1.5, // rows each one falls from; below 0 = it rises
      },

      // What the types do not say. Each check names reveal.options.<key> by itself.
      validate(o, v) {
        v.oneOf("first", Object.keys(FIRST));
      },

      // figs[p] = the rows of tagline p. Its slot lasts SLOT_T s, all of them together TDUR s.
      render({ o, cfg, figs, layout: { TROWS, TPY, SLOT_T, TDUR }, H, num2, pct, wrap, rowText, rowKnock, delays, lib }) {
        if (!figs.length) return lib.EMPTY;
        const hidden = lib.offCanvas(H); // out of sight; `visibility` would not hide what is inside
        const turn = (i) => FIRST[o.first](i, TROWS - 1);
        const turns = Math.max(...figs[0].map((_, i) => turn(i))) + 1;
        const lands = (k) => (k * cfg.reveal.seconds) / turns;

        // A row has the class that hides it, the one that delays it to its tagline's slot, and its turn's.
        const rows = (p, row) => wrap(p, figs[p].map((_, i) => {
          const text = row(p, i);
          return text && `<g class="${CLS} ${CLS}-d${p} ${CLS}-t${turn(i)}">${text}</g>`;
        }).join(""));

        const fall = Array.from({ length: turns }, (_, k) => {
          const name = `${CLS}-t${k}`;
          return lib.animate(name, TDUR) + lib.keyframes(name, [
            ["0", hidden],
            [pct(lands(k)), `transform:translateY(${num2(-o.drop * TPY)}px);opacity:0;animation-timing-function:ease-out`],
            [pct(lands(k + 1)), "transform:none;opacity:1"],
            [pct(SLOT_T), hidden],
            ["100", hidden],
          ]);
        });
        return {
          ...lib.EMPTY,
          css: `\n.${CLS}{${hidden}}${fall.join("")}\n${delays(`${CLS}-d`)}`, // delays come after the animations
          overlay: figs.map((_, p) => rows(p, rowText)).join("\n"),
          knockout: figs.map((_, p) => rows(p, rowKnock)).join(""), // the same for the hole they leave in the field
          // For who asks for less motion: what stands still, and the first line in its place.
          reducedMotionCss: { stop: [`.${CLS}`], settle: `.${CLS}-d0{transform:none}` },
        };
      },
    },
  },
};
