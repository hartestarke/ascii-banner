import assert from "node:assert/strict";
import { test } from "node:test";
import { buildBanner } from "../src/index.mjs";

const build = (reveal, taglines = ["hi", "yo"]) => buildBanner({
  size: { width: 880, height: 240 },
  taglines,
  field: { preset: "blackhole", fps: 1, loopSeconds: 2, stillAt: 1 },
  reveal: { preset: "infall", ...reveal },
  budget: { maxBytes: 0 },
});
const TICK = { if: /@keyframes if\{0%\{visibility:visible\}([\d.]+)%/, io: /@keyframes io\{0%\{visibility:visible\}([\d.]+)%/ };
/** Frames of one way as [from, to) in s, in time order. */
const frames = (svg, cls, loop) => {
  const tick = (+TICK[cls].exec(svg)?.[1] / 100) * loop;
  return [...svg.matchAll(new RegExp(`<g class="${cls}" style="animation-delay:([\\d.]+)s">`, "g"))].map((m) => [+m[1], +m[1] + tick]);
};

test("frames follow each other with no gap or double, whatever the tick", async () => {
  for (const [seconds, hold, fps, out] of [[1.8, 5.2, 12, 1.8], [1.3, 2.7, 7, 1], [2, 3, 9.5, 0.7]]) {
    const { svg } = await build({ seconds, hold, fps, options: { out } });
    const loop = 2 * (seconds + hold);
    for (const cls of ["if", "io"]) {
      const list = frames(svg, cls, loop);
      assert.ok(list.length > 4);
      for (let k = 1; k < list.length; k++) {
        const gap = list[k][0] - list[k - 1][1];
        if (Math.abs(gap) > 1) continue; // from one tagline to the next
        assert.ok(Math.abs(gap) < 0.0015, `${cls} ${k}: ${gap} s at ${fps} fps`);
      }
    }
    // the settled letters take over from the last frame in, and hand over to the first out
    const last = frames(svg, "if", loop).findLast(([a]) => a < seconds)[1];
    assert.ok(Math.abs(last - seconds) < 0.0015);
    assert.ok(Math.abs(frames(svg, "io", loop)[0][0] - (seconds + hold - out)) < 0.0015);
  }
});

test("the line leaves whole: its first frame out still shows most letters, its last none", async () => {
  const { svg } = await build({ seconds: 1.5, hold: 3, fps: 10 }, ["hello"]);
  const groups = [...svg.matchAll(/<g class="io"[^>]*>(.*?)<\/g>/g)].map((m) => m[1]);
  const settled = (g) => [...g.matchAll(/<text class="tx"[^>]*>(.*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]*>|\s/g, "")).join("").length;
  const all = settled(/<g class="is id0">(.*?)<\/g>/.exec(svg)[1].replaceAll("tg tx", "tx"));
  assert.ok(settled(groups[0]) > 0.7 * all);
  assert.equal(settled(groups.at(-1)), 0);
  for (let k = 1; k < groups.length; k++) assert.ok(settled(groups[k]) <= settled(groups[k - 1]));
});

test("matter reaches a hole below the taglines' block, and an oversized line stays in place", async () => {
  const base = { taglines: ["hello"], field: { preset: "blackhole", fps: 1, loopSeconds: 2, stillAt: 1 }, reveal: { preset: "infall", seconds: 1, hold: 2, fps: 10 }, budget: { maxBytes: 0 } };
  const matter = (svg) => [...svg.matchAll(/<text class="i\d" x="[-\d.]+" y="([-\d.]+)"/g)].map((m) => +m[1]);
  const { svg: tall } = await buildBanner({ ...base, size: { width: 880, height: 480 }, tagline: { height: 200 } });
  assert.ok(Math.max(...matter(tall)) > 240);

  const { svg: wide } = await buildBanner({ ...base, tagline: { fill: 1.3, maxHeight: 2 } });
  const row = (g) => /<text class="tx"[^>]*>(.*?)<\/text>/.exec(g)[1].replace(/<[^>]*>/g, "");
  const first = /<g class="io"[^>]*>(.*?)<\/g>/.exec(wide)[1], settled = /<g class="is id0">(.*?)<\/g>/.exec(wide)[1].replaceAll("tg tx", "tx");
  assert.equal(row(first).slice(0, 12), row(settled).slice(0, 12));
});

test("out 0 and hold 0 leave no way out, and no stray keyframes", async () => {
  for (const reveal of [{ options: { out: 0 } }, { options: { out: 0.05 } }, { hold: 0 }]) {
    const { svg } = await build({ seconds: 1, hold: 2, fps: 8, ...reveal });
    assert.doesNotMatch(svg, /class="io"|@keyframes io/);
    const stays = +/@keyframes is\{0%\{[^}]*\}[\d.]+%\{transform:none\}([\d.]+)%/.exec(svg)[1];
    assert.equal(stays, 50); // to the end of the first of two slots
  }
});

test("reduced motion shows the first tagline settled", async () => {
  const { svg } = await build({ seconds: 1, hold: 2, fps: 8 });
  const reduced = /@media \(prefers-reduced-motion:reduce\)\{(.*)\}/.exec(svg)[1];
  for (const cls of [".if", ".io", ".is", ".ik"]) assert.ok(reduced.includes(cls));
  assert.match(reduced, /\.is\.id0,\.ik\.id0\{transform:none\}/);
});

test("the same config gives the same bytes", async () => {
  const [a, b] = await Promise.all([build({ seconds: 1, hold: 2, fps: 8 }), build({ seconds: 1, hold: 2, fps: 8 })]);
  assert.equal(a.svg, b.svg);
});
