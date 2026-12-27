// Erase: somebody holds backspace. Typewriter's way back: its cursor returns to
// the end of the line, takes one letter, hesitates like a key about to repeat,
// then runs back to the start, a tagline of several lines from the last line up. Alone at the start, it blinks once and goes too.
import { cellFrames, closeHole, inked } from "./cells.mjs";

const ALONE = 0.22; // share of the exit the cursor stays for after the last letter
const REPEATS = 0.07; // share of the exit a stroke takes at most, once the key repeats
const HESITATES = [0.6, 0.4]; // shares of the pause that the first strokes are apart by, on top of the pace
const BLINK = 4; // beats of that share, the last four of the exit: on, on, off, on

/**
 * First column of a letter on each row of its line, where the letter before it
 * reaches as far as column `reach`. Fitted letters share columns: upright ones
 * part at the end of the earlier letter, slanted ones along its slanted end.
 */
function cutsBefore(rows, start, reach, slanted) {
  return rows.map((_, r) => (slanted ? Math.max(start, Math.min(reach, reach + 1 - r)) : reach));
}

/** Whether a line's strokes lean like italics: more of them / than | and \ together. */
function leans(rows) {
  const count = (g) => rows.join("").split(g).length - 1;
  return count("/") > count("|") + count("\\");
}

/**
 * The letters of tagline p in the order they are deleted, each { l, from,
 * height } of its line, { start, end } = where the cursor stands after and
 * before, and `cuts`, its first column on each row.
 */
function lettersOf({ figs, lines }, p) {
  return lines[p].flatMap(({ from, height, spans }, l) => {
    const rows = figs[p].slice(from, from + height), slanted = leans(rows);
    let reach = 0;
    return spans.map(([a, b], i) => {
      const start = i ? reach : Math.max(0, a);
      const cuts = i ? cutsBefore(rows, Math.min(a, reach), reach, slanted) : rows.map(() => 0);
      reach = Math.max(reach, b);
      return { l, from, height, start, end: reach, cuts };
    });
  }).reverse();
}

/**
 * Ticks at which n strokes land, the last on tick T of the exit's N. A short
 * line starts later instead of going slower: a held key repeats at its own pace.
 */
function landing(n, T, N, pause) {
  const held = n > 1 ? pause * (T - 1) : 0;
  const pace = n > 1 ? Math.min(N * REPEATS, (T - 1 - held) / (n - 1)) : 0;
  const share = HESITATES.slice(0, n - 1), whole = share.reduce((a, b) => a + b, 0);
  let t = T - held - pace * (n - 1);
  return Array.from({ length: n }, (_, i) => {
    if (i) t += pace + (share[i - 1] ? (held * share[i - 1]) / whole : 0);
    return Math.min(T, Math.max(1, Math.round(t)));
  });
}

export default {
  defaults: {
    cursor: "█",
    pause: 0.3, // share of the time the first strokes hesitate for; 0 = an even pace from the start
  },

  validate(o, v) {
    // One code point fills one column; control characters can't go into XML.
    v.check([...o.cursor].length <= 1 && !/[\x00-\x1F\x7F]/.test(o.cursor), "cursor",
      `must be one character or "", got ${JSON.stringify(o.cursor)}`);
    v.unit("pause");
  },

  render(ctx) {
    const { o, figs, lines, layout: { TPX, TPY, rowY }, H, exitTicks: N, exitSeconds } = ctx;
    const last = Math.max(1, N - Math.max(1, Math.round(N * ALONE)));
    const films = figs.map((_, p) => {
      const strokes = lettersOf(ctx, p);
      const at = landing(strokes.length, last, N, o.pause);
      const pieces = inked(ctx, p).map((cell) => {
        const own = strokes.findIndex(({ from, height, cuts }) => cell.i >= from && cell.i < from + height && cell.c >= cuts[cell.i - from]);
        return { ...cell, from: 0, to: at[own] };
      });
      // Where the cursor stands: before each stroke at the letter's end, after the last at the line's start.
      const spots = strokes.map((s, k) => ({ ...s, c: s.end, since: k ? at[k - 1] : 0, until: at[k] }));
      spots.push({ ...strokes.at(-1), c: strokes.at(-1).start, since: at.at(-1), until: N });
      return { pieces, spots };
    });
    const pieces = films.map(({ pieces: letters, spots }) => {
      const cursor = spots.flatMap(({ from: top, height, c, since, until }, k) => {
        if (!o.cursor.trim() || since >= until) return [];
        const beat = k === spots.length - 1 ? Math.floor((N - last) / BLINK) : 0; // 0 = no time to blink
        const shown = beat ? [[since, until - 2 * beat], [until - beat, until]] : [[since, until]];
        return shown.flatMap(([from, to]) => Array.from({ length: height }, (_, r) => ({ i: top + r, c, glyph: o.cursor, from, to })));
      });
      return [...letters, ...cursor];
    });
    const { frames, css } = cellFrames(ctx, pieces, "xe");
    // The field closes in behind the cursor.
    const hole = closeHole(ctx, "xek", (p, k) => {
      if (!k) return { open: null };
      const { l, from, height, c } = films[p].spots.findLast((s) => s.since <= k);
      const top = l ? rowY(from) - TPY / 2 : -H;
      const bottom = l < lines[p].length - 1 ? rowY(from + height) - TPY / 2 : 2 * H;
      const above = [-H, -H, figs[p][0].length * TPX + H, top];
      return { open: [...(l ? [above] : []), [-H, top, (c + 1) * TPX, bottom]] };
    });
    return {
      frames: (p) => hole.defs(p) + frames(p),
      css: `\n${css}${hole.css}`,
      stop: ["[class^=xe]", ...hole.stop],
      extraGlyphs: o.cursor,
      knockOut: exitSeconds,
    };
  },
};
