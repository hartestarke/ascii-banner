// Typewriter: the line is typed letter by letter. Each tagline character is one
// keystroke that shows its whole figlet glyph, every row at once, and a cursor
// block sits right after the last typed letter. Keystrokes land on reveal ticks
// at uneven but deterministic intervals over `seconds`, the last on the final
// tick. A glyph's columns come from the figlet layout's spans: fitting and
// smushing leave no blank column between letters to find them by. A tagline of
// several lines is typed one line after another, each in a window of its own
// and all with the one cursor. The window
// works like scramble's (Firefox ignores transforms on a clipPath's children):
// the clipped group slides right, the inner group counter-slides the glyphs.
// The knockout copy rides the same window plus a black cursor, so the hole in
// the field follows the typing.
import { EMPTY, animate, keyframes, slideKeyframes } from "./common.mjs";

// Seeds of a stroke's interval draw: keep taglines and strokes on distinct jitter() inputs.
const SEED_TAGLINE = 1009;
const SEED_STROKE = 37;
const SEED_OFFSET = 3;

/**
 * The last of n keystrokes to have landed by each tick k = 0..NT, -1 = none.
 * Keystroke i lands where the running sum of the interval weights weight(i)
 * reaches its share of ticks 1..NT, rounded and never before the previous
 * stroke, so the last one lands on NT.
 */
function landing(n, NT, weight) {
  let total = 0;
  const cum = Array.from({ length: n }, (_, i) => (total += weight(i)));
  let tick = 1;
  // With every weight 0 (jitter 1 can draw zeros) there is no pace to follow: all strokes land on NT.
  const strokes = cum.map((c) => (tick = Math.max(tick, total > 0 ? Math.round((NT * c) / total) : NT)));
  const landed = [];
  for (let k = 0, j = -1; k <= NT; k++) {
    while (j + 1 < n && strokes[j + 1] <= k) j++;
    landed.push(j);
  }
  return landed;
}

