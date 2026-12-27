// Wind: a gust takes the line apart into dust, from the side it meets first,
// and carries it off in wisps.
import { clamp, mix, noise, rnd, smooth } from "../fields/util.mjs";
import { grainsOf, matterExit, matterGrid, matterRows } from "../matter.mjs";
import { SX, SY } from "../shape.mjs";

// Times are shares of the exit.
const FIRST = 0.02, SPREAD = 0.69; // the first grain leaves, and how much later the last one
const EASE = 0.92; // below 1 the wind takes more and more
const RAGGED = 0.42, TOOTH = [90, 10]; // share of the front's way that is noise; px its teeth are long and high
const SPEED = 2.1, LIFT = 0.1; // of the wind, banner widths per exit; and up, as a share of it
const HOLD = [0.015, 0.13]; // the time the lightest and the heaviest grain take to get going
const STEPS = 72, STEPS_MIN = 4; // of a flight, and at least per frame
const EXPOSURE = 0.75; // share of a frame a grain leaves its streak over
// A row of grains is a lane: it leaves one after another along one streamline. A
// few lanes draw out into wisps, the others are dust that is soon too thin to see.
const REACH = 110; // px along which a lane is the same one
const WISPS = 0.26; // share of the lanes
const WISP = { glow: [0.2, 0.85], life: [0.35, 0.7] }, DUST = { glow: [0, 0.3], life: [0.05, 0.16] };
const DIMS = 0.035; // a grain goes from the letter's light to its own over this long
const STREAK = 2.4; // how much of its light a streak spreads out
const CONTRAST = 1.8; // thin dust falls away between the wisps
const CALM = 0.86; // the air clears from here on
const SHADOW = 0.4; // light of a shadow stroke's grains against a letter's
// Eddies: size in px, speed of the air in them as a share of the wind's, and how fast the wind carries them along.
const EDDIES = [{ size: 170, speed: 0.75, drift: 0.35 }, { size: 60, speed: 0.22, drift: 0.6 }];
const NODE = 12; // px between the points the flow is worked out at

/**
 * The air over a canvas: blow(t), then flow(x, y) = its velocity there in px per
 * exit. It swirls by the curl of a stream function, so it has no sources and no
 * sinks: dust that starts together stays together, and gathers in wisps.
 */
function air({ width, height }, wind, turbulence, seed) {
  const cols = Math.ceil(width / NODE) + 3, rows = Math.ceil(height / NODE) + 3;
  const psi = new Float32Array(cols * rows);
  return {
    blow(t) {
      psi.fill(0);
      EDDIES.forEach(({ size, speed, drift }, n) => {
        const strength = turbulence * speed * size * Math.abs(wind);
        for (let j = 0; j < rows; j++)
          for (let i = 0; i < cols; i++)
            psi[j * cols + i] += strength * noise(((i - 1) * NODE - drift * wind * t) / size, ((j - 1) * NODE) / size + 1.5 * t, seed + n);
      });
    },
    flow(x, y) {
      const a = clamp(x / NODE + 1, 0, cols - 1.001), b = clamp(y / NODE + 1, 0, rows - 1.001);
      const i = Math.floor(a), j = Math.floor(b), k = j * cols + i;
      const [nw, ne, sw, se] = [psi[k], psi[k + 1], psi[k + cols], psi[k + cols + 1]];
      return [
        wind + (mix(sw, se, a - i) - mix(nw, ne, a - i)) / NODE,
        -LIFT * Math.abs(wind) - (mix(ne, se, b - j) - mix(nw, sw, b - j)) / NODE,
      ];
    },
  };
}

function film(ctx, p, times, cls) {
  const { o, layout: { TPX, TPY }, W } = ctx;
  const grid = matterGrid(ctx, p), { cells } = grid;
  const xs = cells.map((c) => c.x), left = Math.min(...xs), width = Math.max(...xs) - left || 1;
  const rightwards = o.direction === "auto" ? ctx.cfg.tagline.x <= 0.5 : o.direction === "right";

  const grains = cells.flatMap((cell) => grainsOf(ctx, p, cell, SHADOW)).map((g, k) => {
    const r = (slot) => rnd(p, k, slot, 7);
    const lane = (slot) => rnd(p, Math.floor(g.y / (TPY / SY)), Math.floor(g.x / REACH), slot, 8);
    const { glow, life } = lane(1) < WISPS ? WISP : DUST;
    const way = (g.x - left) / width;
    const n = 0.85 * smooth(0.1, 0.9, noise(g.x / TOOTH[0], g.y / TOOTH[1], p * 64 + 11)) + 0.15 * r(1);
    return {
      ...g, start: FIRST + SPREAD * clamp(mix(rightwards ? way : 1 - way, n, RAGGED)) ** EASE,
      hold: mix(...HOLD, lane(2)) * mix(0.9, 1.1, r(2)), life: mix(...life, r(3)), glow: mix(...glow, r(4)),
    };
  });
  for (const cell of cells) cell.start = Infinity;
  for (const g of grains) g.cell.start = Math.min(g.cell.start, g.start);

  const { blow, flow } = air(ctx.canvas, (rightwards ? 1 : -1) * SPEED * o.speed * W, o.turbulence, p * 64 + 20);
  const steps = Math.max(STEPS_MIN, Math.ceil(STEPS / times.length)), dt = times[0] / steps;
  const shots = Math.max(1, Math.round(EXPOSURE * steps));
  const light = grid.light();
  let step = 0;
  return times.map((t) => {
    light.fill(0);
    for (let s = 1; s <= steps; s++) {
      const now = ++step * dt, clears = 1 - smooth(CALM, 1, now);
      blow(now);
      for (const g of grains) {
        const age = now - g.start;
        const { x, y } = g;
        if (age > g.life || (rightwards ? x > ctx.canvas.width : x < 0)) continue;
        if (age > 0) {
          const [u, v] = flow(x, y), go = (1 - Math.exp(-age / g.hold)) * Math.min(dt, age);
          g.x += u * go;
          g.y += v * go;
        }
        if (s <= steps - shots || t < g.cell.start) continue;
        const l = age > 0 ? (mix(1, g.glow, smooth(0, DIMS, age)) * (1 - smooth(0.45, 1, age / g.life)) * clears) / STREAK : 1 / shots;
        const points = 1 + Math.floor(Math.abs(g.x - x) / (TPX / SX));
        for (let k = 0; k < points; k++) {
          const i = grid.at(mix(g.x, x, k / points), mix(g.y, y, k / points));
          if (i >= 0) light[i] = Math.min(1, light[i] + g.ink * l);
        }
      }
    }
    for (let i = 0; i < light.length; i++) light[i] **= CONTRAST;
    return matterRows(ctx, grid, light, (c) => t < c.start, cls, { scattered: true });
  });
}

export default {
  defaults: {
    direction: "auto", // the way it blows: "right", "left", or "auto" = to the side with more room
    speed: 1, // how hard
    turbulence: 1, // how much the dust swirls; 0 = straight streaks
  },
  validate(o, v) {
    v.oneOf("direction", ["auto", "right", "left"]);
    v.positive("speed");
    v.nonNeg("turbulence");
  },
  render: matterExit("xw", 0.4, film),
};
