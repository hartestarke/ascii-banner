#!/usr/bin/env node
// site: puts the page on the web together, a folder of plain files that any static
// host can serve, at the root of a domain or under a path: what lies in site/, the
// modules of src/ that its modules import, with site/platform.mjs in the place
// of src/platform.mjs, and fonts/ with the licences.
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { packagePath } from "../src/fonts.mjs";
import { importsOf } from "../src/load.mjs";
import { output } from "./output.mjs";

const SITE = packagePath("site"), SRC = packagePath("src"), FONTS = packagePath("fonts");
const DEFAULT_OUT = join(SITE, "dist");
const PLATFORM = "platform.mjs";
const FONT_SOURCES = join(FONTS, "block", "src"); // what tools/mkfont.mjs draws from

const USAGE = `node tools/site.mjs [--out <dir>] [--check]

Writes the site into <dir>, by default site/dist, which it empties first.
--check writes nothing and fails if a file there is missing or out of date.`;

/** Every file below `dir` that is not at or below one of `but`. */
const filesIn = (dir, but = []) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name);
  return but.includes(path) ? [] : entry.isDirectory() ? filesIn(path, but) : [path];
});

/** Where each file of the site at `out` comes from, by its path there. */
function sources(out) {
  const own = filesIn(SITE, [out, DEFAULT_OUT, join(SITE, PLATFORM)]), files = new Map(own.map((path) => [relative(SITE, path), path]));
  const served = join(SITE, "src") + sep; // where the modules of site/ look for src/
  const modules = own.flatMap((path) => [...importsOf(path)]).filter((path) => path.startsWith(served)).map((path) => join(SRC, path.slice(served.length)));
  for (const path of new Set(modules.flatMap((module) => [...importsOf(module)]))) files.set(join("src", relative(SRC, path)), path);
  files.set(join("src", PLATFORM), join(SITE, PLATFORM));
  for (const path of filesIn(FONTS, [FONT_SOURCES])) files.set(join("fonts", relative(FONTS, path)), path);
  return files;
}

function main(argv) {
  let v;
  try {
    ({ values: v } = parseArgs({ args: argv, options: { out: { type: "string" }, check: { type: "boolean" }, help: { type: "boolean", short: "h" } } }));
  } catch (e) {
    console.error(`site: ${e.message}\n\n${USAGE}`);
    process.exit(1);
  }
  if (v.help) return void console.log(USAGE);
  const out = resolve(v.out ?? DEFAULT_OUT);
  const files = new Map([...sources(out)].map(([at, path]) => [join(out, at), readFileSync(path)]));
  // Somebody else's folder is written into, never emptied.
  if (!v.check && out === DEFAULT_OUT) rmSync(out, { recursive: true, force: true });
  output(files, { check: v.check, command: "npm run site", committed: false });
  if (v.check) return;
  const bytes = [...files.values()].reduce((sum, content) => sum + content.length, 0);
  console.log(`${files.size} files, ${(bytes / 1024).toFixed(0)} KB, in ${relative(process.cwd(), out) || "."}`);
  if (!existsSync(join(SITE, "index.html"))) console.warn("warning: there is no site/index.html, so only the generator is there");
}

main(process.argv.slice(2));
