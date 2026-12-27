// The letters of the embedded font. Its main subset is in every banner; Cyrillic,
// accents, typographic marks and the like are subsets of their own (fonts/letters/,
// cut by tools/letters.py), each embedded only when something is drawn in it.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (path) => fileURLToPath(new URL(`../fonts/${path}`, import.meta.url));
const lines = (path) => readFileSync(at(path), "utf8").split(/\r?\n/).filter(Boolean);

let sets; // [{ name, chars }], the main subset apart; read once, when first asked for
const further = () => (sets ??= lines("letters/glyphs.txt").map((line) => {
  const [, name, chars] = /^(\w+) (.*)$/su.exec(line);
  return { name, chars: new Set(chars) };
}));

/** Every character the bundled font can draw, whichever subset it is in. */
export const bundledLetters = () => new Set([...lines("glyphs.txt")[0], ...further().flatMap(({ chars }) => [...chars])]);

/** The subsets besides the main one that hold any of `drawn`, as base64. */
export const lettersFor = (drawn) => further()
  .filter(({ chars }) => [...drawn].some((c) => chars.has(c)))
  .map(({ name }) => readFileSync(at(`letters/${name}.woff2`)).toString("base64"));
