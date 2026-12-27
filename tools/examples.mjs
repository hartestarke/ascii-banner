// Rebuilds every docs/examples/*.svg from the config next to it, and the plugins of
// three-plugins, which are what `ascii-banner new` writes: `npm run examples`; with
// --check it writes nothing and fails if a file is not up to date.
// The card examples draw their cards offline from the snapshot their `data` names,
// cards.json. A fetch writes only its config's cards, so refresh it from the example
// that holds every card: `node bin/ascii-banner.mjs fetch --config docs/examples/cards-pair.config.mjs`.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { packagePath } from "../src/fonts.mjs";
import { buildBanner } from "../src/index.mjs";
import { scaffold } from "../src/scaffold.mjs";
import { output } from "./output.mjs";

const DIR = packagePath("docs/examples");
const SUFFIX = ".config.mjs";
const PLUGINS = { pulse: "field", cascade: "reveal", curtains: "exit" };
const how = { check: process.argv.includes("--check"), command: "npm run examples" };

// First: the configs import them.
output(new Map(Object.entries(PLUGINS).map(([name, kind]) => scaffold(kind, name, join(DIR, "plugins"))).map(({ path, text }) => [path, text])), how);
const banners = new Map();
for (const file of readdirSync(DIR).filter((f) => f.endsWith(SUFFIX)).sort()) {
  const { default: config } = await import(pathToFileURL(join(DIR, file)));
  const { svg, warnings } = await buildBanner(config, { baseDir: DIR });
  for (const w of warnings) console.warn(`${file}: warning: ${w}`);
  const out = file.slice(0, -SUFFIX.length) + ".svg";
  banners.set(join(DIR, out), svg);
  if (!how.check) console.log(`${out}: ${Buffer.byteLength(svg)} bytes`);
}
output(banners, how);
