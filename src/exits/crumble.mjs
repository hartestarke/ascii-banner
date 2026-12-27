// Crumble: the line cracks into pieces that come down on the floor of the
// canvas, burst there and lie as rubble until it is dust. The way of every grain
// is worked out before the first frame, so a frame only asks where it is.
import { clamp, mix, noise, rnd, smooth } from "../fields/util.mjs";
import { FULL, PARTS, grainsOf, matterExit, matterGrid, matterRows } from "../matter.mjs";
import { SX, SY } from "../shape.mjs";

// Times are shares of the exit, lengths px, speeds px per exit.
const DROP = 0.3, DROP_MAX = 0.6; // a fall from the letters' top to the floor at gravity 1, and the slowest
const SETTLE = 0.24; // from the last landing to the end
const FIRST = 0.03; // the first crack
const RUSH = 0.65; // the pieces go one by one, then all at once: 1 = evenly
const CRACK = { solid: 3.2, letters: 2.2 }; // how much nearer its own piece than the next one a grain in a crack is
const SHADOW = 0.4; // light of a shadow stroke's grains against a letter's
const STAY = { solid: 0.4, letters: 0.85 }; // share of the grains that end up on the heap
const HOP = 0.5; // share of the others that bounce once more, the rest going up in dust
const ROLL = 40; // grains one rolls down the heap at most
const PUFF = { width: 90, height: 34, light: 0.35, life: [0.08, 0.22] };
const FADE = 0.12; // a grain on the heap goes out over this long

/** The pieces: units (grains or whole glyphs) by letter and by the nearest point of a jittered lattice of pitch `size`. */
function split(units, size, crack, p) {
  const wide = size * 1.15; // cells are taller than wide, and a crack rather runs along a row than down one
  const pieces = new Map();
  for (const u of units) {
    const I = Math.floor(u.x / wide), J = Math.floor(u.y / size);
    let best = Infinity, next = Infinity, name;
    for (let j = J - 1; j <= J + 1; j++)
      for (let i = I - 1; i <= I + 1; i++) {
        const far = Math.hypot((i + mix(0.15, 0.85, rnd(p, i, j, 1))) * wide - u.x, (j + mix(0.15, 0.85, rnd(p, i, j, 2))) * size - u.y);
        if (far < best) [next, best, name] = [best, far, `${u.cell.letter} ${i} ${j}`];
        else if (far < next) next = far;
      }
    u.cracked = next - best < crack;
    if (!pieces.has(name)) pieces.set(name, { units: [], k: pieces.size });
    u.piece = pieces.get(name);
    u.piece.units.push(u);
  }
  return [...pieces.values()];
}

/** Where a unit of a piece is, s after the piece came loose: it falls and turns as one. */
const inPiece = ({ x, y, vx, turn }, u, G, s) => {
  const cos = Math.cos(turn * s), sin = Math.sin(turn * s), dx = u.x - x, dy = u.y - y;
  return [x + vx * s + dx * cos - dy * sin, y + (G / 2) * s * s + dx * sin + dy * cos];
};