export default {
  defaults: {
    cursor: "█",
    blink: 0, // period in seconds; 0 = the cursor leaves when the line settles
    jitter: 0.5, // spread of the keystroke intervals: 0 = even, 1 = from almost nothing to twice the mean
  },

  validate(o, v) {
    // One code point fills one column; control characters can't go into XML.
    v.check([...o.cursor].length <= 1 && !/[\x00-\x1F\x7F]/.test(o.cursor), "cursor",
      `must be one character or "", got ${JSON.stringify(o.cursor)}`);
    v.nonNeg("blink");
    v.check(o.blink === 0 || o.blink >= 0.1, "blink", `must be 0 or at least 0.1 s, got ${o.blink}`);
    v.unit("jitter");
  },

  render(ctx) {
    const { o, cfg, layout, figs, lines, H, CUT, esc, num, num2, pct, jitter, wrap, rowText, rowKnock, delays } = ctx;
    if (!figs.length) return EMPTY;
    const { maxCols, TPX, TPY, rowY, SLOT_T, TDUR, NT, tickT } = layout;
    const S = cfg.reveal.seconds;
    // Margin columns between the window edge and the text, enough to keep the
    // knockout stroke hidden before the first tick and uncut once settled.
    const MC = Math.max(1, Math.ceil((CUT / 2 + 1) / TPX));
    const LW = (maxCols + 2 * MC) * TPX;
    const defs = `<clipPath id="tw"><rect x="${num2(-MC * TPX - LW)}" width="${num2(LW)}" height="${H}"/></clipPath>`;
    const tx = (x) => (x ? `transform:translateX(${num2(x)}px)` : "transform:none");

    let css = "";
    const overlay = [];
    const cuts = [];
    const settle = [];
    figs.forEach((rows, p) => {
      const cols = rows[0].length;
      const typing = lines[p], several = typing.length > 1;
      const strokes = typing.flatMap(({ spans }, l) => spans.map(([, end]) => ({ l, end })));
      const landed = landing(strokes.length, NT, (i) =>
        1 + o.jitter * (2 * jitter(p * SEED_TAGLINE + i * SEED_STROKE + SEED_OFFSET) - 1));
      const windows = typing.map(({ from }, l) => {
        const id = several ? `${p}_${l}` : `${p}`;
        const first = strokes.findIndex((s) => s.l === l), last = strokes.findLastIndex((s) => s.l === l);
        // A line's last stroke opens the right margin.
        const front = (k) => (landed[k] < first ? 0 : landed[k] < last ? MC + strokes[landed[k]].end : cols + 2 * MC);
        css += animate(`tw${id}`, TDUR) + animate(`twi${id}`, TDUR) +
          slideKeyframes(ctx, `tw${id}`, (k) => tx(front(k) * TPX), "transform:none") +
          slideKeyframes(ctx, `twi${id}`, (k) => tx(-front(k) * TPX), "transform:none");
        if (p === 0) settle.push(`.tw${id}{${tx(front(NT) * TPX)}}.twi${id}{${tx(-front(NT) * TPX)}}`);
        const own = rows.map((_, i) => i).slice(from, typing[l + 1]?.from);
        return (row) => `<g class="tw${id} twd${p}" clip-path="url(#tw)"><g class="twi${id} twd${p}">${own.map((i) => row(p, i)).join("")}</g></g>`;
      });

      let cursor = "";
      let knockCursor = "";
      if (o.cursor) {
        // Every line has a cursor of its own, which shows while that line is typed.
        const spot = (k) => (landed[k] < 0 ? { l: 0, end: Math.max(0, typing[0].spans[0][0]) } : strokes[landed[k]]);
        typing.forEach(({ from: top, height }, l) => {
          const id = several ? `${p}_${l}` : `${p}`;
          const place = (k) => (spot(k).l !== l ? "opacity:0" : `${several ? "opacity:1;" : ""}${tx(spot(k).end * TPX)}`);
          const stops = [["0", several ? place(0) : `opacity:1;${place(0)}`]];
          for (let k = 1; k < NT; k++) if (place(k) !== place(k - 1)) stops.push([pct(tickT(k)), place(k)]);
          const stays = o.blink > 0 && l === typing.length - 1; // once settled, at the end of the last line
          stops.push([pct(S), `${tx((several ? typing[l].spans.at(-1)[1] : cols) * TPX)};opacity:${stays ? 1 : 0}`]);
          if (stays)
            for (let j = 1, t = S + o.blink / 2; t < SLOT_T - 1e-9; j++, t = S + (j * o.blink) / 2)
              stops.push([pct(t), `opacity:${j % 2 ? 0 : 1}`]);
          stops.push([pct(SLOT_T), "opacity:0"], ["100", "opacity:0"]);
          css += animate(`twc${id}`, TDUR) + keyframes(`twc${id}`, stops);
          // One <text> for the whole height of a line: the x/y lists place a glyph per row.
          const block = (cls) =>
            `<g class="twc twc${id} twd${p}"><text class="${cls}" x="${Array(height).fill(0).join(" ")}" y="${Array.from({ length: height }, (_, i) => num(rowY(top + i))).join(" ")}">${esc(o.cursor.repeat(height))}</text></g>`;
          cursor += block("tg tx");
          knockCursor += block("tg");
        });
      }
      overlay.push(wrap(p, windows.map((win) => win(rowText)).join("") + cursor));
      if (CUT > 0) cuts.push(wrap(p, windows.map((win) => win(rowKnock)).join("") + knockCursor));
    });
    return {
      defs,
      css: `\n.twc{opacity:0}\n${css}\n${delays("twd")}`,
      overlay: overlay.join("\n"),
      knockout: cuts.join(""),
      reducedMotionCss: { stop: ["[class^=tw]"], settle: settle.join("") },
      extraGlyphs: o.cursor,
    };
  },
};
