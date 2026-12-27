// Letters with depth (tagline.depth). Their faces stay where any reveal puts
// them and any exit takes them from; what is added is what one sees of their
// sides and undersides, a layer under the faces. It grows out of the settled line,
// sways as if one walked past it, and folds up again before an exit; with no reveal
// it is there from the start. It is paint,
// like the field inside the letters: square dots, half a column wide, in a few
// tones dithered into one another.
import { bayerThresholds } from "./bayer.mjs";
import { ConfigError } from "./checks.mjs";
import { pathData, spans } from "./dots.mjs";
import { animate, keyframes } from "./reveals/common.mjs";
import { NO_REVEAL } from "./reveals/index.mjs";
import { SX, SY, inkOf } from "./shape.mjs";

const ACROSS = SX, DOWN = SY; // dots to a cell: one to a part, as wide as high at the default pitch
const SOLID = 0.4; // ink from which a part of a glyph is letter
const TONES = [0.14, 0.27, 0.41, 0.56]; // alphas, dark to bright
const FLANK = 0.95, UNDER = 0.42, FAR = 0.45; // light on a side and on an underside, and what the far edge has less
const BAYER = 4;
const HIGH = 0.6; // of the tallest line's rows, from which a line beside it has depth too
const GROW = 0.45, FOLD = 0.25; // s it takes to come out and to go in again
const POP = [0.3, 0.7, 1.15]; // of the depth on the way out, in equal steps
const FPS = 20; // at which the view is looked at; a frame is stored for every dot it moves by
const SWAYS = 24; // a line makes in one slot at most: every one of them is keyframes in the file
const MS = 1000;

/** What of tagline p is letter, line by line, in dots: { X, Y, lines: [{ on, from, to } | null] }, from…to = its rows, null for a line without depth. */
function silhouettes({ figs, lines, deep, isShadow }, p) {
  const X = figs[p][0].length * ACROSS, Y = figs[p].length * DOWN;
  return {
    X, Y, lines: lines[p].map(({ from }, l) => {
      if (!deep[p][l]) return null;
      const to = lines[p][l + 1]?.from ?? figs[p].length, rows = figs[p].slice(from, to);
      const on = new Uint8Array(X * Y);
      rows.forEach((row, r) => [...row].forEach((c, col) => {
        if (c === " " || isShadow(p, from + r, c)) return;
        const ink = inkOf(c);
        for (let q = 0; q < SX * SY; q++)
          if (!ink || ink[q] >= SOLID) on[((from + r) * DOWN + Math.floor(q / SX)) * X + col * ACROSS + (q % SX)] = 1;
      }));
      return { on, from: from * DOWN, to: to * DOWN };
    }),
  };
}

const NOTHING = []; // a row no side of the line gets to

/**
 * The tone of every dot of one line in one view: rows of a grid that starts
 * `margin` dots left of and above the tagline, -1 = nothing; empty from `margin` dots
 * off the line's own rows [from, to) on. `size` = the depth in
 * dots, `turn` and `tilt` = how much of it goes right and down, `perspective` = how
 * much of it goes to the middle of the tagline, where the far edges would meet.
 */
function shade({ on, from, to }, X, Y, margin, { size, turn, tilt, perspective }) {
  const B = bayerThresholds(BAYER), at = (x, y) => x >= 0 && x < X && y >= 0 && y < Y && on[y * X + x] === 1;
  const dy = size * tilt;
  return Array.from({ length: Y + 2 * margin }, (_, r) => {
    const y = r - margin;
    if (y < from - margin || y >= to + margin) return NOTHING;
    const row = Array.from({ length: X + 2 * margin }, (_, c) => {
      const x = c - margin;
      if (at(x, y)) return null; // the face
      const dx = size * (turn + perspective * (1 - (2 * x) / X));
      const steps = Math.max(1, Math.ceil(2 * Math.max(Math.abs(dx), Math.abs(dy))));
      // From this dot back along the depth to the letter it belongs to, and by which edge that is reached.
      for (let s = 1, px = x, py = y; s <= steps; s++) {
        const u = x - Math.round((dx * s) / steps), v = y - Math.round((dy * s) / steps);
        if (at(u, v)) {
          const flank = at(u, py) && u !== px, under = at(px, v) && v !== py;
          const light = ((flank === under ? Math.abs(dx) > Math.abs(dy) : flank) ? FLANK : UNDER) - (FAR * s) / steps;
          const tone = light * TONES.length - 0.5 + B[((y % BAYER) + BAYER) % BAYER][((x % BAYER) + BAYER) % BAYER] - 0.5;
          return Math.max(0, Math.min(TONES.length - 1, Math.round(tone)));
        }
        [px, py] = [u, v];
      }
      return -1;
    });
    // Under the edge of a face the tone beside it goes on, or a hairline of page would show between the two.
    return row.map((t, c) => (t === null ? [row[c - 1], row[c + 1]].find((n) => n !== null && n >= 0) ?? -1 : t));
  });
}

/**
 * The frames of a slot, [{ turn, share, windows }]: share = how much of the depth is
 * out, windows = [[from, to], …], s into the slot, when the frame shows. The depth
 * is there from `from` to `to`; it `grows` and `folds` where the line comes and goes.
 */
