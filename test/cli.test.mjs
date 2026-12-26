import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveConfig } from "../src/config.mjs";

const BIN = fileURLToPath(new URL("../bin/ascii-banner.mjs", import.meta.url));

test("an output that cannot be written is the user's error: one line, exit 1", () => {
  const dir = mkdtempSync(join(tmpdir(), "ascii-banner-"));
  try {
    writeFileSync(join(dir, "banner.config.mjs"), `export default { taglines: ["hi"], field: { preset: "none" }, reveal: { preset: "none" } };`);
    writeFileSync(join(dir, "file"), "");
    for (const args of [["build", "--out", "."], ["build", "--out", "file/b.svg"], ["init", "file/sub"]]) {
      const { status, stderr } = spawnSync(process.execPath, [BIN, ...args], { cwd: dir, encoding: "utf8" });
      assert.equal(status, 1, `${args}: ${stderr}`);
      assert.match(stderr, /^ascii-banner: cannot write .*\n$/);
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("an option left over from another preset is named as such", () => {
  assert.throws(() => resolveConfig({ field: { preset: "blackhole", options: { waves: [] } } }), /field\.options\.waves: .* it belongs to "waves": .*delete/);
  assert.throws(() => resolveConfig({ field: { preset: "blackhole", options: { nope: 1 } } }), (e) => !/belongs/.test(e.message));
});
