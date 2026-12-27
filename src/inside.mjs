// The field inside the letters (tagline.field): a second flipbook of any field
// preset, as large as the taglines, that shows only through them. The letters,
// as whatever reveal and exit are drawing them at the moment, are the mask, so
// neither has to know of it. It is paint, not glyphs: square dots a fraction of
// a letter cell in size, one path per colour and frame, which costs a third of
// the same dots as text.
import { bayerThresholds } from "./bayer.mjs";
import { fieldSampler } from "./field.mjs";
import { animate, keyframes } from "./reveals/common.mjs";
import { num2 } from "./svg.mjs";

// Without colours of its own the field is the letters' colour at these alphas,
// dark to bright; the lowest one is what keeps a letter readable where the field is dark.
const ALPHAS = [0.35, 0.5, 0.66, 0.83, 1];

/**
 * The runs of dots a path has to cover: [from, to) spans of a row where `lit`,
 * stretched over dots no letter shows (`seen` false) if that joins two of them.
 */
function spans(cols, lit, seen) {
  const out = [];
  let from = -1, to = -1;
  for (let c = 0; c < cols; c++) {
    if (!seen(c)) continue;
    if (!lit(c)) {
      if (from >= 0) out.push([from, to]);
      from = -1;
    } else {
      if (from < 0) from = c;
      to = c + 1;
    }
  }
  if (from >= 0) out.push([from, to]);
  return out;
}

/** Spans per row as path data: a horizontal stroke each, its row's middle at y + 0.5 (the group is moved by it). */
function pathData(rows) {
  let d = "";
  rows.forEach((list, y) => {
    let at = 0;
    list.forEach(([a, b], i) => {
      d += i ? `m${a - at} 0h${b - a}` : `M${a} ${y}h${b - a}`;
      at = b;
    });
  });
  return d;
}

/**
 * → { markup, css, stop, settle }: the paint over the whole `canvas`, to be
 * drawn under the letters' mask, and its part of the reduced-motion rules.
 * Lines with colours of their own, `paint` = linePaint()'s, take those instead.
 */
