#!/usr/bin/env node
// ascii-banner CLI: `init` drops a commented config, `build` renders it
// (cards included, offline from the snapshot), `dev` shows it in the browser
// while you edit it, `new` starts a preset of your own, `fetch` snapshots GitHub
// for every card of the config, `fonts` lists the fonts and tries one of your
// own, `presets` lists the presets and the palettes.
// Exit codes: 0 ok, 1 user/config error (message only, and under a plugin's the
// stack of what its code threw), 2 unexpected (stack).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { assetPaths, buildBanner, ConfigError, DEFAULTS, NO_FIELD, PluginError, PRESET_GAMMA, resolveConfig } from "../src/index.mjs";
import { fetchCards } from "../src/card/index.mjs";
import { layTaglines, loadFace } from "../src/face.mjs";
import { describeLayout, loadFlf } from "../src/figlet.mjs";
import { NO_EXIT } from "../src/exits/index.mjs";
import { PLAIN, isOutlineFont } from "../src/fonts.mjs";
import { bundledLetters } from "../src/letters.mjs";
import { linesOf } from "../src/lines.mjs";
import { registryOf } from "../src/registry.mjs";

/** The highest port there is; `dev --port 0` takes any free one. */
const MAX_PORT = 65535;
const SAMPLE = "Hello"; // `fonts --font` without --sample
const CONFIG_NAME = "banner.config.mjs";
const OUT_NAME = "banner.svg";
// `card` built a separate card.svg before cards moved into the banner.
const CARD_GONE = "there is no `card` command any more: cards are blocks of the banner (`cards: [...]` in the config), built by `ascii-banner build`";
const TEMPLATE = fileURLToPath(new URL(`../${CONFIG_NAME}`, import.meta.url));

const USAGE = `ascii-banner — animated ASCII-field SVG banner for READMEs

Usage:
  ascii-banner init [dir] [--force]          write ${CONFIG_NAME} into dir (default .)
  ascii-banner build [--config <path>] [--out <path>] [--data <path>] [--json]
                                             render the config (default ./${CONFIG_NAME})
                                             to an SVG (default ./${OUT_NAME}); its cards
                                             come from the snapshot in \`data\` (or --data);
                                             --json prints { out, stats, warnings }
  ascii-banner dev [--config <path>] [--data <path>] [--port <n>] [--host <name>]
                                             show the banner in the browser and rebuild it
                                             on every save of the config or of what it
                                             uses; writes nothing
  ascii-banner new <field|reveal|exit> <name> [--dir <path>] [--force]
                                             write a working preset of your own to start
                                             from, and print how to use it
  ascii-banner fetch [--config <path>] [--out <path>]
                                             snapshot GitHub for every card (cards[].user
                                             or cards[].repo) to \`data\` (or --out);
                                             needs a token in GITHUB_TOKEN or GH_TOKEN
  ascii-banner fonts [--sample <text>] [--font <name or path>] [--rows <n>] [--config <path>]
                                             list the fonts (tagline.font), with --config
                                             those of its plugins too;
                                             --sample sets <text> in each, or in --font
                                             alone: one of the list, or a .ttf or .flf from
                                             the current directory
                                             (--rows: rows of a capital, .ttf only)
  ascii-banner presets [--json] [--config <path>]
                                             list the field, reveal and exit presets with
                                             their option defaults, the glyph sets and
                                             the palettes, with --config those of its
                                             plugins too
  ascii-banner --help                        this text

--config, --out, --data and --dir are relative to the current directory; paths
inside the config (font.file, tagline.font, data) are relative to the config file.
tagline.font is the name of a font or a path to any .flf or .ttf.
Flags also take the --flag=value form.
`;

/** cwd-relative when inside cwd, absolute otherwise. */
const shortPath = (p) => {
  const rel = relative(process.cwd(), p);
  return rel && !rel.startsWith("..") ? rel : p;
};

const isOption = (a) => a.length > 1 && a.startsWith("-");

/** Positionals and --flags. A value flag takes `--flag=value` or the next arg, which must not look like an option. */
function parseArgs(argv, valueFlags, boolFlags) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!isOption(a)) {
      pos.push(a);
      continue;
    }
    const eq = a.indexOf("=");
    const name = eq < 0 ? a : a.slice(0, eq);
    if (valueFlags.includes(name)) {
      const value = eq < 0 ? argv[++i] : a.slice(eq + 1);
      if (value === undefined || value === "" || isOption(value))
        throw new ConfigError(`${name} needs a value${value ? `, got ${JSON.stringify(value)}` : ""}`);
      flags[name.slice(2)] = value;
    } else if (boolFlags.includes(name)) {
      if (eq >= 0) throw new ConfigError(`${name} takes no value`);
      flags[name.slice(2)] = true;
    } else throw new ConfigError(`unknown option ${a}\n\n${USAGE}`);
  }
  return { pos, flags };
}

