// The site: a build runs without Node but for one module, and the worker made of
// it answers as it says, with the banners that Node builds.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { DEFAULTS } from "../src/config.mjs";
import { BUNDLED_FONTS, packagePath } from "../src/fonts.mjs";
import { buildBanner } from "../src/index.mjs";
import { importsOf } from "../src/load.mjs";

const dir = mkdtempSync(join(tmpdir(), "ascii-banner site-"));
const run = (...args) => spawnSync(process.execPath, args.map((a, i) => (i ? a : packagePath(a))), { cwd: dir, encoding: "utf8" });
const PLATFORM = packagePath("src/platform.mjs");
const OUT = "out"; // the site, in `dir`

let worker, fetched = [], waiting = [];
/** The next `n` messages of the worker, but for what it fetches. */
const answers = (n) => Promise.all(Array.from({ length: n }, () => new Promise((done) => waiting.push(done))));
const ask = async (message) => {
  worker.postMessage(message);
  return (await answers(1))[0];
};
/** What the worker fetches while it answers. */
const fetchedBy = async (message) => {
  fetched = [];
  const answer = await ask(message);
  return [answer, fetched.sort()];
};

before(async () => {
  const { status, stderr } = run("tools/site.mjs", "--out", OUT);
  assert.equal(status, 0, stderr);
  worker = new Worker(new URL("./web-worker.mjs", import.meta.url), { workerData: pathToFileURL(join(dir, OUT, "worker.mjs")).href });
  worker.on("message", (m) => (m.fetched ? fetched.push(m.fetched.split(`/${OUT}/`)[1]) : waiting.shift()(m)));
  worker.on("error", (e) => { throw e; });
  assert.deepEqual(await answers(1), [{ ready: true }]);
});
after(async () => {
  await worker?.terminate();
  rmSync(dir, { recursive: true, force: true });
});

