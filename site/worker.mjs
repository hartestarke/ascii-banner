// The generator in a Web Worker: a page posts configs and gets banners.
//   { id, config }         → { id, ok: true, svg, stats, warnings }
//   { id, ask: "presets" } → { id, ok: true, presets }
//   whatever goes wrong    → { id, ok: false, error }
// and { ready: true } once, when it takes them. They are answered in order, one at a
// time. `config` is that of a banner.config.mjs as plain data; stats.gzipBytes can be null.
// Here in site/ its imports lead nowhere: tools/site.mjs puts src/ and fonts/ next to it.
import { PLAIN, isOutlineFont } from "./src/fonts.mjs";
import { assetPaths, buildBanner, resolveConfig } from "./src/index.mjs";
import { GLYPH_LISTS, letterFiles } from "./src/letters.mjs";
import { linesOf } from "./src/lines.mjs";
import { forgetFailures, load, loadAsked } from "./src/platform.mjs";
import { listPresets } from "./src/presets.mjs";
import { registryOf } from "./src/registry.mjs";

async function build(config) {
  const cfg = resolveConfig(config), { font, faces } = assetPaths(cfg);
  forgetFailures();
  await load([...GLYPH_LISTS, font, ...Object.values(faces)]);
  // Which subsets a banner takes shows only once it is drawn, but it is the text in "plain" that brings nearly all of them.
  const plain = cfg.taglines.flatMap((entry) => linesOf(entry, cfg.tagline)).filter((line) => line.font === PLAIN);
  await load(letterFiles(plain.map((line) => line.text).join("")));
  for (;;) {
    try {
      return await buildBanner(config);
    } catch (e) {
      if (!await loadAsked()) throw e;
    }
  }
}

/** What a config that names a font and nothing more gets of it; null = not for this kind of font. */
function fontLook(font) {
  const { rows, ink, shadow, layout } = resolveConfig({ tagline: { font } }).tagline;
  return { kind: font === PLAIN ? "plain" : isOutlineFont(font) ? "outline" : "figlet", rows, ink, shadow, layout };
}

function presets() {
  const names = registryOf();
  return { ...listPresets(names), fonts: Object.fromEntries(Object.keys(names.fonts).map((font) => [font, fontLook(font)])) };
}

async function answer({ id, ask, config }) {
  try {
    if (ask === "presets") return { id, ok: true, presets: presets() };
    if (ask !== undefined) throw new Error(`the worker knows no ask ${JSON.stringify(ask)}`);
    return { id, ok: true, ...await build(config) };
  } catch (e) {
    return { id, ok: false, error: String(e?.message ?? e) };
  }
}

let last = Promise.resolve();
addEventListener("message", ({ data }) => { last = last.then(() => answer(data)).then((result) => postMessage(result)); });
postMessage({ ready: true });