async function init(argv) {
  const { pos, flags } = parseArgs(argv, [], ["--force"]);
  if (pos.length > 1) throw new ConfigError(`init takes at most one directory\n\n${USAGE}`);
  const dir = resolve(pos[0] ?? ".");
  const dest = join(dir, CONFIG_NAME);
  if (existsSync(dest) && !flags.force) throw new ConfigError(`${dest} already exists; pass --force to overwrite it`);
  writeOut(dest, readFileSync(TEMPLATE, "utf8"));
  const rel = shortPath(dest);
  const configArg = dir === process.cwd() ? "" : ` --config ${/\s/.test(rel) ? JSON.stringify(rel) : rel}`;
  const width = (await import(pathToFileURL(TEMPLATE).href)).default.size?.width ?? DEFAULTS.size.width;
  console.log(`wrote ${rel}

next:
  1. edit ${rel} (taglines, accent, size — every knob is listed there)
  2. npx --yes github:hartestarke/ascii-banner dev${configArg}      to see it while you edit
     npx --yes github:hartestarke/ascii-banner build${configArg}    to write ${OUT_NAME}
  3. add to your README:  <img src="${OUT_NAME}" width="${width}" alt="">`);
}

const noConfig = (path) => `config not found: ${path}\nrun \`ascii-banner init\` to create one, or pass --config <path>`;

/** The --config file's default export (default ./banner.config.mjs) and the directory its paths resolve against. */
async function loadConfig(path) {
  const configPath = resolve(path ?? CONFIG_NAME);
  if (!existsSync(configPath)) throw new ConfigError(noConfig(configPath));
  let mod;
  try {
    mod = await import(pathToFileURL(configPath).href);
  } catch (e) {
    throw new ConfigError(`cannot load ${configPath}: ${e.message}`);
  }
  if (!mod.default || typeof mod.default !== "object")
    throw new ConfigError(`${configPath} must \`export default { ... }\``);
  return { config: mod.default, baseDir: dirname(configPath) };
}

/** Every name a config can use, the plugins of the one at `path` included when given. */
async function namesOf(path) {
  if (path === undefined) return { config: resolveConfig(), names: registryOf() };
  const { config, baseDir } = await loadConfig(path);
  const resolved = resolveConfig(config, { baseDir });
  return { config: resolved, names: registryOf(resolved) };
}

function writeOut(outPath, text) {
  try {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, text);
  } catch (e) {
    throw new ConfigError(`cannot write ${outPath} (${e.code ?? e.message})`);
  }
}

const kb = (b) => `${(b / 1024).toFixed(0)} KB`;

async function build(argv) {
  const { pos, flags } = parseArgs(argv, ["--config", "--out", "--data"], ["--json"]);
  if (pos.length) throw new ConfigError(`build takes no positional arguments\n\n${USAGE}`);
  const outPath = resolve(flags.out ?? OUT_NAME);
  const { config, baseDir } = await loadConfig(flags.config);

  const { svg, stats, warnings } = await buildBanner(config, { baseDir, dataPath: flags.data && resolve(flags.data) });
  writeOut(outPath, svg);
  if (flags.json) return void console.log(JSON.stringify({ out: outPath, stats, warnings }, null, 2));
  for (const w of warnings) console.error(`warning: ${w}`);
  console.log(
    `${shortPath(outPath)}: ${stats.rawBytes} bytes raw (${kb(stats.rawBytes)}), ` +
    `${stats.gzipBytes} gzip (${kb(stats.gzipBytes)})\n` +
    `  ${stats.size} px, ${stats.cards} card${stats.cards === 1 ? "" : "s"}; ` +
    `${stats.frames} frames, ${stats.cells} cells, ${stats.textNodes} text nodes, ${stats.keyframes} @keyframes; ` +
    `tagline ${stats.taglineCols} cols @ ${stats.taglineFontPx}px; built in ${stats.buildMs} ms`,
  );
}

async function devCmd(argv) {
  const { pos, flags } = parseArgs(argv, ["--config", "--data", "--port", "--host"], []);
  if (pos.length) throw new ConfigError(`dev takes no positional arguments\n\n${USAGE}`);
  const port = flags.port === undefined ? undefined : Number(flags.port);
  if (port !== undefined && !(Number.isInteger(port) && port >= 0 && port <= MAX_PORT))
    throw new ConfigError(`--port must be a whole number from 0 to ${MAX_PORT}, got ${JSON.stringify(flags.port)}`);
  const configPath = resolve(flags.config ?? CONFIG_NAME);
  if (!existsSync(configPath)) throw new ConfigError(noConfig(configPath));
  const { dev } = await import("../src/dev/server.mjs");
  await dev({ configPath, dataPath: flags.data && resolve(flags.data), port, host: flags.host });
}

