// Burn: a ragged front eats into the letters. They char ahead of it, it glows,
// flames stand on it, and sparks go up from it, cool to ash and are gone. The
// flames are heat on a grid of grains, which rises, draws together and cools.
import { clamp, mix, noise, rnd, smooth } from "../fields/util.mjs";
import { grainsOf, matterExit, matterGrid, matterRows } from "../matter.mjs";
import { SX, SY } from "../shape.mjs";

// Times are shares of the exit.
const CATCHES = 0.02, SPENT = 0.75; // the first grain burns, the last one does
const SPEEDUP = 0.72; // below 1 the front gets faster as it goes
const RAGGED = 0.4, BAY = 7; // share of its way that is noise; columns its bays are wide
const CHAR = 0.17; // a letter darkens this long before it burns
const CHARRED = 0.3; // light of what is left of a glyph the front is in
const GLOW = 0.03; // a grain glows this long before it is gone
const FEEDS = 0.11; // and feeds the flames
const HIDES = 0.5; // light from which a flame covers the letter behind it
const OUT = 0.86; // the fire goes out from here on
const EDGE = 26; // px under the banner's top over which it fades, rather than being cut off
// Flames, lengths in grains across. Their heat draws together and lasts along the
// middle of a tongue, and is lost fast between two of them: that points them.
const RISE = 1.7; // banner heights per exit
const LIFE = 0.36; // of the heat, where it cools at rate 1
const COOLS = [4, 0.35]; // that rate between tongues and in one
const TONGUE = 5, SWAY = 14; // width of a tongue, and of the draughts that lean them
const PULL = 2, LEAN = 0.8; // per step: how far heat moves towards the middle, and with a draught
const BODY = 1.3; // above 1 the solid part of a flame is smaller than its heat
const SPARK = { life: [0.14, 0.4], up: [0.9, 2.4], sway: [4, 16], beat: [8, 20], hot: 0.65, ash: 0.35 }; // up in banner heights per exit, sway in px

// Way of the front over the letters; "bottom" and "top" run up or down each letter from its own edge.
const FROM = { bottom: { up: true, turn: true }, top: { up: true }, left: {}, right: { turn: true } };

/** When each grain burns, on the way the front takes: a list of grains with `burns`, the least of them on their cell. */
function light(ctx, o, p, cells) {
  const { TPX } = ctx.layout, { up, turn } = FROM[o.from], seed = p * 64 + 5;
  const ends = new Map(); // of the letters, or of the whole line
  const key = (cell) => (up ? cell.letter : 0), pos = (g) => (up ? g.y : g.x);
  for (const c of cells) {
    const e = ends.get(key(c)) ?? [Infinity, -Infinity];
    ends.set(key(c), [Math.min(e[0], pos(c)), Math.max(e[1], pos(c))]);
  }
  const length = Math.max(...[...ends.values()].map(([a, b]) => b - a)) || 1;
  return cells.flatMap((cell) => {
    const [a, b] = ends.get(key(cell));
    const grains = grainsOf(ctx, cell).map((g) => {
      const way = (turn ? b - pos(g) : pos(g) - a) / length;
      const n = 0.7 * noise(g.x / (BAY * TPX), g.y / (BAY * TPX), seed) + 0.3 * noise(g.x / (2 * TPX), g.y / (2 * TPX), seed + 1);
      return { ...g, burns: mix(CATCHES, SPENT, clamp(mix(way, smooth(0.15, 0.85, n), RAGGED)) ** SPEEDUP) };
    });
    cell.burns = Math.min(...grains.map((g) => g.burns));
    cell.grains = grains;
    return grains;
  });
}

