// Encrypt: the line locks itself up again, decrypt's film run back. Cells come
// loose into cycling noise in a ragged sweep from the end of the line, slowly
// at first, until all of it is noise. There the noise lights up and stands
// still, locked; then it wears out, cell by cell through the faintest glyphs of
// the pool, while the field comes back through it.
import { cellFrames, closeHole, inked } from "./cells.mjs";

const LOCKS = 0.45; // share of the exit after which all is noise
const WEARS = 0.62; // share after which the first cells are gone
const GATHERS = 1.7; // how slowly the sweep gets going: 1 = steady
const THINS = 1.7; // how much of the noise goes early rather than late: 1 = evenly
const FADES = 0.11; // share of the exit it takes a cell to go
const FAINT = 0.6; // alpha of a cell about to go, as a share of noiseAlpha
// The pool runs from dim glyphs to bright ones. The share of it that noise is
// drawn from: a cell just come loose, the locked line, a cell about to go.
const HOT = [0.6, 1], LOCKED = [0.3, 1], WORN = [0, 0.4], ANY = [0, 1];

export default {
  defaults: {
    spread: 14, // columns over which settled and loose cells mix
    noiseAlpha: 0.65,
  },

  validate(o, v) {
    v.nonNeg("spread");
    v.unit("noiseAlpha");
  },

  render(ctx) {
    const { o, figs, pool, fill, jitter, exitTicks: N, exitSeconds } = ctx;
    const lock = Math.max(1, Math.round(N * LOCKS)), wear = Math.round(N * WEARS);
    const fades = Math.max(1, Math.round(N * FADES));
    const pieces = figs.map((rows, p) => {
      const cols = rows[0].length;
      return inked(ctx, p).flatMap(({ i, c, glyph }) => {
        const r = (slot) => jitter(p * 7919 + i * 977 + c * 31 + slot * 131 + 7);
        const far = (cols - 1 - c + o.spread * r(1)) / (cols + o.spread);
        const loose = Math.max(1, Math.ceil(lock * far ** (1 / GATHERS)));
        const over = wear + 1 + Math.floor((N - wear) * (1 - (1 - r(2)) ** (1 / THINS)));
        const gone = Math.min(N, over + ((over + i) % 2));
        const list = [{ i, c, glyph, from: 0, to: loose }];
        const noise = (from, to, look, draw, [lo, hi]) => {
          if (from < to) list.push({ i, c, glyph: pool[Math.floor((lo + (hi - lo) * draw) * pool.length)], from, to, look });
        };
        // Even rows change on even ticks, odd ones on odd ticks: at half the weight something still changes on every tick.
        for (let k = loose, to; k < lock; k = to) {
          to = k + 1 + ((k + i + 1) % 2);
          noise(k, Math.min(to, lock), ...(k === loose ? ["xnh", r(4 + k), HOT] : ["xnn", r(4 + k), ANY]));
        }
        const fade = Math.max(lock, gone - fades);
        noise(lock, fade, "xnh", r(3), LOCKED);
        noise(fade, gone, "xnd", r(4), WORN);
        return list;
      });
    });
    const { frames, css } = cellFrames(ctx, pieces, "xn");
    const hole = closeHole(ctx, "xnk", (_, k) => ({ alpha: k > wear ? 1 - (k - wear) / (N - wear) : 1 }));
    return {
      frames: (p) => hole.defs(p) + frames(p),
      css: `\n.xnd{${fill(o.noiseAlpha * FAINT)}}.xnn{${fill(o.noiseAlpha)}}.xnh{${fill(1)}}\n${css}${hole.css}`,
      stop: ["[class^=xn]", ...hole.stop],
      extraGlyphs: pool.join(""),
      knockOut: exitSeconds,
    };
  },
};
