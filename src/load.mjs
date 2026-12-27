// Reading a config file, for the CLI and the live preview.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ConfigError } from "./checks.mjs";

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

const LOCATE_MS = 5000;

/** "\n  file:line" of what went wrong while the config at `path` was imported, and the code there where Node shows it; "" if nothing says. */
function placeOf(e, path) {
  const from = (url) => relative(dirname(path), fileURLToPath(url)) || url;
  const shown = (text) => {
    const [, url, line, code] = /^(file:\S+):(\d+)\n([^]*?)\n\n?\w*Error/m.exec(text) ?? [];
    return url && `\n  ${from(url)}:${line}\n${code.replace(/^/gm, "    ")}`;
  };
  const stack = String(e?.stack ?? "");
  const thrown = /(file:\S+?):(\d+):\d+\)?$/m.exec(stack);
  if (shown(stack)) return shown(stack);
  if (thrown) return `\n  ${from(thrown[1])}:${thrown[2]}`;
  // Where a file stops being JavaScript Node tells only as it dies of it, before any of the code has run.
  if (e instanceof SyntaxError) return shown(spawnSync(process.execPath, [path], { encoding: "utf8", timeout: LOCATE_MS }).stderr ?? "") ?? "";
  return "";
}
