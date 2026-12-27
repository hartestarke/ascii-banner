// The sandbox's editor: what becomes of a config that is changed while the banner of
// the one before is still being built, and of a value that cannot be.
import assert from "node:assert/strict";
import { test } from "node:test";
import { editor } from "../site/editor.mjs";

const START = { a: 1, b: 1, c: 1, text: "start" };
/** Builds what has no value above 9 and no `off` with a `b` of 5; build by build when `hold` is set. */
function page({ hold = false } = {}) {
  const log = [], waiting = [];
  let time = 0;
  const answer = (c) => {
    for (const key of ["a", "b", "c"]) if (!(c[key] >= 0 && c[key] <= 9)) return { ok: false, error: `${key}: must be from 0 to 9, got ${c[key]}` };
    return c.off && c.b === 5 ? { ok: false, error: "off: not with b" } : { ok: true, of: c };
  };
  const e = editor({
    build: (c) => new Promise((done) => (hold ? waiting.push(() => done(answer(c))) : done(answer(c)))),
    hurry() {},
    mend: (c, error) => (error.startsWith("off:") ? { path: "off", without: (x) => { delete x.off; return x; } } : null),
    start: () => structuredClone(START),
    now: () => time,
    on: { print() {}, busy() {}, show: (made, c, from) => log.push(["show", JSON.stringify(c), from]), said: (words, how) => log.push(["said", words, how?.stay ?? false]), kept: (c) => log.push(["kept", JSON.stringify(c)]) },
  });
  const set = (path, value, how) => e.change((c) => { c[path] = value; }, { path, ...how });
  return {
    e, log, set,
    type: (path, value) => set(path, value, { typed: true }),
    step: (path, n) => set(path, e.config[path] + n),
    later: (ms = 2000) => { time += ms; },
    /** Answers the builds that wait, or lets the ones that do not run out. */
    async built(n = Infinity) {
      for (let i = 0; i < 50; i++) {
        await new Promise((done) => setImmediate(done));
        if (waiting.length && n-- > 0) waiting.shift()();
      }
    },
    last: (what) => log.findLast(([w]) => w === what),
    values: () => [e.config.a, e.config.b, e.config.c],
  };
}
const opened = async (how) => { const p = page(how); p.e.open(START); await p.built(); return p; };

test("a change is shown, kept and undone, and comes back", async () => {
  const p = await opened();
  p.set("a", 2); await p.built(); p.later(); p.set("b", 3); await p.built();
  assert.equal(p.last("kept")[1], JSON.stringify({ ...START, a: 2, b: 3 }));
  p.e.undo(); await p.built(); assert.deepEqual(p.values(), [2, 1, 1]);
  p.e.undo(); await p.built(); assert.deepEqual(p.values(), [1, 1, 1]);
  assert.equal(p.e.canUndo, false);
  p.e.undo(); p.e.redo(); p.e.redo(); p.e.redo(); await p.built(); assert.deepEqual(p.values(), [2, 3, 1]);
  p.e.undo(); await p.built(); assert.deepEqual(p.values(), [2, 1, 1]);
  p.set("c", 7); p.e.redo(); await p.built(); assert.deepEqual(p.values(), [2, 1, 7], "a new change ends what could be redone");
});

test("changes of one value in a row are one step, whether built in between or not", async () => {
  for (const hold of [false, true]) {
    const p = await opened({ hold });
    for (let i = 0; i < 4; i++) { p.step("a", 1); if (!hold) await p.built(); p.later(100); }
    p.later(); p.step("a", 1); await p.built();
    assert.deepEqual(p.values(), [6, 1, 1]);
    p.e.undo(); await p.built(); assert.deepEqual(p.values(), [5, 1, 1]);
    p.e.undo(); await p.built(); assert.deepEqual(p.values(), [1, 1, 1]);
    assert.equal(p.e.canUndo, false);
  }
});

test("a step that cannot be is let go of, and the ones after it count from there", async () => {
  const p = await opened();
  p.set("a", 9); await p.built(); p.later();
  p.step("a", 1); p.step("a", 1); await p.built(); assert.deepEqual([p.values(), p.last("said")[1]], [[9, 1, 1], "a: must be from 0 to 9, got 11"]);
  p.step("a", -1); await p.built(); assert.deepEqual(p.values(), [8, 1, 1]);
  p.e.undo(); await p.built(); assert.deepEqual(p.values(), [9, 1, 1]);
  p.e.undo(); await p.built(); assert.deepEqual(p.values(), [1, 1, 1]);
});

test("a step goes on from a value that was set in between", async () => {
  const p = await opened();
  p.step("a", 1); await p.built(); p.set("a", 5); p.step("a", 1); await p.built();
  assert.deepEqual(p.values(), [6, 1, 1]);
});

