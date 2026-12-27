// Tagline layout shared by every reveal preset: row count, font size, row
// positions and the slot timeline. Pure numbers; the preset turns them into markup.
import { num } from "./svg.mjs";

/**
 * Taglines of one or more set lines ({ rows, spans, look, apart } each, face.mjs)
 * → { rows, lines } per tagline, lines = [{ from, height, spans }]: a line's first
 * row, the rows it has room for and its spans. Lines of one look have the rows of
 * the tallest among them, but for a tagline's last; a tagline with fewer rows than
 * the others sits half way down among theirs, and its narrower lines sit at
 * fraction `x` of the room left. A blank row goes between lines that look
 * different, and between all of one look whose letters would touch in any two;
 * more(p, l) rows on top of that between line l of tagline p and the next one.
 */
export function stackLines(taglines, x, more = () => 0) {
  const tall = new Map();
  for (const l of taglines.flat()) tall.set(l.look, Math.max(tall.get(l.look) ?? 0, l.rows.length));
  const lead = (l, lines) => Math.round((Math.max(...lines.map((k) => k.rows[0].length)) - l.rows[0].length) * x);
  const inked = (row, from, col) => (row[col - from] ?? " ") !== " ";
  const touch = (a, b, lines) => a.rows.length === tall.get(a.look) && [...a.rows.at(-1)].some((c, i) => {
    const col = i + lead(a, lines), from = lead(b, lines);
    return c !== " " && [col - 1, col, col + 1].some((n) => inked(b.rows[0], from, n));
  });
  const loose = new Set(taglines.flatMap((lines) => lines.slice(1).flatMap((l, i) =>
    (lines[i].apart && lines[i].look === l.look && touch(lines[i], l, lines) ? [l.look] : []))));
  const gap = (a, b) => (a.look !== b.look || loose.has(a.look) ? 1 : 0);
  const place = (lines, p) => { // the row each line starts at, and the one after the last
    let at = 0;
    return [...lines.map((l, i) => (at += i ? tall.get(lines[i - 1].look) + gap(lines[i - 1], l) + more(p, i - 1) : 0)), at + tall.get(lines.at(-1).look)];
  };
  const most = Math.max(0, ...taglines.map((lines, p) => place(lines, p).at(-1)));
  return taglines.map((lines, p) => {
    const cols = Math.max(...lines.map((l) => l.rows[0].length));
    const starts = place(lines, p), above = Math.floor((most - starts.at(-1)) / 2);
    const rows = [];
    const laid = lines.map((l, i) => {
      const indent = lead(l, lines);
      while (rows.length < above + starts[i]) rows.push(" ".repeat(cols));
      rows.push(...l.rows.map((r) => (" ".repeat(indent) + r).padEnd(cols)));
      return { from: above + starts[i], height: tall.get(l.look), spans: l.spans.map(([a, b]) => [a + indent, b + indent]) };
    });
    return { rows, lines: laid };
  });
}

const NO_ROOM = { left: 0, right: 0, up: 0, down: 0 };

/**
 * `around` = what the letters have beside them that has to fit in too: columns to the left and right, rows above and below.
 * Side effect: pads every tagline in figs, in place, to the same row count.
 */
export function layoutTaglines(cfg, figs, around = NO_ROOM) {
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
  const beside = around.left + around.right, ROWS = TROWS + around.up + around.down;
  const across = (W * t.fill) / (maxCols + beside) / adv, down = (H * t.maxHeight) / (ROWS * t.lineHeight);
  const TFONT = !TROWS ? 0 : +num(Math.min(across, down));
  const TPX = TFONT * adv;
  const TPY = TFONT * t.lineHeight;
  // Centred on tagline.y, and no closer to the edge than tagline.margin columns, as svg.mjs does across.
  const cap = Math.max(0, (H - ROWS * TPY) / 2 - t.margin * TPX);
  const middle = H / 2 + Math.min(cap, Math.max(-cap, (t.y - 0.5) * H)) + ((around.up - around.down) * TPY) / 2;
  // How far a line `cols` wide sits right of the header's middle: centred on
  // tagline.x, and no closer to the edge than tagline.margin columns.
  const aside = (cols) => {
    const room = Math.max(0, (W - (cols + beside) * TPX) / 2 - t.margin * TPX);
    return Math.min(room, Math.max(-room, (t.x - 0.5) * W)) + ((around.left - around.right) * TPX) / 2;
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
