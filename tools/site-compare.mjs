#!/usr/bin/env node
// site-compare: does the site's worker draw what Node draws? A page in a browser
// builds every kind of config there and hands the banners back, and each is
// compared with Node's, byte for byte. For any browser: it needs only be sent to
// the address this prints. See USAGE.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { EXIT_PRESETS } from "../src/exits/index.mjs";
import { FIELD_PRESETS } from "../src/fields/index.mjs";
import { BUNDLED_FONTS, packagePath } from "../src/fonts.mjs";
import { GLYPH_SETS } from "../src/glyphsets.mjs";
import { buildBanner } from "../src/index.mjs";
import { PALETTES } from "../src/palettes.mjs";
import { REVEAL_PRESETS } from "../src/reveals/index.mjs";

const USAGE = `node tools/site-compare.mjs
CHROME=<chrome or chrome-headless-shell binary> node tools/site-compare.mjs

Prints an address to open in the browser to compare with; with CHROME it opens it there.
Ends when the page has built every config, with 1 if a banner is not the one Node builds.`;

const BASE = "/ascii-banner/"; // under a path, as on GitHub Pages
const TYPES = { ".mjs": "text/javascript", ".html": "text/html; charset=utf-8" };
const EXAMPLES = packagePath("docs/examples");
const SHOWN = 24; // characters of a difference

async function configs() {
  const all = {};
  const examples = readdirSync(EXAMPLES).filter((file) => file.endsWith(".config.mjs")).map((file) => join(EXAMPLES, file));
  for (const path of [packagePath("banner.config.mjs"), ...examples]) {
    const { default: config } = await import(pathToFileURL(path).href);
    if (!config.cards?.length && !config.plugins?.length) all[path.slice(packagePath("").length)] = config;
  }
  const each = (kind, presets, config) => { for (const name of Object.keys(presets)) all[`${kind} ${name}`] = config(name); };
  each("field", FIELD_PRESETS, (preset) => ({ taglines: ["Hello"], field: { preset } }));
  each("inside", FIELD_PRESETS, (preset) => ({ taglines: ["Hello"], field: { preset: "none" }, tagline: { font: "sans", field: { preset } } }));
  each("font", BUNDLED_FONTS, (font) => ({ taglines: ["Hello, 42!", "Quick & loud?"], tagline: { font } }));
  each("reveal", REVEAL_PRESETS, (preset) => ({ taglines: ["one", "two\nlines"], reveal: { preset } }));
  each("exit", EXIT_PRESETS, (preset) => ({ taglines: ["one", "two\nlines"], reveal: { exit: { preset } } }));
  each("palette", PALETTES, (palette) => ({ taglines: ["Hello"], palette }));
  each("glyphs", GLYPH_SETS, (ramp) => ({ taglines: ["Hello"], field: { ramp } }));
  all["half cells"] = { taglines: ["Hello"], field: { cells: "half", fontSize: 8, rowPitch: 9.5 } };
  all["shape cells"] = { taglines: ["Hello"], field: { cells: "shape", fontSize: 8, rowPitch: 9.5 } };
  all["cyrillic"] = { taglines: ["Привет, мир", "до встречи"], tagline: { font: "plain" } };
  all["greek, accents, signs"] = { taglines: ["Καλημέρα → señor №1"], tagline: { font: "plain" } };
  all["depth"] = { taglines: ["Hello", "in 3D"], tagline: { depth: { size: 3 } }, reveal: { exit: { preset: "wind" } } };
  all["lines that differ"] = { taglines: [[{ text: "Big", font: "poster", rows: 10, gradient: ["#E62D42", "#2D8CE6"], depth: 2 }, { text: "и помельче", font: "plain" }]], palette: "aurora" };
  all["fire inside"] = { taglines: ["Hello"], tagline: { font: "sans", rows: 10, field: { preset: "fire", colors: ["#B91C1C", "#F97316", "#FACC15"] } } };
  all["no such field"] = { field: { preset: "waevs" } };
  return Object.entries(all);
}

// Runs in the page.
async function run() {
  const worker = new Worker(new URL("./worker.mjs", import.meta.url), { type: "module" });
  const said = () => new Promise((done, fail) => {
    worker.onmessage = ({ data }) => done(data);
    worker.onerror = (e) => fail(new Error(`the worker does not start: ${e.message}`));
  });
  const send = (path, body) => fetch(path, { method: "POST", body: JSON.stringify(body) });
  try {
    const ready = said();
    const all = await (await fetch("./configs.json")).json();
    if (!(await ready).ready) throw new Error("the first word of the worker is not that it is ready");
    for (const [id, [, config]] of all.entries()) {
      const answer = said();
      worker.postMessage({ id, config });
      await send("./result", await answer);
      document.title = `${id + 1} of ${all.length}`;
    }
    await send("./done", {});
  } catch (e) {
    await send("./done", { error: String(e) });
  }
}
const PAGE = `<!doctype html><meta charset="utf-8"><title>…</title><script type="module">(${run})()</script>`;