test("a wrong value may stand while it is typed, and goes back to what it was before", async () => {
  const p = await opened();
  p.e.enter("a"); p.type("a", 4); await p.built(); p.later(); p.type("a", 44); await p.built();
  assert.deepEqual([p.values(), p.last("said").slice(1)], [[44, 1, 1], ["a: must be from 0 to 9, got 44", true]]);
  assert.deepEqual(p.e.whole.a, 4, "what there is to take away is the last that built");
  p.e.leave("a"); await p.built();
  assert.deepEqual([p.values(), p.e.canUndo, p.last("said").slice(1)], [[1, 1, 1], false, ["a: must be from 0 to 9, got 44", false]], "not the 4 on the way");
  assert.equal(JSON.parse(p.last("show")[1]).a, 1, "and so does the banner");
});

test("what is typed next stays when the value before it goes", async () => {
  for (const order of ["left first", "entered first"]) {
    const p = await opened({ hold: true });
    p.e.enter("a"); p.type("a", 44);
    if (order === "left first") { p.e.leave("a"); p.e.enter("b"); } else { p.e.enter("b"); p.e.leave("a"); }
    p.type("b", 7); await p.built();
    assert.deepEqual(p.values(), [1, 7, 1], order);
    p.e.leave("b"); await p.built();
    assert.deepEqual(p.values(), [1, 7, 1]);
    p.e.undo(); await p.built(); assert.deepEqual([p.values(), p.e.canUndo], [[1, 1, 1], false]);
  }
});

test("a pick makes room for itself, though other changes came after it", async () => {
  const p = await opened({ hold: true });
  p.e.change((c) => { c.off = true; }); await p.built(); p.later();
  p.set("b", 5, { picked: "b" }); p.set("c", 2); await p.built();
  assert.deepEqual([p.values(), p.e.config.off, p.last("said")[1]], [[1, 5, 2], undefined, "off went, to make room"]);
  p.e.undo(); p.e.undo(); await p.built(); assert.deepEqual([p.values(), p.e.config.off], [[1, 1, 1], true]);
});

test("a pick that cannot be loses nothing but itself", async () => {
  const p = await opened({ hold: true });
  p.set("a", 12, { picked: "a" }); p.set("b", 2); p.set("c", 3); await p.built();
  assert.deepEqual(p.values(), [1, 2, 3]);
  p.e.undo(); p.e.undo(); await p.built(); assert.deepEqual([p.values(), p.e.canUndo], [[1, 1, 1], false]);
});

test("a change while one is built is not lost, nor is an undo", async () => {
  const p = await opened({ hold: true });
  p.set("a", 2); p.set("b", 2); await p.built(1); p.set("c", 2); await p.built();
  assert.equal(p.last("kept")[1], JSON.stringify({ ...START, a: 2, b: 2, c: 2 }));
  p.later(); p.set("a", 3); p.e.undo(); await p.built();
  assert.deepEqual([p.values(), JSON.parse(p.last("show")[1]).a], [[2, 2, 2], 2]);
});

test("a stranger's config is shown, and one's own stays until it is changed", async () => {
  const theirs = { ...START, a: 8 };
  let p = page(); p.e.open({ ...START, b: 4 }); p.e.open(theirs, { visiting: true }); await p.built();
  assert.deepEqual([p.values(), p.last("kept"), p.last("show")[2]], [[8, 1, 1], undefined, "start"], "one's own is not even shown before it");
  p.e.undo(); await p.built(); assert.deepEqual([p.values(), JSON.parse(p.last("kept")[1]).b], [[1, 4, 1], 4]);

  p = page(); p.e.open(START); p.e.open(START, { visiting: true }); await p.built();
  assert.equal(p.last("show")[1], JSON.stringify(START), "the same as one's own is shown too");

  p = page(); p.e.open({ ...START, b: 4 }); p.e.open({ ...START, a: 99 }, { visiting: true }); await p.built();
  assert.deepEqual([p.values(), p.last("show")[1]], [[1, 4, 1], JSON.stringify({ ...START, b: 4 })], "one that cannot be leaves one's own");
});

test("a kept config that builds no more gives way to the start", async () => {
  const p = page(); p.e.open({ ...START, a: 77 }); await p.built();
  assert.deepEqual([p.values(), p.last("show")[1]], [[1, 1, 1], JSON.stringify(START)]);
});

test("a field left with what is no value has nothing of what was typed", async () => {
  for (const hold of [false, true]) {
    const p = await opened({ hold });
    p.set("b", 2); await p.built(); p.later();
    p.e.enter("a"); p.type("a", 5); await p.built(hold ? 0 : 1); p.set("c", 3, { typed: false });
    p.type("a", 6); p.e.leave("a", { wrong: true }); await p.built();
    assert.deepEqual(p.values(), [5, 2, 3], "but what came before another change stands");
    p.e.enter("a"); p.type("a", 7); await p.built(hold ? 1 : 0); p.e.leave("a", { wrong: true }); await p.built();
    assert.deepEqual(p.values(), [5, 2, 3]);
    p.e.undo(); p.e.undo(); await p.built(); assert.deepEqual(p.values(), [1, 2, 1]);
  }
});

test("of changes built together only the one that cannot be goes", async () => {
  const p = await opened({ hold: true });
  p.set("a", 2); p.e.change((c) => { c.off = true; }, { path: "x" }); p.set("c", 3); p.set("b", 5); p.set("text", "new"); await p.built();
  assert.deepEqual([p.e.config, p.last("said")[1]], [{ a: 2, b: 5, c: 3, text: "new" }, "off: not with b"].map((v, i) => (i ? v : { ...v, off: true, b: 1 })));
});