function views({ size, turn, sway, seconds }, from, to, { grows, folds }) {
  const frames = new Map(); // key → { turn, share, windows }
  const show = (t, share, a, b) => {
    const key = `${Math.round(t * size)} ${share}`;
    if (!frames.has(key)) frames.set(key, { turn: Math.round(t * size) / size, share, windows: [] });
    const { windows } = frames.get(key), last = windows.at(-1);
    if (last && Math.abs(last[1] - a) < 1 / MS) last[1] = b;
    else windows.push([a, b]);
  };
  const time = Math.max(0, to - from);
  const grow = grows ? Math.min(GROW, time / 4) : 0, fold = folds ? Math.min(FOLD, time / 4) : 0;
  const start = from + grow, end = to - fold, step = (k, n, a, b) => a + ((b - a) * k) / n;
  if (grow) POP.forEach((share, k) => show(turn, share, step(k, POP.length, from, start), step(k + 1, POP.length, from, start)));
  // Whole sways, so that the end of one slot is the start of the next; a line that stands on and on comes to rest.
  const rounds = sway ? Math.max(1, Math.round((end - start) / seconds)) : 0, calm = rounds > SWAYS ? start + SWAYS * seconds : end;
  const swings = Math.min(rounds, SWAYS), ticks = sway ? Math.max(1, Math.round((calm - start) * FPS)) : 1;
  for (let k = 0; k < ticks; k++)
    show(turn + sway * Math.sin((2 * Math.PI * swings * k) / ticks), 1, step(k, ticks, start, calm), step(k + 1, ticks, start, calm));
  if (calm < end) show(turn, 1, calm, end);
  if (fold) [0.7, 0.3].forEach((share, k) => show(turn, share, step(k, 2, end, to), step(k + 1, 2, end, to)));
  return [...frames.values()];
}

/** The dots the depth reaches out of the letters at most, across and down. */
const reach = ({ size, turn, tilt, perspective, sway }) =>
  Math.ceil(size * Math.max(...POP) * Math.max(Math.abs(turn) + sway + perspective, Math.abs(tilt))) + 1;
/**
 * How deep each line of each tagline is, in columns: taglines[p] = its lines, set
 * (layTaglines()). A line of thin strokes is flat, and so is one much lower than the
 * tallest beside it unless it says otherwise: sides fill up letters that small.
 */
export function depthsOf(taglines, size) {
  const tall = new Map(); // look → the rows of its tallest line
  for (const { look, rows } of taglines.flat()) tall.set(look, Math.max(tall.get(look) ?? 0, rows.length));
  const depths = taglines.map((lines) => {
    const most = Math.max(...lines.map((l) => tall.get(l.look)));
    return lines.map((l) => {
      return l.solid ? l.depth ?? (tall.get(l.look) >= HIGH * most ? size : 0) : 0;
    });
  });
  if ((size > 0 || taglines.flat().some((l) => l.depth)) && taglines.length && !taglines.flat().some((l) => l.solid))
    throw new ConfigError("tagline.depth.size: letters with depth need a font drawn in blocks, and no line is in one; pick another tagline.font or delete it");
  return depths;
}

/**
 * The room the depth of lines takes around their letters: `depths` = depthsOf().
 * between(p, l) = rows between line l of tagline p and the next one; of(p, l) = what
 * that line alone takes, { beside } in columns, on either side at most, and { up, down } in rows;
 * `around` = { left, right } in columns and { up, down } in rows, the most any tagline needs.
 */
export function depthRoom({ turn, tilt, perspective, sway }, depths) {
  const most = Math.max(0, ...depths.flat()), pop = Math.max(...POP);
  // At either end of a line the perspective pulls the depth back in.
  const out = (to) => most * Math.max(0, pop * (to - perspective), to + sway - perspective);
  const rows = (deep = 0) => (deep * ACROSS * Math.abs(tilt)) / DOWN;
  const edge = (l) => Math.max(0, ...depths.map((lines) => rows(lines.at(l))));
  return {
    between: (p, l) => Math.round(rows(depths[p][tilt > 0 ? l : l + 1])),
    of: (p, l) => ({ beside: depths[p][l] * pop * (Math.abs(turn) + sway), up: tilt < 0 ? rows(depths[p][l]) : 0, down: tilt > 0 ? rows(depths[p][l]) : 0 }),
    around: { left: out(-turn), right: out(turn), up: tilt < 0 ? edge(0) : 0, down: tilt > 0 ? edge(-1) : 0 },
  };
}

/** `hole` with every dot of it grown by rx and ry dots to the sides. */
function grown(hole, rx, ry) {
  const wide = hole.map((row) => row.map((_, c) => +row.subarray(Math.max(0, c - rx), c + rx + 1).includes(1)));
  return wide.map((row, r) => row.map((_, c) => +wide.slice(Math.max(0, r - ry), r + ry + 1).some((other) => other[c])));
}