test("a build asks nothing of Node but through src/platform.mjs", () => {
  const modules = [...importsOf(packagePath("src/index.mjs")), packagePath("src/presets.mjs")].filter((path) => path !== PLATFORM);
  assert.ok(modules.length > 80);
  for (const path of modules) {
    const text = readFileSync(path, "utf8"), name = relative(packagePath("src"), path);
    assert.deepEqual([...text.matchAll(/\b(?:from|import)\s*\(?\s*["']([\w@][^"'\s]*)["']/g)].map(([, to]) => to), [], name);
    const code = text.replace(/^\s*(\/\/|\/?\*).*$|\s\/\/ .*$/gm, "");
    assert.doesNotMatch(code, /\b(?:process|Buffer|require|global)\b\s*[.([]/, name);
  }
});

test("the browser's platform has every export of Node's", async () => {
  const [node, browser] = await Promise.all([import("../src/platform.mjs"), import("../site/platform.mjs")]);
  for (const name of Object.keys(node)) assert.equal(typeof browser[name], "function", name);
});

test("the paths of the browser's platform stay within the site", async () => {
  const { cwd, fileURLToPath: pathOf, isAbsolute, resolve } = await import("../site/platform.mjs");
  assert.equal(pathOf(new URL("../fonts/a b.flf", new URL("../src/x.mjs", import.meta.url))), "/fonts/a b.flf");
  assert.ok(isAbsolute(cwd()) && !isAbsolute("fonts/x.flf") && !isAbsolute("./x.flf"));
  for (const [path, to] of [["./my.flf", "/my.flf"], ["fonts/../x.flf", "/x.flf"], ["../../x.flf", "/x.flf"], ["https://example.com/x.flf", "/https:/example.com/x.flf"]])
    assert.equal(resolve(cwd(), path), to);
});

test("npm run site: the folder holds all its modules import, --check tells an old one", () => {
  const out = join(dir, OUT);
  const modules = [...importsOf(join(out, "worker.mjs"))];
  for (const path of modules) assert.ok(existsSync(path), path);
  assert.ok(!modules.some((path) => /[/\\]src[/\\](dev[/\\]|load|scaffold)/.test(path)));
  assert.equal(readFileSync(join(out, "src", "platform.mjs"), "utf8"), readFileSync(packagePath("site/platform.mjs"), "utf8"));
  assert.ok(!existsSync(join(out, "platform.mjs")));
  for (const { file, notice } of Object.values(BUNDLED_FONTS)) for (const path of [file, notice]) assert.ok(existsSync(join(out, path)), path);

  assert.equal(run("tools/site.mjs", "--out", OUT, "--check").status, 0);
  const notes = join(out, "fonts", "NOTICE.md"), text = readFileSync(notes);
  writeFileSync(notes, "");
  const { status, stderr } = run("tools/site.mjs", "--out", OUT, "--check");
  writeFileSync(notes, text);
  assert.equal(status, 1);
  assert.ok(stderr.includes(`out of date: ${join(OUT, "fonts", "NOTICE.md")}`), stderr);
});

test("a font is fetched when a banner is drawn in it, and once", async () => {
  const id = 0, still = { field: { preset: "none" } };
  const [first, files] = await fetchedBy({ id, config: { taglines: ["Hi"], ...still } });
  assert.ok(first.ok, first.error);
  assert.deepEqual(files, ["fonts/ansi-shadow.flf", "fonts/glyphs.txt", "fonts/jetbrains-mono.woff2", "fonts/letters/glyphs.txt"]);
  for (const [config, more] of [
    [{ taglines: ["Ho"] }, []],
    [{ taglines: ["Hi", { text: "Hi", font: "sans" }] }, ["fonts/outline/sans.ttf"]],
    [{ taglines: ["Hi"], tagline: { font: "sans" } }, []],
    [{ taglines: ["Привет"], tagline: { font: "plain" } }, ["fonts/letters/cyrillic.woff2"]],
    // Drawn by the reveal, not written in a line: known only once the build asks for them.
    [{ taglines: ["Hi"], reveal: { pool: "α → ω" } }, ["fonts/letters/greek.woff2", "fonts/letters/symbols.woff2"]],
    [{ taglines: ["Привет, αω"], tagline: { font: "plain" } }, []],
  ]) {
    const [answer, now] = await fetchedBy({ id, config: { ...still, ...config } });
    assert.ok(answer.ok, answer.error);
    assert.deepEqual(now, more, JSON.stringify(config));
  }
});

test("the worker builds what Node builds", async () => {
  const configs = {
    defaults: {},
    cyrillic: { taglines: ["Привет, мир"], tagline: { font: "plain" }, palette: "ember" },
    depth: { taglines: ["3D"], tagline: { font: "poster", depth: { size: 3 } }, field: { preset: "stars" } },
    inside: { taglines: ["Hot"], tagline: { font: "sans", field: { preset: "fire" } }, field: { preset: "none" } },
    exit: { taglines: ["one", "two"], reveal: { preset: "infall", exit: { preset: "wind" } }, field: { preset: "blackhole" } },
  };
  for (const [id, config] of Object.entries(configs)) {
    const { svg, stats, warnings } = await buildBanner(config), answer = await ask({ id, config });
    assert.ok(answer.ok, `${id}: ${answer.error}`);
    assert.equal(answer.id, id);
    assert.ok(answer.svg === svg, id);
    assert.ok(answer.stats.gzipBytes > 1000 && answer.stats.gzipBytes < stats.rawBytes, `${id}: ${answer.stats.gzipBytes}`);
    const own = { gzipBytes: 0, buildMs: 0 };
    assert.deepEqual({ ...answer.stats, ...own }, { ...stats, ...own });
    assert.deepEqual(answer.warnings, warnings);
  }
});

test("the presets are those of the CLI, and the fonts with what they are set in", async () => {
  const { id, ok, presets: { fonts, defaults, ...presets } } = await ask({ id: 7, ask: "presets" });
  assert.deepEqual([id, ok], [7, true]);
  assert.deepEqual(presets, JSON.parse(run("bin/ascii-banner.mjs", "presets", "--json").stdout));
  assert.deepEqual(defaults, DEFAULTS);
  assert.deepEqual(Object.keys(fonts), Object.keys(BUNDLED_FONTS));
  assert.deepEqual(fonts.standard, { kind: "figlet", rows: null, ink: null, shadow: null, layout: "header" });
  assert.deepEqual(fonts.marquee, { kind: "outline", rows: 6, ink: "blocks", shadow: "line", layout: null });
  assert.deepEqual(fonts.plain, { kind: "plain", rows: null, ink: null, shadow: null, layout: null });
});

test("what goes wrong is told, and the next one is built", async () => {
  const still = { taglines: ["Hi"], field: { preset: "none" } };
  for (const [message, error] of [
    [{ config: { field: { preset: "honeycom" } } }, /^field\.preset: must be one of .*did you mean "honeycomb"\?$/],
    [{ config: null }, /expected an object/],
    [{ config: { field: { fontSize: 4, rowPitch: 5, fps: 30, loopSeconds: 60 } } }, /^1800 frames of 17616 cells are too many: /],
    [{ ask: "fonts" }, /knows no ask "fonts"/],
    [{ config: { ...still, tagline: { font: "./my.flf" } } }, /^tagline\.font: cannot read \/my\.flf \(this site has no such file\)$/],
    [{ config: { ...still, tagline: { font: "offline.flf" } } }, /^tagline\.font: cannot read \/offline\.flf \(no connection: fetch failed\)$/],
    [{ config: { ...still, cards: [{ user: "somebody" }] } }, /^data: cannot read \/\S+ \(this site has no such file\)/],
  ]) {
    const answer = await ask({ id: 1, ...message });
    assert.deepEqual(Object.keys(answer), ["id", "ok", "error"]);
    assert.equal(answer.ok, false);
    assert.match(answer.error, error);
  }
  assert.ok((await ask({ id: 2, config: still })).ok);
  const [, files] = await fetchedBy({ id: 3, config: { ...still, tagline: { font: "//example.com/my.flf" } } });
  assert.deepEqual(files, ["/example.com/my.flf"], "asked of the site, not of the host");
});

test("a file that could not be had is tried again for the next banner", async () => {
  const config = { taglines: ["Hi"], tagline: { font: "slab" }, field: { preset: "none" } };
  const path = join(dir, OUT, BUNDLED_FONTS.slab.file);
  renameSync(path, `${path}-`);
  assert.equal((await ask({ id: 1, config })).ok, false);
  renameSync(`${path}-`, path);
  assert.ok((await ask({ id: 2, config })).ok);
});

test("requests are answered one at a time, in order", async () => {
  const slow = { taglines: ["one", "two"], reveal: { exit: { preset: "wind" } } }, quick = { taglines: ["Hi"], field: { preset: "none" } };
  const messages = [{ id: "a", config: slow }, { id: "b", config: { nope: 1 } }, { id: "c", ask: "presets" }, { id: "d", config: { ...quick, tagline: { font: "neon" } } }, { id: "e", config: quick }];
  for (const message of messages) worker.postMessage(message);
  const got = await answers(messages.length);
  assert.deepEqual(got.map(({ id, ok }) => [id, ok]), [["a", true], ["b", false], ["c", true], ["d", true], ["e", true]]);
});