export function renderInside(cfg, layout, figs, lines, canvas, paint) {
  const { preset, options, colors, fps, loopSeconds, gamma, dot, dither: D } = cfg.tagline.field;
  const { TFONT, TPX, TPY, rowY } = layout;
  const boxes = figs.map((_, p) => paint?.of[p].boxes ?? []);
  const flat = figs.map((rows, p) => rows.map((_, i) => boxes[p].some((b) => rowY(i) > b.y && rowY(i) < b.y + b.height)));
  // The field is as large as the lines that show it, from row `first` on.
  const shown = flat.flatMap((rows) => rows.flatMap((f, i) => (f ? [] : [i])));
  const first = shown.length ? Math.min(...shown) : 0, TROWS = shown.length ? Math.max(...shown) + 1 - first : layout.TROWS;
  const lefts = figs.map((rows) => +layout.left(rows[0].length));
  const x0 = Math.min(...lefts), x1 = Math.max(...figs.map((rows, p) => lefts[p] + rows[0].length * TPX));
  const hang = Math.max(0, cfg.font.blockHeight * TFONT - TPY) / 2; // of a block over its row, above and below
  const y0 = rowY(first) - TPY / 2 - hang;
  const nx = Math.max(1, Math.round(TPX / dot)), ny = Math.max(1, Math.round(TPY / dot));
  const PX = TPX / nx, PY = TPY / ny + (2 * hang) / (TROWS * ny);
  const COLS = Math.ceil((x1 - x0) / PX - 1e-6), ROWS = TROWS * ny;
  const NF = fps ? Math.round(fps * loopSeconds) : 1;
  const g = { PX, PY, COLS, ROWS, NF, STILL: 0, y0: 0, W: COLS * PX, H: ROWS * PY };
  const at = fieldSampler({
    ...cfg, taglines: [], // nothing for a scene to make room for
    field: { ...cfg.field, preset, options, gamma, fps, loopSeconds, stillAt: loopSeconds / 2, sample: null, flip: false },
    scene: { stage: { w: g.W, h: g.H }, text: null },
  }, g);

  // Dots under a letter of any tagline.
  const seen = new Uint8Array(COLS * ROWS);
  figs.forEach((rows, p) => {
    const off = lefts[p] - x0;
    rows.slice(first, first + TROWS).forEach((row, i) => [...row].forEach((c, col) => {
      if (c === " " || flat[p][first + i]) return;
      const a = Math.floor((off + col * TPX) / PX + 1e-6), b = Math.ceil((off + (col + 1) * TPX) / PX - 1e-6);
      for (let r = i * ny; r < (i + 1) * ny; r++) for (let k = a; k < Math.min(COLS, b); k++) seen[r * COLS + k] = 1;
    }));
  });

  const n = colors ? colors.length : ALPHAS.length;
  // What an exit takes off the letters (flames, dust, sand) has no field under
  // it: one colour out of the middle, wherever no letter stands.
  const OUT = Math.floor(n / 2);
  const reach = (2 * hang + 1) / PY; // of a letter's blocks into the rows above and below its own, in dots
  const letter = (i, c) => i >= 0 && i < TROWS && c >= 0 && c < COLS && seen[i * ny * COLS + c] === 1;
  const wide = { from: -Math.ceil(x0 / PX) - 1, to: Math.ceil((canvas.width - x0) / PX) + 1 }; // the canvas in dots, and a little more
  const box = (a, b, top, bottom) => bottom <= top ? "" : `M${a} ${num2(top - 0.5)}h${b - a}V${num2(bottom - 0.5)}H${a}z`; // rows have their middle at y + 0.5
  let out = box(wide.from, wide.to, -Math.ceil(y0 / PY) - 1, -ny) + box(wide.from, wide.to, ROWS + ny, Math.ceil((canvas.height - y0) / PY) + 1);
  for (let i = -1; i <= TROWS; i++) {
    const sides = (c) => (letter(i, c) ? null : `${+letter(i - 1, c)}${+letter(i + 1, c)}`);
    for (let c = wide.from, to; c < wide.to; c = to) {
      const at = sides(c);
      for (to = c + 1; to < wide.to && sides(to) === at; to++);
      if (at) out += box(c, to, i * ny + reach * at[0], (i + 1) * ny - reach * at[1]);
    }
  }
  const BAYER = D ? bayerThresholds(D) : null;
  const STILL = Math.floor(NF / 2);
  const frames = Array.from({ length: NF }, (_, f) => {
    const v = new Float32Array(COLS * ROWS);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++)
      if (seen[r * COLS + c]) v[r * COLS + c] = at(c, r, f) * n + (BAYER ? BAYER[r % D][c % D] + 0.5 / (D * D) - 0.5 : 0);
    let body = "";
    for (let b = 1; b < n; b++) {
      const rows = Array.from({ length: ROWS }, (_, r) => spans(COLS, (c) => v[r * COLS + c] >= b, (c) => seen[r * COLS + c]));
      const d = pathData(rows);
      if (d) body += `<path class="lf${b}" d="${d}"/>`;
    }
    return fps ? `<g class="lf${f === STILL ? " lfs" : ""}" style="animation-delay:${+(f / fps).toFixed(3)}s">${body}</g>` : body;
  });

  // Colours paint over one another, darkest first. Alphas of one colour add up
  // that way, so each layer gets what is missing to its own.
  const tone = (prop, b, under = b - 1) => colors ? `${prop}:${colors[b]}`
    : `${prop}:${cfg.tagline.color};${prop}-opacity:${(1 - (1 - ALPHAS[b]) / (1 - (ALPHAS[under] ?? 0))).toFixed(2)}`;
  const css = `\n.lf0{${tone("fill", 0)}}.lfg{fill:none}.lfo{${tone("fill", OUT, 0)}}` +
    Array.from({ length: n - 1 }, (_, i) => `.lf${i + 1}{${tone("stroke", i + 1)}}`).join("") +
    (fps ? `.lf{visibility:hidden;animation:lfk ${loopSeconds}s step-end infinite}` +
      `@keyframes lfk{0%{visibility:visible}${(100 / NF).toFixed(3)}%{visibility:hidden}100%{visibility:hidden}}` : "");
  // The boxes of a tagline show in its slot; they cover the field, so they come last.
  const { TDUR, SLOT_T } = layout, timed = figs.length > 1 && boxes.some((b) => b.length);
  const own = boxes.map((list, p) => (list.length ? `<g${timed ? ` class="lb lbd${p}"` : ""}>${list.map(({ line, y, height, fill }) =>
    `<rect x="${num2(lefts[p] + lines[p][line].spans[0][0] * TPX - TPX)}" y="${num2(y)}" width="${num2((lines[p][line].spans.at(-1)[1] - lines[p][line].spans[0][0] + 2) * TPX)}" height="${num2(height)}" fill="${fill}"/>`).join("")}</g>` : "")).join("");
  const slots = timed ? `.lb{visibility:hidden}${animate("lb", TDUR)}` +
    keyframes("lb", [["0", "visibility:visible"], [((SLOT_T / TDUR) * 100).toFixed(3), "visibility:hidden"], ["100", "visibility:hidden"]]) +
    figs.slice(1).map((_, i) => `.lbd${i + 1}{animation-delay:${num2((i + 1) * SLOT_T)}s}`).join("") : "";
  return {
    markup: `<rect class="lf0" width="${canvas.width}" height="${canvas.height}"/>` +
      `<g class="lfg" transform="translate(${num2(x0)} ${num2(y0 + PY / 2)}) scale(${+PX.toFixed(4)} ${+PY.toFixed(4)})">\n<path class="lfo" d="${out}"/>\n${frames.join("\n")}\n</g>${own}`,
    css: css + slots,
    stop: [...(fps ? [".lf"] : []), ...(timed ? [".lb"] : [])],
    settle: `${fps ? ".lfs{visibility:visible}" : ""}${timed ? ".lbd0{visibility:visible}" : ""}`,
  };
}
