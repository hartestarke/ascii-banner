// docs/plugins.md: its code builds as it stands there, and it names every helper.
import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";
import { packagePath } from "../src/fonts.mjs";
import { buildBanner } from "../src/index.mjs";
import { pluginLibs } from "../src/registry.mjs";

const doc = readFileSync(packagePath("docs/plugins.md"), "utf8");
const root = mkdtempSync(join(tmpdir(), "ascii-banner-docs-"));
after(() => rmSync(root, { recursive: true, force: true }));

test("every config of docs/plugins.md builds, with the plugins shown before it", async () => {
  copyFileSync(packagePath("fonts/outline/sans.ttf"), join(root, "logo.ttf"));
  // ```js blocks, each under the name of its file
  const files = [...doc.matchAll(/```js\n\/\/ (\S+\.mjs)\n([^]*?)```/g)];
  assert.equal(files.length, doc.split("```js").length - 1, "a block without the name of its file");
  let built = 0;
  for (const [, name, text] of files) {
    // A config is imported once under a name of its own: modules are cached.
    const config = name === "banner.config.mjs", path = join(root, config ? `${built}.${name}` : name);
    writeFileSync(path, text);
    if (!config) continue;
    const { default: user } = await import(pathToFileURL(path).href);
    const { svg, warnings } = await buildBanner(user, { baseDir: root });
    assert.deepEqual(warnings, [], `config ${built}`);
    assert.ok(!/NaN|undefined/.test(svg), `config ${built}`);
    built++;
  }
  assert.equal(built, 4);
});

test("docs/plugins.md names every helper a plugin gets", () => {
  for (const [kind, lib] of Object.entries(pluginLibs()))
    for (const name of Object.keys(lib)) assert.match(doc, new RegExp(`\`${name}\\b`), `${kind}: ${name}`);
});