/**
 * → { defs, css, overlay, knockout, stop, settle }: a part of what a reveal returns,
 * to go before the reveal's own; null without depth. ctx.deep = depthsOf(); `leaves` = s into its slot at
 * which an exit takes the line, or null.
 */
export function renderDepth(ctx, leaves) {
  const { cfg, layout: { TPX, TPY, SLOT_T, TDUR, rowY }, figs, deep, CUT, num2, pct, wrap, delays, sideFill } = ctx;
  const { size: _, ...view } = cfg.tagline.depth, size = Math.max(0, ...deep.flat()) * ACROSS; // of the deepest line
  if (!size) return null;
  const still = cfg.reveal.preset === NO_REVEAL;
  const alone = still && figs.length === 1 && leaves === null; // on show all the time: it neither comes nor goes
  const frames = views({ ...view, size }, still ? 0 : cfg.reveal.seconds, leaves ?? SLOT_T, { grows: !still, folds: leaves !== null });
  const moves = !alone || frames.length > 1;
  const settled = frames.filter((f) => f.share === 1);
  const rest = settled.reduce((best, f) => (Math.abs(f.turn - view.turn) < Math.abs(best.turn - view.turn) ? f : best), settled[0]);

  const margin = reach({ ...view, size }), PX = TPX / ACROSS, PY = TPY / DOWN;
  const x0 = -margin * PX, y0 = rowY(0) - TPY / 2 - margin * PY + PY / 2;
  const place = `transform="translate(${num2(x0)} ${num2(y0)}) scale(${+PX.toFixed(4)} ${+PY.toFixed(4)})"`;
  // A gradient is in px of the banner, and the dots are not: it is told where they are.
  const gradients = new Map(); // id of a gradient → of its copy
  const local = (fill) => fill.replace(/url\(#(\w+)\)/, (_, id) => {
    if (!gradients.has(id)) gradients.set(id, `z${id}`);
    return `url(#${gradients.get(id)})`;
  });
  const classes = (own, p) => (moves ? ` class="${own} zd${p}"` : "");
  const cuts = [], overlay = [];
  figs.forEach((_, p) => {
    const { X, Y, lines } = silhouettes(ctx, p);
    const hole = Array.from({ length: Y + 2 * margin }, () => new Uint8Array(X + 2 * margin));
    const drawn = frames.map((f, k) => {
      const body = lines.map((line, l) => {
        if (!line) return "";
        const rows = shade(line, X, Y, margin, { ...view, size: deep[p][l] * ACROSS * f.share, turn: f.turn });
        rows.forEach((row, r) => row.forEach((t, c) => { if (t >= 0) hole[r][c] = 1; }));
        const paths = TONES.map((_, t) => {
          const d = pathData(rows.map((row) => spans(row.length, (c) => row[c] === t)));
          return d ? `<path class="zt${t}" d="${d}"/>` : "";
        }).join("");
        const own = sideFill.line(p, l);
        return own && paths ? `<g stroke="${local(own)}">${paths}</g>` : paths;
      }).join("");
      return body && `<g${classes(`z z${k}${f === rest ? " zr" : ""}`, p)}>${body}</g>`;
    }).filter(Boolean).join("\n");
    if (!drawn) return;
    overlay.push(wrap(p, `<g class="zg" ${place}>\n${drawn}\n</g>`));
    const cut = grown(hole, Math.round(CUT / 2 / PX), Math.round(CUT / 2 / PY));
    if (CUT > 0) cuts.push(wrap(p, `<g ${place}><path${classes("zc", p)} d="${pathData(cut.map((row) => spans(row.length, (c) => row[c])))}"/></g>`));
  });
  if (!overlay.length) return null;

  const shown = (name, windows) => animate(name, TDUR) + keyframes(name, [
    ...(windows[0][0] ? [["0", "visibility:hidden"]] : []),
    ...windows.flatMap(([a, b], i) => [[pct(a), "visibility:visible"], ...(windows[i + 1]?.[0] === b ? [] : [[pct(b), "visibility:hidden"]])]),
    ["100", "visibility:hidden"],
  ]);
  const css = `\n.zg{fill:none}${TONES.map((a, t) => `.zt${t}{${local(sideFill.tone(a)).replace(/^fill|;fill/g, (m) => m.replace("fill", "stroke"))}}`).join("")}` +
    `.zc,#cut .zc{fill:none;stroke:#000}` + (moves ? `.z,.zc{visibility:hidden}${frames.map((f, k) => shown(`z${k}`, f.windows)).join("")}` +
    `${shown("zc", [[frames[0].windows[0][0], leaves ?? SLOT_T]])}\n${delays("zd")}` : "");
  return {
    defs: [...gradients].map(([id, own]) => `<linearGradient id="${own}" href="#${id}" gradientTransform="scale(${+(1 / PX).toFixed(5)} ${+(1 / PY).toFixed(5)}) translate(${num2(-x0)} ${num2(-y0)})"/>`).join(""),
    css, overlay: overlay.join("\n"), knockout: cuts.join(""),
    stop: moves ? [".z", ".zc"] : [], settle: moves ? ".zr.zd0,.zc.zd0{visibility:visible}" : "",
  };
}
