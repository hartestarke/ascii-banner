// One build of the live preview, in a process of its own so that every module the
// config imports is read anew: `node build-child.mjs <config> [<data>]`. Prints
// one line of JSON:
//   { ok: true, svg, stats, warnings, accent, film, files }
//   { ok: false, error, stack, files }
// film = when things happen (filmOf); files = absolute paths of what the build
// read, and of what it looked for and did not find: a change of one calls for the
// next build. What the config prints goes to stderr.
import { readdirSync } from "node:fs";
import * as nodeModule from "node:module";
import { dirname, join, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

for (const k of ["log", "info", "debug", "dir", "table"]) console[k] = console.error;
const [configPath, dataPath] = process.argv.slice(2);
const files = new Set([configPath]);

const PACKAGES = `${sep}node_modules${sep}`;
const note = (url) => {
  if (!url.startsWith("file:")) return;
  const path = fileURLToPath(url);
  if (!path.includes(PACKAGES)) files.add(path);
};
if (nodeModule.registerHooks) nodeModule.registerHooks({
  resolve(name, context, next) {
    try {
      const found = next(name, context);
      note(found.url);
      return found;
    } catch (e) {
      if (/^\.{0,2}\//.test(name) && context.parentURL) note(new URL(name, context.parentURL).href);
      throw e;
    }
  },
});
// Node before 22.15 cannot say what was imported: the files beside the config have to do.
else for (const entry of readdirSync(dirname(configPath), { withFileTypes: true }))
  if (entry.isFile() && /\.(m?js|json|flf|ttf|woff2)$/.test(entry.name)) files.add(join(dirname(configPath), entry.name));

/**
 * When things happen in a banner, in seconds: `lines` = its taglines, each { text, from, shown,
 * leaves, to }, one after another; `field` = { name, seconds } of the field's loop, null if it is still.
 */
function filmOf(cfg, { NO_FIELD, NO_REVEAL, NO_EXIT, exitTime, textOf }) {
  const { seconds, hold, exit } = cfg.reveal, { exitSeconds, exitTicks } = exitTime(cfg.reveal);
  const slot = seconds + hold, comes = cfg.reveal.preset === NO_REVEAL ? 0 : seconds, gone = exit.preset !== NO_EXIT && exitTicks ? exitSeconds : 0;
  return {
    lines: cfg.taglines.map((line, p) => ({ text: textOf(line).replaceAll("\n", " / "), from: p * slot, shown: p * slot + comes, leaves: (p + 1) * slot - gone, to: (p + 1) * slot })),
    field: cfg.field.preset !== NO_FIELD && cfg.field.fps ? { name: cfg.field.sample ? "field.sample" : cfg.field.preset, seconds: cfg.field.loopSeconds } : null,
  };
}

async function run() {
  try {
    const [{ assetPaths, buildBanner, resolveConfig }, { loadConfig }, { NO_FIELD }, { NO_REVEAL }, { NO_EXIT }, { exitTime }, { textOf }] = await Promise.all(
      ["index", "load", "fields/index", "reveals/index", "exits/index", "svg", "lines"].map((name) => import(`../${name}.mjs`)));
    const { config, baseDir } = await loadConfig(configPath);
    const cfg = resolveConfig(config, { baseDir }), paths = assetPaths(cfg);
    for (const path of [paths.font, ...Object.values(paths.faces), ...(cfg.cards.length ? [dataPath ?? cfg.data] : [])]) note(pathToFileURL(path).href);
    const { svg, stats, warnings } = await buildBanner(config, { baseDir, dataPath });
    return { ok: true, svg, stats, warnings, accent: cfg.accent, film: filmOf(cfg, { NO_FIELD, NO_REVEAL, NO_EXIT, exitTime, textOf }) };
  } catch (e) {
    const { stackOf } = await import("../checks.mjs");
    // A config error says it all; under a plugin's, its author looks for the line of their own that threw.
    const stack = e?.name === "ConfigError" ? null : e?.name === "PluginError" ? stackOf(e.cause) : e?.stack ?? null;
    return { ok: false, error: String(e?.message ?? e), stack };
  }
}

const result = await run();
// Exits as soon as the line is out: a timer the config left behind must not keep the build going.
process.stdout.write(`${JSON.stringify({ ...result, files: [...files] })}\n`, () => process.exit(0));
