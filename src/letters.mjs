// The letters of the embedded font. Its main subset is in every banner; Cyrillic,
// accents, typographic marks and the like are subsets of their own (fonts/letters/,
// cut by tools/letters.py), each embedded only when something is drawn in it.
import { packagePath } from "./fonts.mjs";
import { readBytes, readText, toBase64 } from "./platform.mjs";

const MAIN = packagePath("fonts/glyphs.txt"), FURTHER = packagePath("fonts/letters/glyphs.txt");
/** The files that say which subset holds which characters. */
export const GLYPH_LISTS = [MAIN, FURTHER];
const lines = (path) => readText(path).split(/\r?\n/).filter(Boolean);

let sets; // [{ name, chars }], the main subset apart; read once, when first asked for
const further = () => (sets ??= lines(FURTHER).map((line) => {
  const [, name, chars] = /^(\w+) (.*)$/su.exec(line);
  return { name, chars: new Set(chars) };
}));

/** Every character the bundled font can draw, whichever subset it is in. */
export const bundledLetters = () => new Set([...lines(MAIN)[0], ...further().flatMap(({ chars }) => [...chars])]);

/** The files of the subsets besides the main one that hold any of `drawn`. */
export const letterFiles = (drawn) => further()
  .filter(({ chars }) => [...drawn].some((c) => chars.has(c)))
  .map(({ name }) => packagePath(`fonts/letters/${name}.woff2`));

/** The same, as base64. */
export const lettersFor = (drawn) => letterFiles(drawn).map((path) => toBase64(readBytes(path)));
