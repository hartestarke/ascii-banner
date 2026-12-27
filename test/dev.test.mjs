// The live preview: what its server answers and to whom, and that a change of
// anything the banner is made of brings a new one.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { get } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { dev } from "../src/dev/server.mjs";
import { packagePath } from "../src/fonts.mjs";

const root = mkdtempSync(join(tmpdir(), "ascii-banner-dev-"));
const open = [];
after(async () => {
  await Promise.all(open.map((s) => s.close()));
  rmSync(root, { recursive: true, force: true });
});

const QUICK = 'field: { preset: "stars", fps: 1, loopSeconds: 2, stillAt: 1 }, reveal: { preset: "wipe", seconds: 0.5, hold: 1.5, exit: { preset: "erase", seconds: 0.5 } }';
const WAIT_MS = 20_000; // a loaded machine; a build takes about 0.3 s

/** A config of its own in a folder of its own, served; next(test) = the first state of the page from now on that passes. */
async function serve(name, files) {
  const dir = join(root, name);
  mkdirSync(dir);
  const write = (file, text) => writeFileSync(join(dir, file), text);
  for (const [file, text] of Object.entries(files)) write(file, text);
  const said = [];
  const server = await dev({ configPath: join(dir, "banner.config.mjs"), port: 0, say: (line) => said.push(line) });
  open.push(server);
  const states = [], waiting = new Set();
  get(`${server.url}events`, (res) => {
    let rest = "";
    res.setEncoding("utf8").on("data", (part) => {
      const events = (rest + part).split("\n\n");
      rest = events.pop();
      for (const e of events) if (e.startsWith("data: ")) states.push(JSON.parse(e.slice(6)));
      for (const look of waiting) look();
    }).on("error", () => {});
  });
  const next = (ok, from = states.length) => new Promise((done, fail) => {
    const timer = setTimeout(() => { waiting.delete(look); fail(new Error(`no such state; the last: ${JSON.stringify(states.at(-1))?.slice(0, 600)}`)); }, WAIT_MS);
    const look = () => {
      const found = states.slice(from).find(ok);
      if (!found) return;
      clearTimeout(timer);
      waiting.delete(look);
      done(found);
    };
    waiting.add(look);
    look();
  });
  return { dir, write, said, server, next, first: await next((s) => !s.building, 0) };
}
const built = (s) => !s.building && !s.error;
const failed = (s) => !s.building && s.error;
/** A request with any path, as it is, Host and method: status, headers and body. */
const ask = (url, options = {}) => new Promise((done, fail) => {
  get(url, options, (res) => {
    let body = "";
    res.setEncoding("utf8").on("data", (part) => { body += part; }).on("end", () => done({ status: res.statusCode, headers: res.headers, body }));
  }).on("error", fail).end();
});

