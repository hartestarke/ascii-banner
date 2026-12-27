// The live preview: a page that shows the banner of a config and changes with
// it. It answers three paths and nothing else: / (page.html), /banner.svg (the
// last banner that built) and /events (what the page needs to know, as
// server-sent events). It writes no files.
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { isIP } from "node:net";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { ConfigError } from "../checks.mjs";
import { BUNDLED_FONT } from "../config.mjs";

const HOST = "127.0.0.1", PORT = 4880;
const POLL_MS = 100; // how often the files of the config are looked at; a save counts once it has been still for this long
const BUILD_MS = 60_000; // a build that takes longer is stopped: a plugin may loop for ever
const PING_MS = 25_000; // proxies and sleeping laptops drop a silent connection
const CHILD = fileURLToPath(new URL("build-child.mjs", import.meta.url));
const PAGE = fileURLToPath(new URL("page.html", import.meta.url));

const ALWAYS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin", "Referrer-Policy": "no-referrer" };
const SVG_POLICY = "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:; frame-ancestors 'self'";
const pagePolicy = (nonce) => `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; font-src data:; img-src data:; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;

/** Runs one build in a process of its own → { result: a promise of what build-child.mjs sends, stop() }. */
function startBuild(configPath, dataPath) {
  // What a config prints goes to the terminal as an error does: the result has a channel of its own.
  const child = spawn(process.execPath, [CHILD, configPath, ...(dataPath ? [dataPath] : [])], { stdio: ["ignore", 2, 2, "ipc"], timeout: BUILD_MS, killSignal: "SIGKILL" });
  const stop = () => child.kill("SIGKILL");
  process.on("exit", stop); // or a build that never ends outlives the preview
  const result = new Promise((done) => {
    const failed = (error) => done({ ok: false, error, stack: null, files: [] });
    let end = null;
    const lost = () => {
      if (end && !child.connected) failed(end.signal ? `the build was stopped after ${BUILD_MS / 1000} s; does something in the config or a plugin never end?` : `the build ended early (exit code ${end.code})`);
    };
    child.on("error", (e) => {
      process.off("exit", stop);
      failed(`cannot start a build: ${e.message}`);
    });
    child.on("message", done);
    child.on("disconnect", lost); // after the last message, which may come later than the exit
    child.on("exit", (code, signal) => {
      process.off("exit", stop);
      end = { code, signal };
      lost();
    });
  });
  return { result, stop };
}

/** What there is to see of a file from outside; null = there is none. One that cannot be looked at (no rights, links in a circle, Windows putting another in its place) differs by why. */
function look(path) {
  try {
    const s = statSync(path, { throwIfNoEntry: false });
    return s ? { mtime: s.mtimeMs, size: s.size } : null;
  } catch (e) {
    return { mtime: 0, size: e.code };
  }
}
/** Changes whenever the file does; "" = there is none. */
const mark = (path) => {
  const s = look(path);
  return s ? `${s.mtime} ${s.size}` : "";
};

/**
 * Builds the config now and after every change of a file it uses, one build at a time: a
 * change stops the build it makes stale. onStart() and onResult(result, ms) follow it.
 */
function keepBuilding({ configPath, dataPath, onStart, onResult }) {
  let marks = new Map([[configPath, ""]]); // file → what mark() said when the last build began
  let current = null, last = null; // the build under way; the marks at the last look, while they differ from those of the build
  const lookAll = () => new Map([...marks.keys()].map((path) => [path, mark(path)]));
  const same = (a, b) => [...a].every(([path, m]) => b.get(path) === m);

  async function build(now) {
    current?.stop();
    marks = now;
    last = null;
    const mine = (current = startBuild(configPath, dataPath)), from = Date.now();
    onStart();
    const result = await mine.result;
    if (current !== mine) return;
    current = null;
    // A file seen for the first time has no mark from before the build: one written since then counts as changed.
    const known = (path) => marks.get(path) ?? (look(path)?.mtime > from ? "changed" : mark(path));
    // After a failure the files of the build before it still count: the broken one may not have got that far.
    marks = new Map([configPath, ...(result.ok ? [] : marks.keys()), ...result.files].map((path) => [path, known(path)]));
    onResult(result, Date.now() - from);
  }
  const timer = setInterval(() => {
    const now = lookAll();
    if (same(marks, now)) last = null;
    else if (last && same(last, now)) build(now);
    else last = now;
  }, POLL_MS);
  build(lookAll());
  return () => {
    clearInterval(timer);
    const stale = current;
    current = null;
    stale?.stop();
  };
}

/** The name in a Host header or of --host, as they compare: no port, no brackets of an IPv6 address. */
const bareHost = (name) => name.toLowerCase().replace(/^\[(.*)\](:\d+)?$/, "$1").replace(/^([^:]*):\d+$/, "$1");
const isLoopback = (name) => name === "localhost" || name === "::1" || (isIP(name) === 4 && name.startsWith("127."));

const clock = () => new Date().toTimeString().slice(0, 8);

/**
 * Serves the preview of the config at `configPath` (absolute). `port` = undefined takes PORT, or any free one if that is
 * taken. `say` gets what goes to the terminal. Resolves once it listens → { url, close() }.
 */
export async function dev({ configPath, dataPath, port, host = HOST, say = (line) => console.log(line) }) {
  const pages = new Set(); // the open /events
  let svg = null;
  let state = { config: basename(configPath), building: true, banner: null, error: null };
  const event = () => `data: ${JSON.stringify(state)}\n\n`;
  const tell = (change) => {
    state = { ...state, ...change };
    for (const page of pages) page.write(event());
  };

  const page = readFileSync(PAGE, "utf8").replaceAll("__FONT__", readFileSync(BUNDLED_FONT).toString("base64"));
  // A name of its own can be pointed at this machine by any website; an address cannot.
  const own = bareHost(host), local = isLoopback(own);
  const known = (header = "") => {
    const name = bareHost(header);
    return isLoopback(name) || name === own || (!local && isIP(name) > 0);
  };
  const answer = {
    "/"(res) {
      const nonce = randomBytes(16).toString("base64");
      res.writeHead(200, { ...ALWAYS, "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": pagePolicy(nonce) });
      res.end(page.replaceAll("__NONCE__", nonce));
    },
    "/banner.svg"(res) {
      if (svg === null) return refuse(res, 404, "nothing has built yet");
      res.writeHead(200, { ...ALWAYS, "Content-Type": "image/svg+xml; charset=utf-8", "Content-Security-Policy": SVG_POLICY });
      res.end(svg);
    },
    "/events"(res, req) {
      res.writeHead(200, { ...ALWAYS, "Content-Type": "text/event-stream; charset=utf-8" });
      if (req.method === "HEAD") return res.end();
      res.write(event());
      pages.add(res);
      res.on("close", () => pages.delete(res));
    },
  };
  const refuse = (res, code, why) => res.writeHead(code, { ...ALWAYS, "Content-Type": "text/plain; charset=utf-8" }).end(`${why}\n`);
  const server = createServer((req, res) => {
    if (!known(req.headers.host)) return refuse(res, 403, "open the preview by the address it was started with");
    if (req.method !== "GET" && req.method !== "HEAD") return refuse(res, 405, "GET and HEAD only");
    const path = req.url.split("?")[0];
    if (!Object.hasOwn(answer, path)) return refuse(res, 404, "not found");
    answer[path](res, req);
  });

  const listen = (at) => new Promise((done, fail) => {
    server.once("error", fail);
    server.listen(at, own, () => done(server.off("error", fail)));
  });
  try {
    await listen(port ?? PORT).catch((e) => {
      if (e.code !== "EADDRINUSE" || port !== undefined) throw e;
      return listen(0);
    });
  } catch (e) {
    const why = { EADDRINUSE: "the port is taken; pass another as --port", EACCES: "the system does not allow this port; pass one above 1023 as --port", ENOTFOUND: "no such host", EADDRNOTAVAIL: "this machine has no such address" }[e.code];
    throw new ConfigError(`cannot listen on ${host}:${port ?? PORT}: ${why ?? e.message}`);
  }
  const at = server.address();
  const url = `http://${at.family === "IPv6" ? `[${at.address}]` : at.address}:${at.port}/`;
  say(`${url}  shows ${configPath}; Ctrl+C stops it`);
  if (!local) say("anyone who can reach this address can see the banner, and its errors with the paths and the code they show");

  const stopBuilding = keepBuilding({
    configPath, dataPath,
    onStart: () => tell({ building: true }),
    onResult({ ok, error, stack, svg: built, files, ...banner }, ms) {
      const when = { at: clock(), ms };
      if (ok) {
        svg = built;
        tell({ building: false, error: null, banner: { ...banner, ...when, id: createHash("sha256").update(svg).digest("hex").slice(0, 12) } });
        say(`${when.at}  built in ${(ms / 1000).toFixed(1)} s, ${Math.round(banner.stats.rawBytes / 1024)} KB${banner.warnings.map((w) => `\n          warning: ${w}`).join("")}`);
      } else {
        tell({ building: false, error: { message: error, stack, ...when } });
        say(`${when.at}  ${error.replaceAll("\n", "\n          ")}${stack ? `\n          ${stack.replaceAll("\n", "\n          ")}` : ""}`);
      }
    },
  });
  const ping = setInterval(() => { for (const p of pages) p.write(": still here\n\n"); }, PING_MS);
  return {
    url,
    close() {
      stopBuilding();
      clearInterval(ping);
      for (const p of pages) p.end();
      return new Promise((done) => { server.close(done); server.closeAllConnections(); });
    },
  };
}
