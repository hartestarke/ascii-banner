// Infall: letters are matter in orbit around the field's focus (the hole of
// "blackhole"). A line streams out of the disc and settles left to right; at
// the end of its hold the side nearest the hole goes first and the line is
// drawn back in. Both are a baked flipbook on the tagline's own grid, drawn in
// shape glyphs like field.cells "shape"; settled letters are plain text.
import { GLYPH_SETS, SHAPE_SET } from "../glyphsets.mjs";
import { bandedRow } from "../rows.mjs";
import { SX, SY, despeckle, shapeCells } from "../shape.mjs";
import { EMPTY, animate, keyframes, offCanvas } from "./common.mjs";

const TAU = Math.PI * 2;
const GLYPHS = [...GLYPH_SETS[SHAPE_SET].replaceAll(" ", "")];
// Alphas of the matter's bands, faint to full, as shares of the letters' own.
const ALPHAS = [0.4, 0.7, 1];

// Without a focus in the field the letters fall towards this point (fractions
// of the header), into a disc that lies like blackhole's defaults.
const FALLBACK = { x: 0.78, y: 0.5, radius: 0.25, squash: 0.12, cos: 1, sin: 0, spin: 1 };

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

export default {
  defaults: {
    out: 1.8, // seconds a line takes to fall in, taken from the end of its hold; 0 = it stays and cuts
    turns: 0.9, // orbits a letter makes on its way
    stagger: 0.5, // share of the time between the first letter's start and the last one's
    pull: 2.4, // how slowly a letter gets going and how fast it ends: 1 = steady
  },

  validate(o, v) {
    v.nonNeg("out");
    v.positive("turns");
    v.unit("stagger");
    v.check(o.stagger < 1, "stagger", `must be within [0, 1), got ${o.stagger}`);
    v.check(o.pull >= 1, "pull", `must be >= 1, got ${o.pull}`);
  },

  render(ctx) {
    const { o, cfg, layout, figs, W, H, CUT, num, num2, rgb, pct, jitter, runs, left, wrap, textRows, knockRows, delays } = ctx;
    if (!figs.length) return EMPTY;
    const { TPX, TPY, TROWS, rowY, SLOT_T, TDUR, NT, tickT, TFONT } = layout;
    const { seconds, hold, fps } = cfg.reveal;
    const NOUT = Math.round(Math.min(o.out, hold) * fps);
    const out = NOUT && Math.min(o.out, hold); // too short for a frame = none
    const F = FALLBACK;
    const focus = ctx.focus ?? { ...F, x: F.x * W, y: F.y * H, radius: F.radius * H };
    const { bandOf, glyph } = shapeCells(GLYPHS, ALPHAS.length);
    const shadow = new Set(cfg.tagline.shadowGlyphs);

    const lane = (p, n) => jitter(p * 1009 + n * 37 + 11);

    // The tagline's grid, extended over the canvas, cards included, since that
    // is where the focus is: rows top..bottom, row 0 = the tagline's first. It
    // holds the whole tagline even where that is larger than its block.
    const { width: CW, height: CH } = ctx.canvas;
    const top = -Math.max(0, Math.floor((rowY(0) - TPY / 2) / TPY));
    const bottom = TROWS + Math.max(0, Math.floor((CH - rowY(TROWS - 1) - TPY / 2) / TPY));
    const ROWS = bottom - top;

    const flip = (p) => {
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
        const light = shadow.has(cell.c) ? SHADOW_GRAINS : 1;
        cell.start = Infinity;
        for (let q = 0; q < SX * SY; q++) {
          const r = (slot) => jitter(p * 7919 + (k * SX * SY + q) * 6 + slot);
          const start = (1 - JITTER) * o.stagger * ((cell.far - near) / range) + JITTER * o.stagger * r(1);
          cell.start = Math.min(cell.start, start);
          grains.push({
            cell, light, start,
            ox: (((q % SX) + 0.5) / SX - 0.5) * TPX, oy: ((Math.floor(q / SX) + 0.5) / SY - 0.5) * TPY,
            glow: mix(DUST, FILAMENT, lane(p, cell.i * SY + Math.floor(q / SX)) ** RARITY) * mix(1, 2 * r(4), OWN),
            sx: SPREAD * (2 * r(2) - 1), sy: SPREAD * focus.squash * 3 * (2 * r(3) - 1),
          });
        }
      });

      // Frame at time u of the way in, 0 = settled, 1 = gone; `was` = u a frame
      // ago, which streaks trail back to; `paths` = the cells' orbits.
      const buffer = new Float64Array(ROWS * SY * COLS * SX);
      const frame = (u, was, paths) => {
        buffer.fill(0);
        const span = 1 - o.stagger;
        const way = (g, t) => Math.pow(Math.min(1, Math.max(0, (t - g.start) / span)), o.pull);
        for (const g of grains) {
          if (u <= g.cell.start) continue; // the cell still shows its own glyph
          const to = way(g, u), from = way(g, was);
          const path = paths.get(g.cell);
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
          body += bandedRow(` x="${num2((first + from) * TPX)}" y="${y}"`, chars.slice(from, to), drawn.slice(from, to), "i");
        }
        return body;
      };
      const pathsOf = (dir) => new Map(cells.map((c) => [c, orbit(c.x, c.y, focus, o.turns, dir)]));
      // Outwards the film runs backwards on orbits that turn the other way, so
      // matter circles with the disc both ways. On screen, y down, that is
      // against the clock for spin 1.
      const inward = pathsOf(-focus.spin), outward = pathsOf(focus.spin);
      // Delays in whole ms: rounded any coarser, a frame can end before the next one shows.
      const at = (cls, t, body) => (body ? `<g class="${cls}" style="animation-delay:${+(p * SLOT_T + t).toFixed(3)}s">${body}</g>` : "");
      const frames = [];
      for (let k = 0; k < NT; k++) frames.push(at("if", tickT(k), frame(1 - (k + 1) / (NT + 1), 1 - k / (NT + 1), outward)));
      for (let k = 0; k < NOUT; k++) frames.push(at("io", SLOT_T - out + (k * out) / NOUT, frame((k + 1) / (NOUT + 1), k / (NOUT + 1), inward)));
      return frames.join("");
    };

    const HIDE = offCanvas(H);
    const leaves = SLOT_T - out;
    // The hole for the letters opens as most of them have landed, and closes as the first have gone.
    const show = (name, from, to) => animate(name, TDUR) +
      keyframes(name, [["0", HIDE], [pct(from), "transform:none"], [pct(to), HIDE], ["100", HIDE]]);
    // A frame of the way in (.if) and one of the way out (.io) each last their own tick.
    const flips = (name, tick) => animate(name, TDUR) +
      keyframes(name, [["0", "visibility:visible"], [pct(tick), "visibility:hidden"], ["100", "visibility:hidden"]]);
    return {
      defs: "",
      css: `\n${ALPHAS.map((a, b) => `.i${b}{fill:${rgb(a)}}`).join("")}` +
        `\n.if,.io{visibility:hidden;font-size:${TFONT}px}${flips("if", seconds / NT)}${NOUT ? flips("io", out / NOUT) : ""}` +
        `\n.is,.ik{${HIDE}}${show("is", seconds, leaves)}${CUT > 0 ? show("ik", seconds * 0.7, leaves + out * 0.2) : ""}\n${delays("id")}`,
      overlay: figs.map((_, p) => wrap(p, `${flip(p)}<g class="is id${p}">${textRows(p)}</g>`)).join("\n"),
      knockout: CUT > 0 ? figs.map((_, p) => wrap(p, `<g class="ik id${p}">${knockRows(p)}</g>`)).join("") : "",
      reducedMotionCss: { stop: [".if", ".io", ".is", ".ik"], settle: ".is.id0,.ik.id0{transform:none}" },
      extraGlyphs: GLYPHS.join(""),
    };
  },
};