test("the page, the banner and when things happen in it", async () => {
  const { server, first, said } = await serve("page", { "banner.config.mjs": `export default { taglines: ["one", ["two", "lines"]], accent: "#16993f", ${QUICK} }` });
  assert.match(server.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
  assert.equal(first.config, "banner.config.mjs");
  assert.equal(first.banner.accent, "#16993f");
  assert.deepEqual(first.banner.film, {
    lines: [{ text: "one", from: 0, shown: 0.5, leaves: 1.5, to: 2 }, { text: "two / lines", from: 2, shown: 2.5, leaves: 3.5, to: 4 }],
    field: { name: "stars", seconds: 2, fps: 1 },
  });
  const page = await ask(server.url), svg = await ask(server.url, { path: "/banner.svg?1" });
  assert.match(page.body, /^<!doctype html>/);
  assert.doesNotMatch(page.body, /__\w+__/);
  assert.match(svg.body, /^<svg /);
  assert.match(svg.headers["content-type"], /^image\/svg\+xml/);
  assert.match(said[1], /built in/);
});

test("it answers its own page alone", async () => {
  const { server } = await serve("guard", { "banner.config.mjs": `export default { taglines: ["one"], ${QUICK} }` });
  const { port } = new URL(server.url);
  const status = async (options) => (await ask(server.url, options)).status;
  for (const host of [`127.0.0.1:${port}`, `localhost:${port}`, `LOCALHOST:${port}`]) assert.equal(await status({ headers: { host } }), 200, host);
  for (const host of ["evil.example", `evil.example:${port}`, `127.0.0.1.evil.example:${port}`, `192.168.1.5:${port}`]) assert.equal(await status({ headers: { host } }), 403, host);
  for (const path of ["/banner.config.mjs", "/../banner.config.mjs", "/%2e%2e/banner.config.mjs", "/constructor", "/__proto__", "//etc/passwd"]) assert.equal(await status({ path }), 404, path);
  for (const method of ["POST", "PUT", "DELETE", "OPTIONS"]) assert.equal(await status({ method }), 405, method);
  assert.equal(await status({ method: "HEAD" }), 200);
  assert.equal(await status({ method: "HEAD", path: "/events" }), 200);
  const page = await ask(server.url), svg = await ask(server.url, { path: "/banner.svg" });
  for (const { headers } of [page, svg]) {
    assert.match(headers["content-security-policy"], /^default-src 'none'/);
    assert.equal(headers["cross-origin-resource-policy"], "same-origin");
    assert.equal(headers["access-control-allow-origin"], undefined);
  }
  assert.doesNotMatch(svg.headers["content-security-policy"], /script-src/);
  const nonce = /nonce-([^']+)/.exec(page.headers["content-security-policy"])[1];
  assert.ok(page.body.includes(`nonce="${nonce}"`));
  assert.ok(!(await ask(server.url)).body.includes(nonce), "a new one each time");
});

test("a save brings a new banner, a broken one its error over the last banner, with the place of it", async () => {
  const { write, next, first, server } = await serve("save", { "banner.config.mjs": `export default { taglines: ["one"], ${QUICK} }` });
  const save = (text, ok) => { const state = next(ok); write("banner.config.mjs", text); return state; };
  const second = await save(`export default { taglines: ["two"], ${QUICK} }`, built);
  assert.notEqual(second.banner.id, first.banner.id);
  const same = await save(`export default { taglines: ["two"], ${QUICK} } // the same`, built);
  assert.equal(same.banner.id, second.banner.id);
  const typo = await save(`export default {\n  taglines: ["two" }`, failed);
  assert.match(typo.error.message, /Unexpected token '}'\n {2}banner\.config\.mjs:2\n/);
  const lost = await save(`import x from "./nope.mjs"; export default { taglines: ["two"] }`, failed);
  assert.match(lost.error.message, /Cannot find module '[^']*nope\.mjs' imported from \S*banner\.config\.mjs$/, "without a place in the tool");
  assert.equal(typo.banner.id, second.banner.id);
  assert.match((await ask(server.url, { path: "/banner.svg" })).body, /aria-label="two"/);
  assert.match((await save(`export default { tagline: ["two"] }`, failed)).error.message, /^tagline: expected an object/);
  assert.equal((await save(`export default { taglines: ["two"], ${QUICK} }`, built)).error, null);
});

test("so does a change of a plugin, a font or the snapshot of the cards", async () => {
  const plugin = (glyph) => `export default { name: "mine", fields: { flat: { defaults: {}, ramp: "${glyph}", bands: 1, make: () => () => 1 } } };`;
  const { dir, write, next, first } = await serve("used", {
    "banner.config.mjs": `import mine from "./lib/mine.mjs"; export default { plugins: [mine], data: "cards.json", cards: [{ user: "ada" }], taglines: ["one"], tagline: { font: "./my.flf" }, ${QUICK.replace("stars", "flat")} }`,
  });
  assert.match(first.error.message, /Cannot find module/);
  mkdirSync(join(dir, "lib"));
  let state = next(failed);
  write("lib/mine.mjs", plugin("o"));
  assert.match((await state).error.message, /cards\.json|my\.flf/);
  state = next(failed);
  copyFileSync(packagePath("fonts/figlet/small.flf"), join(dir, "my.flf"));
  copyFileSync(fileURLToPath(new URL("../docs/examples/cards.json", import.meta.url)), join(dir, "cards.json"));
  assert.match((await state).error.message, /ada/); // read, and not hers
  state = next(built);
  write("banner.config.mjs", `import mine from "./lib/mine.mjs"; export default { plugins: [mine], taglines: ["one"], tagline: { font: "./my.flf" }, ${QUICK.replace("stars", "flat")} }`);
  const { banner } = await state;
  state = next((s) => built(s) && s.banner.id !== banner.id);
  write("lib/mine.mjs", plugin("x"));
  const other = (await state).banner;
  state = next((s) => built(s) && s.banner.id !== other.id);
  copyFileSync(packagePath("fonts/figlet/slant.flf"), join(dir, "my.flf"));
  await state;
});

test("what an author of a plugin did wrong comes with the line of theirs", async () => {
  const { first } = await serve("oops", {
    "banner.config.mjs": `const make = () => { throw new Error("oops"); };\nexport default { plugins: [{ name: "mine", fields: { bad: { defaults: {}, ramp: ". o", bands: 1, make } } }], field: { preset: "bad" } };`,
  });
  assert.equal(first.error.message, 'plugin "mine", field preset "bad": make() threw: oops');
  assert.match(first.error.stack, /^Error: oops\n\s+at .*banner\.config\.mjs:1:\d+\)?$/);
});

test("what a config prints does not get into the banner, and nothing it starts keeps a build from ending", async () => {
  const left = join(root, "left.pid");
  const leaves = `import { spawn } from "node:child_process"; import { writeFileSync } from "node:fs";
    const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 30000)"], { stdio: "inherit", detached: true }); child.unref(); writeFileSync(${JSON.stringify(left)}, String(child.pid));`;
  const { first } = await serve("noise", { "banner.config.mjs": `${leaves} process.stdout.write("noise"); process.on("exit", () => console.log("bye")); setInterval(() => {}, 1000);\nexport default { taglines: ["one"], ${QUICK} }` });
  process.kill(+readFileSync(left, "utf8")); // it holds the output of these tests open
  assert.equal(first.error, null);
});

test("a file that cannot be looked at is waited for", { skip: process.platform === "win32" && "links take rights there" }, async () => {
  const { dir, write, next, first } = await serve("circle", { "banner.config.mjs": `import x from "./p.mjs"; export default { taglines: [x], ${QUICK} }`, "p.mjs": `export default "one";` });
  assert.equal(first.error, null);
  let state = next(failed);
  rmSync(join(dir, "p.mjs"));
  symlinkSync("p.mjs", join(dir, "p.mjs"));
  await state;
  state = next(built);
  rmSync(join(dir, "p.mjs"));
  write("p.mjs", `export default "two";`);
  await state;
});

test("a build that never ends goes with the preview", { skip: process.platform === "win32" && "no signals there" }, async () => {
  const dir = mkdtempSync(join(root, "loop-")), pid = join(dir, "pid"), config = join(dir, "banner.config.mjs");
  writeFileSync(config, `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(pid)}, String(process.pid)); for (;;);`);
  const cli = spawn(process.execPath, [packagePath("bin/ascii-banner.mjs"), "dev", "--config", config, "--port", "0"], { stdio: "ignore" });
  const until = async (ok) => { for (const end = Date.now() + WAIT_MS; !ok();) { assert.ok(Date.now() < end); await new Promise((done) => { setTimeout(done, 50); }); } };
  const read = () => { try { return +readFileSync(pid, "utf8"); } catch { return 0; } };
  await until(read);
  cli.kill("SIGTERM");
  await until(() => { try { process.kill(read(), 0); return false; } catch { return true; } });
});

test("addresses of this machine are its own, all others are not", async () => {
  const { dir } = await serve("hosts", { "banner.config.mjs": `export default { taglines: ["one"], ${QUICK} }` });
  const told = async (host) => { const said = []; open.push(await dev({ configPath: join(dir, "banner.config.mjs"), port: 0, host, say: (line) => said.push(line) })); return said.some((line) => /anyone who can reach/.test(line)); };
  assert.equal(await told("LOCALHOST"), false);
  assert.equal(await told("0.0.0.0"), true);
});

test("a port that is taken is said, or passed over when nobody asked for it", async () => {
  const { server, dir } = await serve("port", { "banner.config.mjs": `export default { taglines: ["one"], ${QUICK} }` });
  const configPath = join(dir, "banner.config.mjs"), port = +new URL(server.url).port;
  await assert.rejects(dev({ configPath, port, say() {} }), /cannot listen on 127\.0\.0\.1:\d+: the port is taken/);
  await assert.rejects(dev({ configPath, port: 0, host: "203.0.113.7", say() {} }), /this machine has no such address/);
  const two = await Promise.all([dev({ configPath, say() {} }), dev({ configPath, say() {} })]);
  open.push(...two);
  assert.notEqual(two[0].url, two[1].url);
});

test("the command says what is wrong with its flags", () => {
  const cli = (...args) => spawnSync(process.execPath, [packagePath("bin/ascii-banner.mjs"), "dev", ...args], { encoding: "utf8", timeout: WAIT_MS });
  assert.match(cli("--port", "http").stderr, /--port must be a whole number from 0 to 65535, got "http"/);
  assert.match(cli("--port", "70000").stderr, /--port must be/);
  assert.match(cli("extra").stderr, /dev takes no positional arguments/);
});
