import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveConfig } from "../src/config.mjs";
import { buildBanner } from "../src/index.mjs";
import { REVEAL_PRESETS } from "../src/reveals/index.mjs";

const build = (reveal, taglines = ["hi", "yo"]) => buildBanner({
  size: { width: 880, height: 240 },
  taglines,
  field: { preset: "blackhole", fps: 1, loopSeconds: 2, stillAt: 1 },
  reveal: { preset: "infall", ...reveal, exit: { preset: "infall", fps: reveal.fps, ...reveal.exit } },
  budget: { maxBytes: 0 },
});
const TICK = { if: /@keyframes if\{0%\{visibility:visible\}([\d.]+)%/, xf: /@keyframes xf\{0%\{visibility:visible\}([\d.]+)%/ };
/** Frames of one way as [from, to) in s, in time order. */
const frames = (svg, cls, loop) => {
  const tick = (+TICK[cls].exec(svg)?.[1] / 100) * loop;
  return [...svg.matchAll(new RegExp(`<g class="${cls}" style="animation-delay:([\\d.]+)s">`, "g"))].map((m) => [+m[1], +m[1] + tick]);
};

test("frames follow each other with no gap or double, whatever the tick", async () => {
  for (const [seconds, hold, fps, out] of [[1.8, 5.2, 12, 1.8], [1.3, 2.7, 7, 1], [2, 3, 9.5, 0.7]]) {
    const { svg } = await build({ seconds, hold, fps, exit: { seconds: out } });
    const loop = 2 * (seconds + hold);
    for (const cls of ["if", "xf"]) {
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
    assert.ok(Math.abs(frames(svg, "xf", loop)[0][0] - (seconds + hold - out)) < 0.0015);
  }
});

test("the line leaves whole: its first frame out still shows most letters, its last none", async () => {
  const { svg } = await build({ seconds: 1.5, hold: 3, fps: 10 }, ["hello"]);
  const groups = [...svg.matchAll(/<g class="xf"[^>]*>(.*?)<\/g>/g)].map((m) => m[1]);
  const settled = (g) => [...g.matchAll(/<text class="tx"[^>]*>(.*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]*>|\s/g, "")).join("").length;
  const all = settled(/<g class="is id0">(.*?)<\/g>/.exec(svg)[1].replaceAll("tg tx", "tx"));
  assert.ok(settled(groups[0]) > 0.7 * all);
  assert.equal(settled(groups.at(-1)), 0);
  for (let k = 1; k < groups.length; k++) assert.ok(settled(groups[k]) <= settled(groups[k - 1]));
});

test("matter reaches a hole below the taglines' block, and an oversized line stays in place", async () => {
  const base = { taglines: ["hello"], field: { preset: "blackhole", fps: 1, loopSeconds: 2, stillAt: 1 }, reveal: { preset: "infall", seconds: 1, hold: 2, fps: 10, exit: { preset: "infall" } }, budget: { maxBytes: 0 } };
  const matter = (svg) => [...svg.matchAll(/<text class="i\d" x="[-\d.]+" y="([-\d.]+)"/g)].map((m) => +m[1]);
  const { svg: tall } = await buildBanner({ ...base, size: { width: 880, height: 480 }, tagline: { height: 200 } });
  assert.ok(Math.max(...matter(tall)) > 240);

  const { svg: wide } = await buildBanner({ ...base, tagline: { fill: 1.3, maxHeight: 2 } });
  const row = (g) => /<text class="tx"[^>]*>(.*?)<\/text>/.exec(g)[1].replace(/<[^>]*>/g, "");
  const first = /<g class="xf"[^>]*>(.*?)<\/g>/.exec(wide)[1], settled = /<g class="is id0">(.*?)<\/g>/.exec(wide)[1].replaceAll("tg tx", "tx");
  assert.equal(row(first).slice(0, 12), row(settled).slice(0, 12));
});

test("an exit too short for a frame, or with no hold to take it from, is none, and the build says so", async () => {
  const plain = await build({ seconds: 1, hold: 2, fps: 8, exit: { preset: "none" } });
  for (const exit of [{ seconds: 0 }, { seconds: 0.05 }]) assert.equal((await build({ seconds: 1, hold: 2, fps: 8, exit })).svg, plain.svg);
  assert.doesNotMatch((await build({ seconds: 1, hold: 0, fps: 8 })).svg, /class="x|@keyframes x/);
  const warned = async (reveal) => (await build({ seconds: 1, hold: 2, fps: 8, ...reveal })).warnings.some((w) => w.startsWith("no exit"));
  assert.deepEqual([await warned({ exit: { seconds: 0.05 } }), await warned({ hold: 0 }), await warned({ exit: { seconds: 0 } }), await warned({})], [true, true, false, false]);
});

test("any reveal can hand its line to the exit", async () => {
  const seconds = 1, hold = 3, loop = 2 * (seconds + hold);
  for (const preset of Object.keys(REVEAL_PRESETS)) {
    const { svg } = await build({ preset, seconds, hold, exit: { seconds: 1.5, fps: 8 } });
    const [overlay, mask] = [svg.replace(/<mask.*<\/mask>/s, ""), /<mask.*<\/mask>/s.exec(svg)[0]];
    for (const part of [overlay, mask]) assert.equal([...part.matchAll(/<g class="xs xd\d">/g)].length, 2, preset);
    assert.doesNotMatch(mask, /class="xf"/);
    // the line goes as the first frame out shows, its knockout only after
    const gone = (name) => (+new RegExp(`@keyframes ${name}\\{0%\\{transform:none\\}([\\d.]+)%`).exec(svg)[1] / 100) * loop;
    assert.ok(Math.abs(gone("xs") - 2.5) < 0.001 && Math.abs(frames(svg, "xf", loop)[0][0] - 2.5) < 0.001, preset);
    assert.ok(gone("xk") > 2.5 && gone("xk") < 4, preset);
  }
});

test("exit options are checked like a reveal's", async () => {
  for (const [exit, message] of [
    [{ preset: "fall" }, /reveal\.exit\.preset: must be one of "infall", .*"none"/],
    [{ seconds: -1 }, /reveal\.exit\.seconds/], [{ fps: 0 }, /reveal\.exit\.fps/], [{ out: 1 }, /unknown config key "reveal\.exit\.out"/],
    [{ options: { stagger: 1 } }, /reveal\.exit\.options\.stagger/],
    [{ options: { out: 1 } }, /unknown option "reveal\.exit\.options\.out" for exit preset "infall"/],
    [{ preset: "none", options: { turns: 1 } }, /it takes no options/],
  ]) await assert.rejects(build({ seconds: 1, hold: 2, fps: 8, exit }), message);
  const user = { reveal: { exit: { preset: "infall", options: { turns: 2 } } } };
  const resolved = resolveConfig(user);
  assert.deepEqual(resolveConfig(resolved).reveal, resolved.reveal);
  assert.deepEqual(user, { reveal: { exit: { preset: "infall", options: { turns: 2 } } } });
});

test("reduced motion shows the first tagline settled", async () => {
  const { svg } = await build({ seconds: 1, hold: 2, fps: 8 });
  const reduced = /@media \(prefers-reduced-motion:reduce\)\{(.*)\}/.exec(svg)[1];
  for (const cls of [".if", ".is", ".ik", ".xs", ".xf"]) assert.ok(reduced.includes(cls));
  assert.match(reduced, /\.is\.id0,\.ik\.id0\{transform:none\}/);
});

test("the same config gives the same bytes", async () => {
  const [a, b] = await Promise.all([build({ seconds: 1, hold: 2, fps: 8 }), build({ seconds: 1, hold: 2, fps: 8 })]);
  assert.equal(a.svg, b.svg);
});