async function newCmd(argv) {
  const { pos, flags } = parseArgs(argv, ["--dir"], ["--force"]);
  if (pos.length !== 2) throw new ConfigError(`new takes a kind and a name: ascii-banner new <field|reveal|exit> <name>\n\n${USAGE}`);
  const { scaffold } = await import("../src/scaffold.mjs");
  const { path, text, usage } = scaffold(...pos, resolve(flags.dir ?? "."));
  if (existsSync(path) && !flags.force) throw new ConfigError(`${path} already exists; pass --force to overwrite it`);
  writeOut(path, text);
  console.log(`wrote ${shortPath(path)}\n\nput it into ${CONFIG_NAME}:\n\n${usage}\n\nand watch it while you edit: npx --yes github:hartestarke/ascii-banner dev`);
}

async function fetchCmd(argv) {
  const { pos, flags } = parseArgs(argv, ["--config", "--out"], []);
  if (pos.length) throw new ConfigError(`fetch takes no positional arguments\n\n${USAGE}`);
  const { config, baseDir } = await loadConfig(flags.config);
  const cfg = resolveConfig(config, { baseDir });
  const snapshot = await fetchCards(cfg, process.env.GITHUB_TOKEN || process.env.GH_TOKEN);
  const outPath = resolve(flags.out ?? cfg.data);
  writeOut(outPath, `${JSON.stringify(snapshot, null, 2)}\n`);
  const entries = Object.entries(snapshot.cards);
  console.log(`${shortPath(outPath)}: ${entries.length} card${entries.length === 1 ? "" : "s"}, fetched ${snapshot.fetchedAt}`);
  for (const [key, e] of entries)
    console.log(`  ${key}${e.avatar ? `, avatar ${e.avatar.type} ${kb(Buffer.byteLength(e.avatar.base64, "base64"))}` : ""}`);
}

async function fonts(argv) {
  const { pos, flags } = parseArgs(argv, ["--sample", "--font", "--rows", "--config"], []);
  if (pos.length) throw new ConfigError(`fonts takes no positional arguments\n\n${USAGE}`);
  if (flags.rows !== undefined && flags.font === undefined) throw new ConfigError("--rows goes with --font");
  if (flags.font !== undefined) flags.sample ??= SAMPLE;
  const { config: { plugins }, names } = await namesOf(flags.config);
  // What a config naming the font would get, checks included.
  const list = (flags.font === undefined ? Object.keys(names.fonts) : [flags.font]).map((font) => {
    const config = resolveConfig({ plugins, tagline: { font, ...(flags.rows === undefined ? {} : { rows: Number(flags.rows) }) } });
    const { tagline: t } = config, path = assetPaths(config).tagline, plugin = names.plugin.fonts[font];
    const source = plugin ? `plugin "${plugin}", ${shortPath(path)}` : Object.hasOwn(names.fonts, font) ? names.fonts[font].source : path;
    const face = loadFace(path, t.font, t);
    if (isOutlineFont(font, names.fonts)) return { name: font, face, source, tagline: t, sets: `${t.rows} rows, ${t.ink}${t.shadow ? `, ${t.shadow} shadow` : ""}` };
    if (font === PLAIN) return { name: font, face, source, tagline: t, sets: "one row, as typed" };
    const header = describeLayout(loadFlf(path, t.font).headerMode);
    return { name: font, face, source, tagline: t, sets: t.layout === "header" ? `header = ${header}` : `${t.layout} (header: ${header})` };
  });
  const width = (key) => Math.max(...list.map((f) => f[key].length));
  const line = (f) => `${f.name.padEnd(width("name"))}  ${f.sets.padEnd(width("sets"))}  ${f.source}`;
  if (flags.sample !== undefined) {
    for (const f of list) {
      const missing = new Set();
      let rows;
      try {
        const [lines] = layTaglines([linesOf(flags.sample, f.tagline)], () => ({ face: f.face, missing }), () => "--sample");
        rows = lines.flatMap((l) => l.rows);
      } catch (e) {
        // Nothing to draw: a sample of spaces, or a font without these glyphs.
        if (!(e instanceof ConfigError)) throw e;
        console.log(`${line(f)}  [renders blank: ${e.message}]\n`);
        continue;
      }
      if (f.name === PLAIN) for (const c of flags.sample) if (!bundledLetters().has(c)) missing.add(c);
      const lacks = missing.size ? `  [no glyph for ${[...missing].map((c) => JSON.stringify(c)).join(" ")}: ${f.name === PLAIN ? "a build stops at it" : `drawn as its ${f.face.fallback} glyph`}]` : "";
      const blank = [...new Set(flags.sample)].filter((c) => f.face.blank.has(c));
      const drops = blank.length ? `  [draws nothing for ${blank.map((c) => JSON.stringify(c)).join(" ")}]` : "";
      const thin = f.face.fine.size ? `  [too fine at this size: ${[...f.face.fine].map((c) => JSON.stringify(c)).join(" ")}]` : "";
      console.log(`${line(f)}${lacks}${drops}${thin}\n${rows.map((r) => r.trimEnd()).join("\n")}\n`);
    }
    return;
  }

  console.log(`Fonts (tagline.font). Second column: the default tagline.layout of a figlet font; the default rows, ink and shadow of an outline font.\n`);
  for (const f of list) console.log(`  ${line(f)}`);
  console.log(`\nRender a sample in each: ascii-banner fonts --sample "Hello"`);
}

