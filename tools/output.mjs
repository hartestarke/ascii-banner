// What the generators of docs/ do with what they made: write it, or with --check
// say which files on disk are not that, and fail.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative } from "node:path";

const old = (path, content) => {
  try {
    return readFileSync(path).equals(Buffer.from(content)) ? null : "out of date";
  } catch {
    return "missing";
  }
};

/** `files` = absolute path → content; `command` = what brings them up to date; `committed` = they are in the repository. */
export function output(files, { check, command, committed = true }) {
  if (!check) return files.forEach((content, path) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  });
  const bad = [...files].map(([path, content]) => [relative(process.cwd(), path), old(path, content)]).filter(([, why]) => why);
  for (const [path, why] of bad) console.error(`${why}: ${path}`);
  if (bad.length) {
    console.error(`${bad.length} of ${files.size} files are not what \`${command}\` makes; run it${committed ? " and commit them" : ""}`);
    process.exit(1);
  }
  console.log(`${files.size} files up to date`);
}
