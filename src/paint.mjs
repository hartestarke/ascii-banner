// The colours of taglines whose lines have colours of their own. The lines of a
// tagline stand over one another, so all of it can be painted with one vertical
// gradient that jumps from line to line: whatever draws the letters, a reveal's
// noise included, takes the colour of the row it is in. What an exit takes off the
// letters crosses the lines, so that is in the colours of the biggest one throughout.
import { NO_FIELD } from "./fields/index.mjs";
import { linesOf } from "./lines.mjs";

const ID = "tp";

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** The colour `t` of the way, 0..1, along evenly spread #rrggbb stops. */
export function colourAt(stops, t) {
  const at = Math.min(1, Math.max(0, t)) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(at));
  const [a, b] = [channels(stops[k]), channels(stops[k + 1])];
  return `#${a.map((v, c) => Math.round(v + (b[c] - v) * (at - k)).toString(16).padStart(2, "0")).join("")}`;
}

const NO_ROOM = { beside: 0, up: 0, down: 0 };

/**
 * → null if every line is in the colours of the tagline block `t`, else { defs,
 * gradients, of }: of[p] = tagline p's { fill, loose, at, line }: fill = a colour
 * or url(#id), loose = that of what has left the letters; at(i) = the flat colour in
 * the middle of row i, line(l) = the fill of line l alone. Under tagline.field,
 * whose mask the letters are, of[p] is { boxes } = [{ line, y, height, fill }] of
 * the lines with colours of their own. laid[p].lines as stackLines() gives them,
 * roomOf(p, l) = the rows line l's depth takes above and below it (depthRoom().of).
 */
export function linePaint(t, taglines, laid, { TFONT, TPY, TROWS, rowY }, blockHeight, roomOf = () => NO_ROOM) {
  const sets = taglines.map((entry) => linesOf(entry, t));
  const owns = (l) => l.color !== null || l.gradient !== null;
  if (!sets.flat().some(owns)) return null;
  const edge = (i) => rowY(0) + (i - 0.5) * TPY; // the top of row i
  const hang = Math.max(0, blockHeight * TFONT - TPY) / 2; // of a block over its row
  const masked = t.field.preset !== NO_FIELD;
  const defs = new Map(); // gradient's markup without its id → id

  /** The stops [{ y, c }] as a flat colour, if they are of one, or as a gradient's url(). */
  const fillOf = (stops) => {
    if (new Set(stops.map((s) => s.c)).size === 1) return stops[0].c;
    const [y1, y2] = [stops[0].y, stops.at(-1).y];
    const markup = `gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${+y1.toFixed(2)}" y2="${+y2.toFixed(2)}">${stops.map(({ y, c }) =>
      `<stop offset="${+((y - y1) / (y2 - y1)).toFixed(4)}" stop-color="${c}"/>`).join("")}</linearGradient>`;
    if (!defs.has(markup)) defs.set(markup, `${ID}${defs.size}`);
    return `url(#${defs.get(markup)})`;
  };
  const of = sets.map((lines, p) => {
    const rows = laid[p].lines.map(({ from, height }) => [from, Math.min(TROWS, from + height)]);
    const biggest = rows.reduce((m, [a, b], l) => (b - a > rows[m][1] - rows[m][0] ? l : m), 0);
    // Where line l's colours begin: half way over what is blank before it, or just over its blocks if nothing is.
    const begin = (l) => {
      const [above, below] = [rows[l - 1][1] + roomOf(p, l - 1).down, rows[l][0] - roomOf(p, l).up];
      return below > above ? edge((above + below) / 2) : edge(rows[l][0]) - hang;
    };
    const areas = lines.map((line, l) => {
      const [a, b] = rows[l].map((i) => i / TROWS);
      const inner = t.gradient?.map((c, k) => ({ at: k / (t.gradient.length - 1), c })).filter(({ at }) => at > a && at < b) ?? [];
      const stops = line.gradient ? line.gradient.map((c, k) => ({ y: edge(rows[l][0] + ((rows[l][1] - rows[l][0]) * k) / (line.gradient.length - 1)), c }))
        : line.color !== null || !t.gradient ? [{ y: edge(rows[l][0]), c: line.color ?? t.color }]
        : [{ y: edge(rows[l][0]), c: colourAt(t.gradient, a) }, ...inner.map(({ at, c }) => ({ y: edge(at * TROWS), c })), { y: edge(rows[l][1]), c: colourAt(t.gradient, b) }];
      return { from: l ? begin(l) : edge(rows[0][0] - 0.5 - roomOf(p, 0).up), to: l < lines.length - 1 ? begin(l + 1) : edge(rows[l][1] + 0.5 + roomOf(p, l).down), stops };
    });
    const stops = areas.flatMap(({ from, to, stops: own }) => [{ y: from, c: own[0].c }, ...own, { y: to, c: own.at(-1).c }])
      .filter(({ c }, i, all) => c !== all[i - 1]?.c || c !== all[i + 1]?.c);
    const at = (i) => {
      const y = edge(i + 0.5), k = stops.findIndex((s) => s.y >= y);
      if (k <= 0) return stops.at(k).c;
      const [a, b] = [stops[k - 1], stops[k]];
      return b.y > a.y ? colourAt([a.c, b.c], (y - a.y) / (b.y - a.y)) : b.c;
    };
    const boxes = !masked ? [] : areas.flatMap(({ from, to }, l) => (owns(lines[l]) ? [{ line: l, y: from, height: to - from, fill: fillOf(areas[l].stops) }] : []));
    return masked ? { boxes } : { fill: fillOf(stops), loose: fillOf(areas[biggest].stops), at, line: (l) => fillOf(areas[l].stops) };
  });
  return { get defs() { return [...defs].map(([markup, id]) => `<linearGradient id="${id}" ${markup}`).join(""); }, gradients: defs.size > 0, of };
}
