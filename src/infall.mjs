// Letters as matter in orbit around the field's focus (the hole of
// "blackhole"): the flipbook behind reveal "infall", which plays it out of the
// disc, and exit "infall", which plays it into the hole. Baked on the tagline's
// own grid in shape glyphs, like field.cells "shape"; the letters that have not
// come loose are plain text.
import { GLYPH_SETS, SHAPE_SET } from "./glyphsets.mjs";
import { bandedRow } from "./rows.mjs";
import { animate, keyframes } from "./reveals/common.mjs";
import { SX, SY, despeckle, shapeCells } from "./shape.mjs";

const TAU = Math.PI * 2;
const GLYPHS = [...GLYPH_SETS[SHAPE_SET].replaceAll(" ", "")];
// Alphas of the matter's bands, faint to full, as shares of the letters' own.
const ALPHAS = [0.4, 0.7, 1];

// Without a focus in the field the letters fall towards this point (fractions
// of the header; mirrored for text at the right), into a disc that lies like
// blackhole's defaults.
const FALLBACK = { x: 0.78, y: 0.5, radius: 0.25, squash: 0.12 };

const STEPS = 64; // points an orbit is worked out at
const CLOSE = 1.05; // shadow radii from the centre at which matter is gone
const JITTER = 0.1; // share of the transition a grain's start is off its place in the order
const SPREAD = 5; // px grains stray from their cell's orbit half way along it
const FLATTEN = 0.65; // share of the way after which an orbit lies in the disc
const BLUR = 6; // points a grain's streak is drawn from
const SHADOW_GRAINS = 0.4; // light of a shadow stroke's grains against a block's
// Over the first THAW of its way a grain dims to its lane's light. A lane is
// one row of grains, so it stays together along the orbit and draws out into a
// filament: a few bright ones between dust. Light of the dimmest and the
// brightest, the power that makes bright ones rare, and how much of a grain's
// light is its own.
const THAW = 0.02;
const DUST = 0.03, FILAMENT = 0.5, RARITY = 2.5, OWN = 0.5;

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const mix = (a, b, t) => a + (b - a) * t;

/**
 * Orbit from (x, y) into the hole, as STEPS + 1 points { x, y, front }: the
 * radius shrinks evenly while the angle turns by `turns` in all, faster the
 * closer in, and the plane tips from the screen's into the disc's. `dir` is
 * the sense of the turn on screen; front = nearer the eye than the hole.
 */
function orbit(x, y, focus, turns, dir) {
  const { cos, sin, squash } = focus;
  const dx = x - focus.x, dy = y - focus.y;
  const X = dx * cos - dy * sin, Y = dx * sin + dy * cos; // along the disc, across it
  const r0 = Math.hypot(X, Y), r1 = focus.radius * CLOSE;
  const radius = (s) => mix(r0, r1, s);
  const rate = (s) => Math.pow(radius(s), -1.5);
  let total = 0;
  for (let k = 0; k < STEPS; k++) total += rate((k + 0.5) / STEPS);
  let angle = Math.atan2(Y, X);
  return Array.from({ length: STEPS + 1 }, (_, k) => {
    const s = k / STEPS;
    if (k) angle += (dir * turns * TAU * rate((k - 0.5) / STEPS)) / total;
    const a = radius(s) * Math.cos(angle), depth = radius(s) * Math.sin(angle);
    const b = depth * mix(1, squash, smooth(s / FLATTEN));
    return { x: focus.x + a * cos + b * sin, y: focus.y - a * sin + b * cos, front: depth > 0 };
  });
}

/** The options of both presets, and their checks. */
export const ORBIT_OPTIONS = {
  turns: 0.9, // orbits a letter makes on its way
  stagger: 0.5, // share of the time between the first letter's start and the last one's
  pull: 2.4, // how slowly a letter gets going and how fast it ends: 1 = steady
};
export function validateOrbit(o, v) {
  v.positive("turns");
  v.unit("stagger");
  v.check(o.stagger < 1, "stagger", `must be within [0, 1), got ${o.stagger}`);
  v.check(o.pull >= 1, "pull", `must be >= 1, got ${o.pull}`);
}