test("a build that was cut short is of no matter", async () => {
  let waiting = [];
  const log = [], e = editor({
    build: (c) => new Promise((done) => waiting.push((skipped) => done(skipped ? { skipped } : { ok: true, of: c }))), hurry: () => waiting.shift()?.(true),
    mend: () => null, start: () => ({ a: 1 }), on: { print() {}, busy() {}, said() {}, show: (_, c) => log.push(c.a), kept() {} },
  });
  const turn = () => new Promise((done) => setImmediate(done));
  e.open({ a: 1 }); e.change((c) => { c.a = 2; }); await turn(); e.change((c) => { c.a = 3; }); await turn();
  waiting.shift()(false); await turn();
  assert.deepEqual([log, waiting.length], [[3], 0]);
});

test("whose a config is goes with it", async () => {
  const p = await opened(), theirs = (a) => ({ ...START, a });
  p.set("b", 4); await p.built();
  p.e.open(theirs(7), { visiting: true }); await p.built(); p.later();
  p.e.open(theirs(8), { visiting: true }); await p.built();
  p.e.undo(); await p.built(); p.e.undo(); p.e.redo(); await p.built();
  assert.deepEqual([p.values(), JSON.parse(p.last("kept")[1]).b], [[7, 1, 1], 4], "going back to a link's is not making it one's own");
  p.later(); p.set("c", 2); await p.built(); assert.equal(p.last("kept")[1], JSON.stringify({ ...theirs(7), c: 2 }));

  const q = await opened({ hold: true });
  q.e.open(theirs(7), { visiting: true }); await q.built(0); q.set("b", 44); await q.built();
  assert.deepEqual([q.values(), JSON.parse(q.last("kept")[1]).a], [[7, 1, 1], 1], "nor is a change that could not be");
});

test("what was built is kept, though the next change was not to be", async () => {
  const p = await opened({ hold: true });
  p.set("a", 8); await p.built(0); p.set("a", 12); await p.built();
  assert.deepEqual([p.values(), JSON.parse(p.last("kept")[1]).a], [[8, 1, 1], 8]);
});

test("undo passes over what never built", async () => {
  const p = await opened();
  p.set("b", 3); await p.built(); p.later();
  p.e.enter("a"); p.type("a", 20); await p.built(); p.later();
  p.e.change(() => structuredClone(START)); p.e.leave("a"); await p.built(); assert.deepEqual(p.values(), [1, 1, 1]);
  p.e.undo(); await p.built();
  assert.deepEqual([p.values(), JSON.parse(p.last("kept")[1]).b, p.last("said")[1]], [[1, 3, 1], 3, ""], "to one's own, and says nothing of what was wrong long ago");
  p.e.undo(); await p.built(); assert.deepEqual([p.values(), p.e.canUndo], [[1, 1, 1], false]);
});

test("a pick makes no room for the fault of another", async () => {
  const p = await opened({ hold: true });
  p.e.change((c) => { c.off = true; }); await p.built(); p.later();
  p.set("a", 38, { picked: "a", apart: true }); p.set("b", 5, { picked: "b", apart: true }); p.set("c", 2, { picked: "c", apart: true }); await p.built();
  assert.deepEqual([p.values(), p.e.config.off], [[1, 5, 2], undefined]);
});

test("whatever is done in whatever order, it comes to rest on what builds, and undo leads back", async () => {
  let seed = 11;
  const random = (n) => Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n), any = (list) => list[random(list.length)];
  for (let run = 0; run < 300; run++) {
    const p = await opened({ hold: true }), done = [];
    const does = {
      set: (key, v) => p.set(key, v, { picked: any([key, null]), apart: random(2) > 0 }), step: (key) => p.step(key, any([-3, 1])), type: (key, v) => { p.e.enter(key); p.type(key, v); }, leave: (key) => p.e.leave(key, { wrong: !random(3) }),
      off: () => p.e.change((c) => { c.off = true; }), undo: () => p.e.undo(), redo: () => p.e.redo(), link: (key, v) => p.e.open({ ...START, [key]: v }, { visiting: true }), wait: () => p.later(), build: () => p.built(random(3)),
    };
    for (let i = random(12) + 3; i--;) {
      const what = any(["set", "set", "step", "type", "type", "leave", "off", "undo", "redo", "link", "wait", "build", "build"]), args = [any(["a", "b", "c"]), random(14)];
      done.push([what, ...args].join(" "));
      await does[what](...args);
    }
    for (const key of ["a", "b", "c"]) p.e.leave(key);
    await p.built();
    const { config } = p.e, now = JSON.stringify(config);
    assert.ok(p.values().every((v) => v >= 0 && v <= 9) && !(config.off && config.b === 5), `${done} → ${now}`);
    assert.equal(p.last("show")[1], now, String(done));
    for (let i = 0; p.e.canUndo; i++) { assert.ok(i < 30, String(done)); p.e.undo(); await p.built(); }
    assert.deepEqual(p.e.config, START, String(done));
  }
});
