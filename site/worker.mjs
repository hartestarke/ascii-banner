// The generator in a Web Worker: a page posts configs and gets banners.
//   { id, config }         → { id, ok: true, svg, stats, warnings }
//   { id, ask: "presets" } → { id, ok: true, presets }
//   whatever goes wrong    → { id, ok: false, error }
// and { ready: true } once, when it takes them. They are answered in order, one at a
// time. `config` is that of a banner.config.mjs as plain data; stats.gzipBytes can be null.
// Here in site/ its imports lead nowhere: tools/site.mjs puts src/ and fonts/ next to it.
import { PLAIN } from "./src/fonts.mjs";
import { HEADER_HEIGHT } from "./src/config.mjs";
import { NO_FIELD, assetPaths, buildBanner, resolveConfig } from "./src/index.mjs";
import { GLYPH_LISTS, letterFiles } from "./src/letters.mjs";
import { linesOf } from "./src/lines.mjs";
import { forgetFailures, load, loadAsked } from "./src/platform.mjs";
import { listAll } from "./src/presets.mjs";

const MOST = 4e6; // cells of a field over all its frames: some seconds, and more than any README image can hold
function limit({ size: { width, height }, tagline, field: { preset, fontSize, rowPitch, fps, loopSeconds }, font }) {
  if (preset === NO_FIELD) return;
  const cells = Math.ceil(width / (fontSize * font.advance)) * Math.ceil((typeof height === "number" ? height : tagline.height ?? HEADER_HEIGHT) / rowPitch), frames = Math.max(1, fps * loopSeconds);
  if (cells * frames > MOST) throw new Error(`${frames} frames of ${cells} cells are too many: take larger cells, a lower fps or a shorter loop`);
}

async function build(config) {
  const cfg = resolveConfig(config), { font, faces } = assetPaths(cfg);
  limit(cfg);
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

async function answer({ id, ask, config }) {
  try {
    if (ask === "presets") return { id, ok: true, presets: listAll() };
    if (ask !== undefined) throw new Error(`the worker knows no ask ${JSON.stringify(ask)}`);
    return { id, ok: true, ...await build(config) };
  } catch (e) {
    return { id, ok: false, error: String(e?.message ?? e) };
  }
}

let last = Promise.resolve();
addEventListener("message", ({ data }) => { last = last.then(() => answer(data)).then((result) => postMessage(result)); });
postMessage({ ready: true });
