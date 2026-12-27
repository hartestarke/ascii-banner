// Tagline layout shared by every reveal preset: row count, font size, row
// positions and the slot timeline. Pure numbers; the preset turns them into markup.
import { num } from "./svg.mjs";

/**
 * Taglines of one or more figlet lines ({ rows, spans } each) → { rows, lines }
 * per tagline, lines = [{ from, height, spans }]: a line's first row, the rows it has
 * room for and its spans. Every line but a tagline's last takes the rows of the tallest
 * line of all, a tagline with fewer lines than the others sits half way down
 * among theirs, and its narrower lines sit at fraction `x` of the room left. With
 * `apart`, a blank row goes between the lines of all if letters would touch in any.
 */
export function stackLines(taglines, x, apart = false) {
  const tall = Math.max(0, ...taglines.flat().map((l) => l.rows.length));
  const most = Math.max(0, ...taglines.map((lines) => lines.length));
  const lead = (l, lines) => Math.round((Math.max(...lines.map((k) => k.rows[0].length)) - l.rows[0].length) * x);
  const inked = (row, from, col) => (row[col - from] ?? " ") !== " ";
  const touch = (a, b, lines) => a.rows.length === tall && [...a.rows.at(-1)].some((c, i) => {
    const col = i + lead(a, lines), from = lead(b, lines);
    return c !== " " && [col - 1, col, col + 1].some((n) => inked(b.rows[0], from, n));
  });
  const gap = apart && taglines.some((lines) => lines.some((l, i) => i > 0 && touch(lines[i - 1], l, lines))) ? 1 : 0;
  return taglines.map((lines) => {
    if (most === 1) return { rows: lines[0].rows, lines: [{ from: 0, height: tall, spans: lines[0].spans }] };
    const cols = Math.max(...lines.map((l) => l.rows[0].length));
    const blank = " ".repeat(cols);
    const rows = Array.from({ length: Math.floor(((most - lines.length) * (tall + gap)) / 2) }, () => blank);
    const laid = [];
    lines.forEach((l, i) => {
      const indent = lead(l, lines);
      laid.push({ from: rows.length, height: tall, spans: l.spans.map(([a, b]) => [a + indent, b + indent]) });
      rows.push(...l.rows.map((r) => (" ".repeat(indent) + r).padEnd(cols)));
      if (i < lines.length - 1) for (let k = l.rows.length; k < tall + gap; k++) rows.push(blank);
    });
    return { rows, lines: laid };
  });
}

/** Side effect: pads every tagline in figs, in place, to the same row count. */
export function layoutTaglines(cfg, figs) {
  const { width: W, height: H } = cfg.size;
  const t = cfg.tagline;
  const r = cfg.reveal;
  const adv = cfg.font.advance;
  // Every tagline gets the same row count so row i means the same thing in all
  // of them (fonts can end some glyphs with blank rows that figlet() drops).
  const TROWS = Math.max(0, ...figs.map((rows) => rows.length));
  for (const rows of figs) while (rows.length < TROWS) rows.push(" ".repeat(rows[0].length));
  const maxCols = Math.max(0, ...figs.map((rows) => rows[0].length));
  // Font size: fit the widest line, capped by the height budget; rounded to
  // 0.1px because that is what the SVG carries, and the pitch derives from it.
  // No taglines → 0, so the unused tagline CSS stays finite.
  const across = (W * t.fill) / maxCols / adv, down = (H * t.maxHeight) / (TROWS * t.lineHeight);
  const TFONT = !TROWS ? 0 : +num(Math.min(across, down));
  const TPX = TFONT * adv;
  const TPY = TFONT * t.lineHeight;
  // Centred on tagline.y, and no closer to the edge than tagline.margin columns, as svg.mjs does across.
  const cap = Math.max(0, (H - TROWS * TPY) / 2 - t.margin * TPX);
  const middle = H / 2 + Math.min(cap, Math.max(-cap, (t.y - 0.5) * H));
  // How far a line `cols` wide sits right of the header's middle: centred on
  // tagline.x, and no closer to the edge than tagline.margin columns.
  const aside = (cols) => {
    const room = Math.max(0, (W - cols * TPX) / 2 - t.margin * TPX);
    return Math.min(room, Math.max(-room, (t.x - 0.5) * W));
  };
  /** Left edge of a tagline `cols` wide, as the SVG carries it. */
  const left = (cols) => num((W - cols * TPX) / 2 + aside(cols));
  const rowY = (i) => middle - (TROWS * TPY) / 2 + TPY / 2 + i * TPY;
  // Tagline p owns the slot [p·SLOT_T, (p+1)·SLOT_T) of a TDUR loop: `seconds`
  // of reveal, then `hold` settled; outside its slot it is fully hidden.
  const SLOT_T = r.seconds + r.hold;
  const TDUR = figs.length * SLOT_T || cfg.field.loopSeconds;
  const NT = Math.round(r.seconds * r.fps);
  // Tick k's time: NT ticks spread over exactly `seconds`, so rounding NT can
  // never push the last tick past the slot into the next line.
  const tickT = (k) => (k * r.seconds) / NT;
  return { TROWS, maxCols, TFONT, tooTall: down < across, aside, left, middle, TPX, TPY, rowY, SLOT_T, TDUR, NT, tickT };
}