function film(ctx, p, times, cls) {
  const { o, layout: { TPX, TPY, TROWS, rowY } } = ctx;
  const grid = matterGrid(ctx, p), kind = grid.solid ? "solid" : "letters";
  const units = grid.solid ? grid.cells.flatMap((cell) => grainsOf(ctx, p, cell, SHADOW))
    : grid.cells.map((cell) => ({ cell, c: cell.c, x: cell.x, y: cell.y, ink: 1 }));

  // The floor is the last whole row over the canvas's edge, or over the cards.
  const top = rowY(0) - TPY / 2, foot = top + TROWS * TPY;
  const ground = ctx.cfg.cards.length ? ctx.H : ctx.canvas.height;
  const floor = Math.max(foot, top + Math.floor((ground - top) / TPY) * TPY);
  const drop = Math.min(DROP_MAX, DROP / Math.sqrt(o.gravity)), G = (2 * (floor - top)) / drop ** 2;

  const [w, h] = grid.solid ? [TPX / SX, TPY / SY] : [TPX, TPY]; // of a unit
  const down = floor - h / 2; // its middle as it lies on the floor

  const size = o.chunk * TPY;
  const pieces = split(units, size, CRACK[kind], p);
  const whole = grid.solid ? (size * size * PARTS) / (TPX * TPY) : (size * size) / (TPX * TPY); // units
  for (const c of pieces) {
    const r = (slot) => rnd(p, c.k, slot, 3), n = c.units.length;
    c.x = c.units.reduce((sum, u) => sum + u.x, 0) / n;
    c.y = c.units.reduce((sum, u) => sum + u.y, 0) / n;
    c.vx = 60 * (r(1) - 0.5);
    c.turn = 5 * (r(2) - 0.5);
    // The foot of a letter goes first, and some letters before others.
    c.order = (0.4 * (foot - c.y)) / (foot - top) + 0.7 * noise(c.x / (9 * TPX), 0.5, p * 64 + 9) + 0.15 * r(3);
  }
  pieces.sort((a, b) => a.order - b.order).forEach((c, k) => {
    const r = (slot) => rnd(p, c.k, slot, 4);
    c.start = mix(FIRST, 1 - drop - SETTLE, ((k + r(1)) / pieces.length) ** RUSH);
    const lands = Math.sqrt((2 * Math.max(0, down - Math.max(...c.units.map((u) => u.y)))) / G);
    const holds = clamp(0.35 + (1.3 * c.units.length) / whole + 0.3 * (r(2) - 0.5)); // share of the fall a piece stays whole
    c.falls = holds * lands;
    c.bursts = holds === 1;
  });

  units.forEach((u, k) => {
    const r = (slot) => rnd(p, k, slot, 5), { piece: c } = u;
    // It leaves its piece at `free`, from (bx, by) at (vx, vy)...
    if (u.cracked) {
      u.start = u.free = Math.max(FIRST, c.start * mix(0.15, 0.65, r(1)));
      Object.assign(u, { bx: u.x, by: u.y, vx: 60 * (r(2) - 0.5), vy: 0 });
    } else {
      const v = G * c.falls;
      u.start = c.start;
      u.free = c.start + c.falls;
      [u.bx, u.by] = inPiece(c, u, G, c.falls);
      u.vx = c.vx + (r(2) - 0.5) * (c.bursts ? 0.35 * v : 120);
      u.vy = v * (c.bursts ? mix(0.3, 0.9, r(3)) : mix(0.85, 1.05, r(3)));
    }
    // ...hits the floor at `lands`, at x1, and is down for good at `rests`, at x2.
    const falls = (Math.sqrt(u.vy ** 2 + 2 * G * Math.max(0, down - u.by)) - u.vy) / G, hit = u.vy + G * falls;
    u.lands = u.free + falls;
    u.x1 = u.bx + u.vx * falls;
    u.up = hit * o.bounce * r(4);
    u.rests = u.lands + (2 * u.up) / G;
    u.x2 = u.x1 + (0.5 * u.vx + 0.3 * hit * (r(5) - 0.5)) * (u.rests - u.lands);
    u.y2 = down;
    u.fate = r(6) < STAY[kind] ? "stay" : r(7) < HOP ? "hop" : "dust";
    u.r = r;
  });

  // The heap, laid in the order the grains come to rest.
  const heap = new Map(), at = (i) => heap.get(i) ?? 0;
  for (const u of units.filter((u) => u.fate === "stay").sort((a, b) => a.rests - b.rests)) {
    let i = Math.floor((u.x2 - grid.x0) / w);
    for (let n = 0; n < ROLL && Math.min(at(i - 1), at(i + 1)) < at(i); n++)
      i += at(i - 1) < at(i + 1) || (at(i - 1) === at(i + 1) && u.r(8) < 0.5) ? -1 : 1;
    u.x2 = grid.x0 + (i + 0.5) * w;
    u.y2 = down - at(i) * h;
    u.gone = 1 - SETTLE * mix(0.12, 0.85, u.r(9));
    heap.set(i, at(i) + 1);
  }

  /** [x, y, light] of unit u at t, null once it is gone. */
  const where = (u, t) => {
    if (t < u.start) return [u.x, u.y, u.ink];
    if (t < u.free) return [...inPiece(u.piece, u, G, t - u.start), u.ink];
    if (t < u.lands) {
      const s = t - u.free;
      return [u.bx + u.vx * s, u.by + u.vy * s + (G / 2) * s * s, u.ink];
    }
    const s = t - u.lands;
    if (u.fate === "dust") {
      const life = mix(...PUFF.life, u.r(8)), out = 1 - Math.exp(-s / 0.05);
      return s < life ? [u.x1 + PUFF.width * (u.r(5) - 0.5) * out, down - PUFF.height * u.r(4) * out, PUFF.light * (1 - s / life)] : null;
    }
    const q = u.rests > u.lands ? Math.min(1, s / (u.rests - u.lands)) : 1;
    const light = u.ink * (u.fate === "hop" ? 1 - q : 1 - smooth(u.gone - FADE, u.gone, t));
    return light > 0 ? [mix(u.x1, u.x2, q), mix(down, u.y2, q) - (q < 1 ? u.up * s - (G / 2) * s * s : 0), light] : null;
  };

  for (const cell of grid.cells) cell.start = Infinity;
  for (const u of units) u.cell.start = Math.min(u.cell.start, u.start);
  const light = grid.light();
  const dx = TPX / SX / 4, dy = TPY / SY / 4;
  return times.map((t) => {
    light.fill(0);
    const marks = [];
    for (const u of units) {
      const [x, y, l] = (t < u.cell.start ? null : where(u, t)) ?? [0, 0, 0];
      if (!l) continue;
      if (u.c && !(u.fate === "dust" && t >= u.lands)) {
        const cell = grid.cellAt(x, y), band = l > 0.75 ? FULL : l > 0.4 ? 1 : 0;
        if (cell >= 0 && !(marks[cell]?.band >= band)) marks[cell] = { c: u.c, band };
        continue;
      }
      // four quarters: a grain between two parts of a cell lights both
      for (const sx of [-dx, dx]) for (const sy of [-dy, dy]) {
        const i = grid.at(x + sx, y + sy);
        if (i >= 0) light[i] = Math.min(1, light[i] + l / 4);
      }
    }
    return matterRows(ctx, grid, light, (c) => t < c.start, cls, { marks, scattered: true });
  });
}

export default {
  defaults: {
    gravity: 1, // how hard the pieces come down
    chunk: 2.6, // size of a piece, text rows
    bounce: 0.5, // share of its speed the liveliest grain leaves the floor with
  },
  validate(o, v) {
    v.positive("gravity");
    v.positive("chunk");
    v.unit("bounce");
  },
  render: matterExit("xc", 0.45, film),
};