const nodes = async (config) => {
  try {
    return { ok: true, ...await buildBanner(config) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
};

/** What is not the same in the answers for one config; null if nothing is. gzipBytes and buildMs are each machine's own. */
function difference(theirs, ours) {
  if (theirs.ok !== ours.ok) return `${theirs.ok ? "builds" : `fails: ${theirs.error}`}, in Node it ${ours.ok ? "builds" : `fails: ${ours.error}`}`;
  if (!ours.ok) return theirs.error === ours.error ? null : `says ${JSON.stringify(theirs.error)}, Node ${JSON.stringify(ours.error)}`;
  if (theirs.svg !== ours.svg) {
    const at = [];
    for (let i = 0; i < Math.max(theirs.svg.length, ours.svg.length); i++) if (theirs.svg[i] !== ours.svg[i]) at.push(i);
    const shown = ({ svg }) => JSON.stringify(svg.slice(at[0], at[0] + SHOWN));
    return `${at.length} of ${ours.svg.length} characters differ, the first at ${at[0]}: ${shown(theirs)}, in Node ${shown(ours)}`;
  }
  const rest = ({ stats: { gzipBytes, buildMs, ...stats }, warnings }) => JSON.stringify([stats, warnings]);
  return rest(theirs) === rest(ours) ? null : `${rest(theirs)}, in Node ${rest(ours)}`;
}

if (process.argv.length > 2) {
  console.error(USAGE);
  process.exit(1);
}
const dir = mkdtempSync(join(tmpdir(), "ascii-banner-site-"));
const root = join(dir, "site"), chrome = process.env.CHROME;
const made = spawnSync(process.execPath, [fileURLToPath(new URL("site.mjs", import.meta.url)), "--out", root], { stdio: ["ignore", "ignore", "inherit"] });
const all = await configs(), times = { theirs: 0, ours: 0 };
let browser = null, bad = 0, last = Promise.resolve();

function end(error) {
  if (error) console.error(`site-compare: ${error}`);
  else console.log(`${all.length - bad} of ${all.length} the same; ${(times.theirs / 1000).toFixed(1)} s of building in the browser, ${(times.ours / 1000).toFixed(1)} s in Node`);
  const leave = () => {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10 }); // the browser's processes write there to the last
    process.exit(error || bad ? 1 : 0);
  };
  if (!browser) return leave();
  browser.removeAllListeners("exit").on("exit", leave).kill();
}

async function compare(theirs) {
  const [name, config] = all[theirs.id], ours = await nodes(config), why = difference(theirs, ours);
  if (theirs.ok && ours.ok) {
    times.theirs += theirs.stats.buildMs;
    times.ours += ours.stats.buildMs;
  }
  if (!why) return;
  bad++;
  console.log(`${name}: ${why}`);
}

const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  const answer = (status, body = "", type = "application/octet-stream") => res.writeHead(status, { "content-type": type, "cache-control": "no-store" }).end(body);
  if (!path.startsWith(BASE)) return answer(404);
  const at = path.slice(BASE.length);
  if (req.method === "POST") {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk)).on("end", () => {
      answer(204);
      const body = JSON.parse(Buffer.concat(chunks).toString());
      last = last.then(() => (at === "done" ? end(body.error) : compare(body)));
    });
    return;
  }
  if (at === "") return answer(200, PAGE, TYPES[".html"]);
  if (at === "configs.json") return answer(200, JSON.stringify(all), "application/json");
  try {
    answer(200, readFileSync(join(root, at)), TYPES[extname(at)]);
  } catch {
    answer(404);
  }
});
if (made.status) end("the site cannot be put together");
server.listen(0, "127.0.0.1", () => {
  const address = `http://127.0.0.1:${server.address().port}${BASE}`;
  console.log(`${all.length} configs at ${address}`);
  if (!chrome) return;
  const gone = (why) => { browser = null; end(why); };
  browser = spawn(chrome, ["--headless", "--no-sandbox", `--user-data-dir=${join(dir, "profile")}`, address], { stdio: "ignore" });
  browser.on("error", (e) => gone(`${chrome}: ${e.message}`)).on("exit", () => gone("the browser is gone"));
});