/** The glyphs matter is drawn with; the build checks them against the font. */
export const MATTER_GLYPHS = GLYPHS.join("");

/** Fills of the matter's bands, classes `${cls}0`, `${cls}1`, ... */
export const matterCss = (fill, cls) => ALPHAS.map((a, b) => `.${cls}${b}{${fill(a)}}`).join("");

/**
 * The frames of tagline p as SVG rows, in the tagline's own space (ctx.wrap):
 * `times` = [u, was] per frame, the share of the way in it shows (0 = settled,
 * 1 = gone) and the one its streaks trail back to; `sense` = 1 to orbit with
 * the disc on the way in, -1 for a film played backwards; `cls` = matterCss's.
 */
export function matterFrames(ctx, o, p, times, sense, cls) {
  const { cfg, layout, figs, W, H, num, num2, jitter, runs, left } = ctx;
  const { TPX, TPY, TROWS, rowY } = layout;
  const F = FALLBACK, mirrored = cfg.tagline.x > 0.5;
  const focus = ctx.focus ?? {
    x: (mirrored ? 1 - F.x : F.x) * W, y: F.y * H, radius: F.radius * H,
    squash: F.squash, cos: 1, sin: 0, spin: mirrored ? -1 : 1,
  };
  const { bandOf, glyph } = shapeCells(GLYPHS, ALPHAS.length);
  const shadow = new Set(cfg.tagline.shadowGlyphs);

  const lane = (n) => jitter(p * 1009 + n * 37 + 11);

  // The tagline's grid, extended over the canvas, cards included, since that
  // is where the focus is: rows top..bottom, row 0 = the tagline's first. It
  // holds the whole tagline even where that is larger than its block.
  const { width: CW, height: CH } = ctx.canvas;
  const top = -Math.max(0, Math.floor((rowY(0) - TPY / 2) / TPY));
  const bottom = TROWS + Math.max(0, Math.floor((CH - rowY(TROWS - 1) - TPY / 2) / TPY));
  const ROWS = bottom - top;

  const x0 = +left(p);
  const first = -Math.max(0, Math.floor(x0 / TPX));
  const COLS = Math.max(figs[p][0].length, Math.floor((CW - x0) / TPX)) - first;
  const cells = [];
  figs[p].forEach((row, i) => [...row].forEach((c, col) => {
    if (c === " ") return;
    const x = x0 + (col + 0.5) * TPX, y = rowY(i);
    cells.push({ i, col, c, far: Math.hypot(x - focus.x, y - focus.y), x, y });
  }));
  const fars = cells.map((c) => c.far);
  const near = Math.min(...fars), range = Math.max(...fars) - near || 1;
  // Grains: a cell comes apart into its SX × SY parts, each on the cell's
  // orbit but a little off it and off its time.
  const grains = [];
  cells.forEach((cell, k) => {
    // Backwards the orbits turn the other way, so matter circles with the disc
    // both ways. On screen, y down, that is against the clock for spin 1.
    cell.path = orbit(cell.x, cell.y, focus, o.turns, -focus.spin * sense);
    const light = shadow.has(cell.c) ? SHADOW_GRAINS : 1;
    cell.start = Infinity;
    for (let q = 0; q < SX * SY; q++) {
      const r = (slot) => jitter(p * 7919 + (k * SX * SY + q) * 6 + slot);
      const start = (1 - JITTER) * o.stagger * ((cell.far - near) / range) + JITTER * o.stagger * r(1);
      cell.start = Math.min(cell.start, start);
      grains.push({
        cell, light, start,
        ox: (((q % SX) + 0.5) / SX - 0.5) * TPX, oy: ((Math.floor(q / SX) + 0.5) / SY - 0.5) * TPY,
        glow: mix(DUST, FILAMENT, lane(cell.i * SY + Math.floor(q / SX)) ** RARITY) * mix(1, 2 * r(4), OWN),
        sx: SPREAD * (2 * r(2) - 1), sy: SPREAD * focus.squash * 3 * (2 * r(3) - 1),
      });
    }
  });

  const buffer = new Float64Array(ROWS * SY * COLS * SX);
  return times.map(([u, was]) => {
    buffer.fill(0);
    const span = 1 - o.stagger;
    const way = (g, t) => Math.pow(Math.min(1, Math.max(0, (t - g.start) / span)), o.pull);
    for (const g of grains) {
      if (u <= g.cell.start) continue; // the cell still shows its own glyph
      const to = way(g, u), from = way(g, was);
      const { path } = g.cell;
      for (let b = 0; b < BLUR; b++) {
        const s = mix(from, to, (b + 1) / BLUR);
        if (s >= 1) continue; // gone
        const k = Math.floor(s * STEPS), t = s * STEPS - k, P = path[k], Q = path[k + 1];
        const stray = 4 * s * (1 - s), rest = 1 - s;
        const x = mix(P.x, Q.x, t) + g.ox * rest + g.sx * stray, y = mix(P.y, Q.y, t) + g.oy * rest + g.sy * stray;
        if (!P.front && Math.hypot(x - focus.x, y - focus.y) < focus.radius) continue; // behind the hole
        const sc = Math.floor(((x - x0) / TPX - first) * SX), sr = Math.floor(((y - rowY(0)) / TPY + 0.5 - top) * SY);
        if (sc < 0 || sc >= COLS * SX || sr < 0 || sr >= ROWS * SY) continue;
        const at = sr * COLS * SX + sc;
        // a grain at rest fills its part; on the move it is as bright as it is and leaves a streak
        buffer[at] = Math.min(1, buffer[at] + g.light * (to === from ? 1 : mix(1, g.glow, smooth(s / THAW))));
        if (to === from) break;
      }
    }
    let body = "";
    const samples = new Float64Array(SX * SY);
    for (let row = 0; row < ROWS; row++) {
      const i = row + top;
      const y = num(rowY(0) + i * TPY);
      const still = new Array(COLS).fill(" ");
      for (const c of cells) if (c.i === i && u <= c.start) still[c.col - first] = c.c;
      const settled = still.slice(-first).join("").trimEnd();
      if (settled) body += `<text class="tx" y="${y}">${runs(settled)}</text>`;
      const lit = [];
      for (let col = 0; col < COLS; col++) {
        for (let q = 0; q < samples.length; q++) samples[q] = buffer[(row * SY + Math.floor(q / SX)) * COLS * SX + col * SX + (q % SX)];
        lit.push(still[col] === " " ? { band: bandOf(samples), samples: samples.slice() } : { band: -1 });
      }
      const bands = despeckle(lit.map((c) => c.band));
      const chars = lit.map(({ samples: s }, col) => (bands[col] < 0 ? " " : glyph(s, bands[col], row * COLS + col)));
      const drawn = chars.map((c, col) => (c === " " ? -1 : bands[col]));
      const from = drawn.findIndex((b) => b >= 0), to = drawn.findLastIndex((b) => b >= 0) + 1;
      if (from < 0) continue;
      body += bandedRow(` x="${num2((first + from) * TPX)}" y="${y}"`, chars.slice(from, to), drawn.slice(from, to), cls, ctx.run);
    }
    return body;
  });
}

/**
 * Those frames as a flipbook that starts `start` s into the tagline's slot and
 * shows each for `tick` s: `cls` frames, whose flipCss is theirs to add.
 */
export const flipbook = (ctx, frames, p, start, tick, cls) => frames.map((body, k) =>
  // Whole ms: rounded any coarser, a frame can end before the next one shows.
  (body ? `<g class="${cls}" style="animation-delay:${+(p * ctx.layout.SLOT_T + start + k * tick).toFixed(3)}s">${body}</g>` : "")).join("");
export const flipCss = ({ layout: { TDUR, TFONT }, pct }, tick, cls) =>
  `.${cls}{visibility:hidden;font-size:${TFONT}px}${animate(cls, TDUR)}` +
  keyframes(cls, [["0", "visibility:visible"], [pct(tick), "visibility:hidden"], ["100", "visibility:hidden"]]);