/** Heat over W × V grains: heat(steps) → the buffer after that many steps in all, each one grain up. */
function flames(W, V, seed, cool, feed) {
  let heat = new Float32Array(W * V), next = new Float32Array(W * V), step = 0;
  // noise(c / size, y) along a row: a few lattice points and the rest between them
  const alongRow = (size) => {
    const row = new Float32Array(W + 2), nodes = new Float32Array(Math.ceil(row.length / size) + 2);
    const at = Array.from(row, (_, c) => Math.floor(c / size)), f = Array.from(row, (_, c) => smooth(0, 1, c / size - at[c]));
    return (y, seed) => {
      for (let i = 0; i < nodes.length; i++) nodes[i] = noise(i, y, seed);
      for (let c = 0; c < row.length; c++) row[c] = mix(nodes[at[c]], nodes[at[c] + 1], f[c]);
      return row;
    };
  };
  const tongues = alongRow(TONGUE), leans = alongRow(SWAY);
  const advance = () => {
    feed(heat, step);
    next.fill(0);
    for (let r = 0; r < V - 1; r++) {
      const below = (r + 1) * W;
      if (!heat.subarray(below, below + W).some(Boolean)) continue;
      const tongue = tongues(r / 26 + step / 18, seed), lean = leans((r + step / 2) / 12, seed + 1);
      for (let c = 0; c < W; c++) { // tongue[c + 1] is column c's
        const x = clamp(c - PULL * (tongue[c + 2] - tongue[c]) + 2 * LEAN * (lean[c] - 0.5), 0, W - 1.001);
        const i = Math.floor(x), v = mix(heat[below + i], heat[below + i + 1], x - i);
        if (v) next[r * W + c] = Math.max(0, v - cool * mix(...COOLS, smooth(0.15, 0.8, tongue[c + 1])));
      }
    }
    [heat, next] = [next, heat];
    step++;
  };
  return (steps) => {
    while (step < steps) advance();
    return heat;
  };
}

function film(ctx, p, times, cls) {
  const { o, H, layout: { TPX, TPY } } = ctx;
  const grid = matterGrid(ctx, p), { cells } = grid;
  const grains = light(ctx, o, p, cells);
  for (const g of grains) g.i = grid.at(g.x, g.y);

  const steps = Math.round((RISE * H) / (TPY / SY)), seed = p * 64 + 7;
  const heat = flames(grid.COLS * SX, grid.ROWS * SY, seed, 1 / (LIFE * o.flames * steps), (buffer, step) => {
    const t = step / steps;
    for (const g of grains)
      if (g.i >= 0 && t >= g.burns && t < g.burns + FEEDS)
        buffer[g.i] = Math.max(buffer[g.i], g.ink * mix(0.25, 1.1, smooth(0.25, 0.7, noise(g.x / 13, step / 9, seed + 2))));
  });

  const sparks = Array.from({ length: o.sparks }, (_, k) => {
    const r = (slot) => rnd(p, k, slot, 6), from = grains[Math.floor(r(1) * grains.length)];
    const [life, up, sway, beat] = ["life", "up", "sway", "beat"].map((key, i) => mix(...SPARK[key], r(i + 2)));
    return { x: from.x, y: from.y, born: from.burns, life: Math.min(life, 1 - from.burns), up: up * H, sway, beat, phase: r(6) * 2 * Math.PI };
  });

  const W = grid.COLS * SX, buffer = grid.light();
  const under = (i) => ((Math.floor(i / W) + 0.5) * TPY) / SY; // px below the grid's top
  return times.map((t) => {
    const now = heat(Math.round(t * steps)), left = 1 - smooth(OUT, 1, t);
    for (let i = 0; i < buffer.length; i++) buffer[i] = now[i] && Math.min(1, now[i] ** BODY * left * smooth(0, EDGE, under(i)));
    const marks = [];
    for (const cell of cells) {
      if (t < cell.burns - CHAR) continue;
      if (t < cell.burns) {
        if (cell.grains.every((g) => g.i < 0 || buffer[g.i] < HIDES)) marks[grid.cellAt(cell.x, cell.y)] = { c: cell.c, band: t < cell.burns - CHAR / 2 ? 1 : 0 };
        continue;
      }
      for (const g of cell.grains)
        if (g.i >= 0 && t < g.burns + GLOW) buffer[g.i] = Math.max(buffer[g.i], g.ink * (t < g.burns ? CHARRED : 1));
    }
    for (const s of sparks) {
      const age = t - s.born;
      if (age < 0 || age > s.life) continue;
      const i = grid.at(s.x + s.sway * Math.min(1, 8 * age) * Math.sin(s.phase + s.beat * age), s.y - s.up * age);
      if (i >= 0) buffer[i] = Math.max(buffer[i], t < OUT && age < SPARK.hot * s.life ? 1 : SPARK.ash);
    }
    return matterRows(ctx, grid, buffer, (c) => t < c.burns - CHAR, cls, { marks, scattered: true });
  });
}

export default {
  defaults: {
    from: "bottom", // the side the fire comes from: "bottom", "top", "left" or "right"
    flames: 1, // how high they stand
    sparks: 140, // thrown up by a tagline
  },
  validate(o, v) {
    v.oneOf("from", Object.keys(FROM));
    v.positive("flames");
    v.int("sparks", 0);
  },
  render: matterExit("xb", 0.65, film),
};
