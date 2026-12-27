// What the exits share whose letters stay on their cells: writing those cells
// down frame by frame, and letting the field back in behind them.
import { flipCss, flipbook } from "../matter.mjs";
import { keyframes } from "../reveals/common.mjs";
import { esc } from "../rows.mjs";
import { KNOCKED } from "../svg.mjs";

/** Every inked cell of tagline p: { i, c, glyph }, row by row. */
export const inked = ({ figs }, p) => figs[p].flatMap((row, i) =>
  [...row].flatMap((glyph, c) => (glyph === " " ? [] : [{ i, c, glyph }])));

const SETTLED = "tx"; // svg.mjs's class of the letters

/**
 * Frames made of pieces { i, c, glyph, from, to, look }: the cell at row i,
 * column c shows `glyph` for the ticks [from, to), in the class `look`, or
 * without one as the settled line does. pieces[p] = those of tagline p;
 * returns { frames(p), css } of an exit. Pieces that come and go together share
 * one layer, so a letter is stored once however long it stays: repeated in
 * every frame, the letters still there would be most of the exit's weight.
 */
export function cellFrames(ctx, pieces, cls) {
  const { figs, layout: { TPX, rowY }, exitTicks: N, exitSeconds, leaves, num, num2, runs } = ctx;
  const tick = exitSeconds / N;
  const shortest = (options) => options.reduce((a, b) => (b.length < a.length ? b : a));
  const row = (p, i, cells, settled) => {
    cells.sort((a, b) => a.c - b.c);
    const first = cells[0].c, x = (c) => num2(c * TPX), y = ` y="${num(rowY(i))}"`;
    const chars = new Array(cells.at(-1).c + 1).fill(" ");
    for (const { c, glyph } of cells) chars[c] = glyph;
    const text = (from) => { const s = chars.slice(from).join(""); return settled ? runs(s, p, i) : esc(s); };
    const whole = `<text${y}>${text(0)}</text>`;
    // Chromium snaps glyphs to fractions of a px: letters stay on theirs only if
    // their text starts where the settled one does. A two-tone row is off by its
    // runs' rounding anyway, less so when placed.
    if (settled && !runs(figs[p][i] ?? "", p, i).includes("<")) return whole; // a cursor may reach under the last row
    return shortest([
      whole,
      `<text x="${x(first)}"${y}>${text(first)}</text>`,
      // Few cells far apart: a place for each costs less than the blanks between them.
      ...(settled ? [] : [`<text x="${cells.map((s) => x(s.c)).join(" ")}"${y}>${esc(cells.map((s) => s.glyph).join(""))}</text>`]),
    ]);
  };
  const lasts = new Set();
  const bodies = pieces.map((list, p) => {
    const layers = new Map(); // look and ticks → row → cells
    for (const piece of list) {
      const { i, from, to, look = SETTLED } = piece;
      const key = `${look} ${from} ${to}`;
      if (!layers.has(key)) layers.set(key, { look, from, to, rows: new Map() });
      const { rows } = layers.get(key);
      if (!rows.has(i)) rows.set(i, []);
      rows.get(i).push(piece);
    }
    return [...layers.values()].map(({ look, from, to, rows }) => {
      lasts.add(to - from);
      const body = [...rows].map(([i, cells]) => row(p, i, cells, look === SETTLED)).join("");
      return flipbook(ctx, [body], p, leaves + from * tick, tick, `${cls}${to - from} ${look}`);
    }).join("");
  });
  return {
    frames: (p) => bodies[p],
    css: [...lasts].sort((a, b) => a - b).map((n) => flipCss(ctx, n * tick, `${cls}${n}`)).join(""),
  };
}

/**
 * Closes the hole the letters leave in the field along with them, where
 * `knockOut` could only drop it whole: at(p, k) = tagline p's knockout at tick
 * k, { alpha } of all of it or { open: [[x0, y0, x1, y1], ...] }, the px of the
 * tagline's own space it is still open in, null = everywhere. Returns { defs(p),
 * css, stop }: markup that goes with the frames, css and selectors as an exit's.
 * It is one more animation on the group that withExit() in svg.mjs wraps the
 * settled line and its knockout in, hence the class names of that.
 */
export function closeHole(ctx, cls, at) {
  const { CUT, figs, pct, num2, leaves, exitSeconds, exitTicks: N } = ctx;
  if (!(CUT > 0)) return { defs: () => "", css: "", stop: [] };
  const rect = ([x0, y0, x1, y1]) => `<rect x="${num2(x0)}" y="${num2(y0)}" width="${num2(Math.max(0, x1 - x0))}" height="${num2(y1 - y0)}"/>`;
  const films = figs.map((_, p) => {
    const name = `${cls}${p}`;
    const stops = [];
    let defs = "", was = null;
    for (let k = 0; k < N; k++) {
      const { alpha, open } = at(p, k);
      const state = open ? open.map(rect).join("") : open === null ? "clip-path:none" : `opacity:${num2(alpha)}`;
      if (state === was) continue;
      was = state;
      if (open) defs += `<clipPath id="${name}_${k}">${state}</clipPath>`;
      stops.push([k ? pct(leaves + (k * exitSeconds) / N) : "0", open ? `clip-path:url(#${name}_${k})` : state]);
    }
    const on = `${KNOCKED}.xd${p}`;
    return { defs, on, css: `${on}{animation-name:xk,${name}}${keyframes(name, stops)}` };
  });
  return { defs: (p) => films[p].defs, css: films.map((f) => f.css).join(""), stop: films.map((f) => f.on) };
}
