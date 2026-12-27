// Reading a config: the place of an error in it or in what it imports, told
// without running any of the code twice.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { packagePath } from "../src/fonts.mjs";
import { importsOf } from "../src/load.mjs";

const root = mkdtempSync(join(tmpdir(), "ascii-banner load-"));
after(() => rmSync(root, { recursive: true, force: true }));
const files = {
  "good.mjs": 'console.error("ran"); export default 1;',
  "broken.mjs": "const a = 1;\nexport default { a: 1;\n};",
  "broken.cjs": "const a = 1;\nmodule.exports = { a: 1;\n};",
  "imports.mjs": 'import x from "./good.mjs"; import y from "./broken.cjs"; export default {};',
  "later.mjs": 'import x from "./good.mjs"; await import("./broken.mjs"); export default {};',
  "wrong-name.mjs": 'import x from "./good.mjs";\nimport { nix } from "./good.mjs"; export default {};',
  "throws.mjs": "export default {\n  a: nope,\n};",
  "lost.mjs": 'import x from "./nope.mjs"; export { y } from "./deep/also.mjs"; // from "./good.mjs"',
};
for (const [name, text] of Object.entries(files)) writeFileSync(join(root, name), text);

for (const [name, place] of [
  ["broken.mjs", /Unexpected token ';'\n {2}broken\.mjs:2\n {4}export default \{ a: 1;\n {4} +\^/],
  ["imports.mjs", /Unexpected token ';'\n {2}broken\.cjs:2\n/],
  ["later.mjs", /Unexpected token ';'\n {2}broken\.mjs:2\n/],
  ["wrong-name.mjs", /export named 'nix'\n {2}wrong-name\.mjs:2\n/],
  ["throws.mjs", /nope is not defined\n {2}throws\.mjs:2$/],
  ["lost.mjs", /Cannot find module '[^']*nope\.mjs' imported from .*lost\.mjs$/],
]) test(`${name}: where it went wrong`, () => {
  const { status, stderr } = spawnSync(process.execPath, [packagePath("bin/ascii-banner.mjs"), "build", "--config", join(root, name)], { encoding: "utf8" });
  assert.equal(status, 1);
  assert.match(stderr.trimEnd(), place);
  assert.ok(stderr.split("ran\n").length <= 2, "nothing runs twice");
});

test("what a config imports, by the paths written in it", () => {
  assert.deepEqual([...importsOf(join(root, "lost.mjs"))], ["lost.mjs", "nope.mjs", join("deep", "also.mjs"), "good.mjs"].map((f) => join(root, f)));
  assert.deepEqual([...importsOf(join(root, "imports.mjs"))], ["imports.mjs", "good.mjs", "broken.cjs"].map((f) => join(root, f)));
});