async function presets(argv) {
  const { pos, flags } = parseArgs(argv, ["--config"], ["--json"]);
  if (pos.length) throw new ConfigError(`presets takes no positional arguments\n\n${USAGE}`);
  const { names } = await namesOf(flags.config), { glyphSets, palettes } = names;
  const listed = (kind, look) => Object.fromEntries(Object.entries(names[kind]).map(([name, p]) =>
    [name, { ...look(p), options: p.defaults, ...(names.plugin[kind][name] && { plugin: names.plugin[kind][name] }) }]));
  const fields = listed("fields", (p) => ({ ramp: p.ramp, bands: p.bands, gamma: p.gamma ?? PRESET_GAMMA }));
  const reveals = listed("reveals", () => ({})), exits = listed("exits", () => ({}));
  if (flags.json) return void console.log(JSON.stringify({ fields, reveals, exits, glyphSets, palettes }, null, 2));

  const width = Math.max(...Object.keys(fields).map((n) => n.length));
  const options = (o) => Object.entries(o).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(", ") || "(no options)";
  const from = (plugin) => (plugin ? `  [plugin ${plugin}]` : "");
  const inline = (kind) => Object.keys(names[kind]).map((name) => (names.plugin[kind][name] ? `${name} [plugin ${names.plugin[kind][name]}]` : name)).join(", ");
  console.log(`Field presets (field.preset; "${NO_FIELD}" draws no field). field.options overrides the defaults shown; null field.ramp / field.bands / field.gamma take the preset's.\n`);
  for (const [name, p] of Object.entries(fields))
    console.log(`  ${name.padEnd(width)}  ramp ${JSON.stringify(p.ramp)}, bands ${p.bands}, gamma ${p.gamma}${from(p.plugin)}\n      ${options(p.options)}`);
  console.log(`\nReveal presets (reveal.preset). reveal.options overrides the defaults shown.\n`);
  for (const [name, p] of Object.entries(reveals)) console.log(`  ${name}${from(p.plugin)}\n      ${options(p.options)}`);
  console.log(`\nExit presets (reveal.exit.preset; "${NO_EXIT}" cuts to the next line). reveal.exit.options overrides the defaults shown.\n`);
  for (const [name, p] of Object.entries(exits)) console.log(`  ${name}${from(p.plugin)}\n      ${options(p.options)}`);
  console.log(`\nGlyph sets (field.ramp, reveal.pool): ${inline("glyphSets")}`);
  console.log(`\nPalettes (palette): ${inline("palettes")}`);
  console.log(`\nWhat each option does: https://github.com/hartestarke/ascii-banner/tree/main/docs (fields.md, reveals.md; your own: plugins.md). As JSON: ascii-banner presets --json`);
}

async function main(argv) {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === "help" || argv.includes("--help") || argv.includes("-h")) return void console.log(USAGE);
  if (cmd === "init") return init(rest);
  if (cmd === "build") return build(rest);
  if (cmd === "dev") return devCmd(rest);
  if (cmd === "new") return newCmd(rest);
  if (cmd === "fetch") return fetchCmd(rest);
  if (cmd === "card") throw new ConfigError(CARD_GONE);
  if (cmd === "fonts") return fonts(rest);
  if (cmd === "presets") return presets(rest);
  throw new ConfigError(`unknown command "${cmd}"\n\n${USAGE}`);
}

main(process.argv.slice(2)).catch((e) => {
  if (e instanceof ConfigError) {
    console.error(`ascii-banner: ${e.message}`);
    // Its author needs the line of their own code.
    if (e instanceof PluginError && e.cause?.stack) console.error(e.cause.stack.replace(/^/gm, "  "));
    process.exit(1);
  }
  console.error(e?.stack ?? e);
  process.exit(2);
});
