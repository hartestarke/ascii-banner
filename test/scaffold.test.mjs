// `ascii-banner new`: what it writes builds as it is, by the lines it prints.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { ConfigError } from "../src/checks.mjs";
import { packagePath } from "../src/fonts.mjs";
import { scaffold } from "../src/scaffold.mjs";

const root = mkdtempSync(join(tmpdir(), "ascii-banner-new-"));
after(() => rmSync(root, { recursive: true, force: true }));
const cli = (cwd, ...args) => spawnSync(process.execPath, [packagePath("bin/ascii-banner.mjs"), ...args], { cwd, encoding: "utf8" });

for (const [kind, name, ...flags] of [["field", "pulse"], ["reveal", "class", "--dir", "parts/of mine"], ["exit", "a-b-2c", "--dir", ".plugins/100% #1"], ["field", "constructor"]])
  test(`a new ${kind} "${name}" builds as it is`, () => {
    const cwd = mkdtempSync(join(root, "new-"));
    const made = cli(cwd, "new", kind, name, ...flags);
    assert.equal(made.stderr, "");
    const usage = /:\n\n([^]*)\n\nand watch/.exec(made.stdout)[1];
    // The usage as it was printed, with the rest of a config small enough to build at once.
    writeFileSync(join(cwd, "banner.config.mjs"), usage.replace("// and the rest of it", `taglines: ["ab", "cd"],\n    size: { width: 400 },`));
    const built = cli(cwd, "build", "--json");
    assert.equal(built.stderr, "");
    assert.deepEqual(JSON.parse(built.stdout).warnings, []);
    const svg = readFileSync(join(cwd, "banner.svg"), "utf8");
    assert.ok(!/NaN|undefined/.test(svg), "a value that is none");
    assert.doesNotMatch(made.stdout + readFileSync(join(cwd, /^wrote (.*)$/m.exec(made.stdout)[1]), "utf8"), /__[A-Z]+__/);
    if (kind !== "field") assert.ok(svg.includes(`x-${name}`));
    assert.match(cli(cwd, "presets", "--config", "banner.config.mjs").stdout, new RegExp(`^  ${name} .*\\[plugin ${name}\\]$`, "m"));
    assert.match(cli(cwd, "new", kind, name, ...flags).stderr, /already exists; pass --force/);
    assert.equal(cli(cwd, "new", kind, name, ...flags, "--force").status, 0);
  });

test("a name or a kind that cannot be is said", () => {
  assert.throws(() => scaffold("palette", "x", root), (e) => e instanceof ConfigError && /new takes field, reveal, exit, not "palette"/.test(e.message));
  for (const name of ["Helix", "2d", "", "a b", "../a", "a.b"]) assert.throws(() => scaffold("field", name, root), /has small letters, digits and hyphens/, name);
  assert.throws(() => scaffold("exit", "burn", root), /there is a bundled exit "burn" already/);
  assert.throws(() => scaffold("field", "helix", root), /there is a bundled field "helix" already/);
  for (const kind of ["field", "reveal", "exit"]) assert.throws(() => scaffold(kind, "none", root), /already/);
  assert.match(cli(root, "new", "field").stderr, /new takes a kind and a name/);
});
