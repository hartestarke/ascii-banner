// All that a build asks of the platform under it, here Node: files and their
// paths, base64, compression. Whatever else src/index.mjs leads to is plain
// JavaScript, so a browser runs it as it is, over a module with the same exports:
// site/platform.mjs, which tools/site.mjs puts in the place of this one.
import { readFileSync } from "node:fs";
import { gzipSync, inflateSync } from "node:zlib";

export { isAbsolute, resolve } from "node:path";
export { fileURLToPath } from "node:url";

export const cwd = () => process.cwd();

/** The bytes of a file. Why there are none is in the `code` of what it throws, or else in the message. */
export const readBytes = (path) => readFileSync(path);
export const readText = (path) => readFileSync(path, "utf8");

export const toBase64 = (bytes) => Buffer.from(bytes).toString("base64");
export const fromBase64 = (text) => Buffer.from(text, "base64");

/** Bytes a text takes in UTF-8. */
export const byteLength = (text) => Buffer.byteLength(text);
/** Bytes a text takes once gzipped, or a promise of them. */
export const gzipLength = (text) => gzipSync(text).length;
/** Unpacks one zlib stream that comes in pieces. */
export const inflate = (pieces) => inflateSync(Buffer.concat(pieces));
