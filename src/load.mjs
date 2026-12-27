// Reading a config file, for the CLI and the live preview.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ConfigError, isOwn } from "./checks.mjs";

/** The default export of the config at the absolute `path`, and the directory its own paths are relative to. */
export async function loadConfig(path) {
  if (!existsSync(path)) throw new ConfigError(`config not found: ${path}\nrun \`ascii-banner init\` to create one, or pass --config <path>`);
  let mod;
  try {
    mod = await import(pathToFileURL(path).href);
  } catch (e) {
    throw new ConfigError(`cannot load ${path}: ${e?.message ?? e}${placeOf(e, path)}`, { cause: e });
  }
  if (!mod.default || typeof mod.default !== "object") throw new ConfigError(`${path} must \`export default { ... }\``);
  return { config: mod.default, baseDir: dirname(path) };
}

const CODE = /\.[cm]?[jt]s$/;
const RELATIVE = /\b(?:from|import|require)\s*\(?\s*(["'])(\.{1,2}\/[^"'\n]+)\1/g;

/**
 * The file at `path`, those it imports by a relative path that is written out, and so on:
 * absolute paths, missing files among them. Read from the text, nothing runs; what it finds
 * in a comment or a string as well does no harm to those who watch or check the files.
 */
export function importsOf(path) {
  const found = new Set([path]);
  for (const file of found) { // which grows meanwhile
    if (!CODE.test(file)) continue;
    try {
      for (const [, , to] of readFileSync(file, "utf8").matchAll(RELATIVE)) found.add(fileURLToPath(new URL(to, pathToFileURL(file))));
    } catch { /* not there, not to be read, or no path of a file */ }
  }
  return found;
}

/** `path` without links on the way, as Node names the files it runs. */
function real(path) {
  try {
    return realpathSync.native(path);
  } catch {
    return path;
  }
}

const LOCATE_MS = 5000; // for all the files together

/** "\n  file:line" of what went wrong while the config at `path` was imported, and the code there where Node shows it; "" if nothing says. */
function placeOf(e, path) {
  const base = real(dirname(path)), from = (file) => relative(base, real(file)) || file;
  const stack = String(e?.stack ?? "");
  const [, url, line, code] = /^(file:\S+):(\d+)\n([^]*?)\n\n?\w*Error/m.exec(stack) ?? [];
  if (url) return `\n  ${from(fileURLToPath(url))}:${line}\n${code.replace(/^/gm, "    ")}`;
  const [, thrown, at] = stack.split("\n").filter((l) => !isOwn(l)).map((l) => /(file:\S+?):(\d+):\d+\)?$/.exec(l)).find(Boolean) ?? [];
  if (thrown) return `\n  ${from(fileURLToPath(thrown))}:${at}`;
  return e instanceof SyntaxError ? slipOf(path, from) : "";
}

/** [line, code] out of what `node --check` prints of a slip: file:line, the code there, the error. On Windows its lines end in CRLF. */
export const slipIn = (text) => (/:(\d+)\n([^]*?)\n\n?\w*Error/.exec(text.replaceAll("\r\n", "\n")) ?? []).slice(1);

/** The same for a file that is no JavaScript, of which the error says only what: `node --check` reads one without running it. */
function slipOf(path, from) {
  const until = Date.now() + LOCATE_MS;
  for (const file of importsOf(path)) {
    const timeout = until - Date.now();
    if (timeout <= 0) break;
    if (!CODE.test(file)) continue;
    const { stderr } = spawnSync(process.execPath, ["--check", file], { encoding: "utf8", timeout });
    const [line, code] = slipIn(stderr ?? "");
    if (line) return `\n  ${from(file)}:${line}\n${code.replace(/^/gm, "    ")}`;
  }
  return "";
}
