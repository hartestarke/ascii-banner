// src/platform.mjs for a browser: tools/site.mjs puts this file in its place.
// A build reads its files synchronously and a browser cannot, so they are
// fetched before it: load(paths) for those the config names, and loadAsked() after a
// build that failed for want of one that nobody could name beforehand.
//
// A path here is one within the site, "/fonts/glyphs.txt", wherever the site
// lies: a config that names a file cannot reach out of it to another host.
const ROOT = new URL("..", import.meta.url);

export const fileURLToPath = (url) => `/${decodeURIComponent(String(url).slice(ROOT.href.length))}`;
const urlOf = (path) => new URL(`.${path.split("/").map(encodeURIComponent).join("/")}`, ROOT);

export const cwd = () => "/";
export const isAbsolute = (path) => path.startsWith("/");
export function resolve(dir, path) {
  const parts = [];
  for (const part of `${dir}/${path}`.split("/")) if (part === "..") parts.pop();
    else if (part !== "" && part !== ".") parts.push(part);
  return `/${parts.join("/")}`;
}

const files = new Map(); // path → its bytes, or the Error that says why there are none
const asked = new Set(); // what builds wanted to read and `files` says nothing of

async function get(path) {
  try {
    const res = await fetch(urlOf(path));
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : new Error(res.status === 404 ? "this site has no such file" : `HTTP ${res.status}`);
  } catch (e) {
    return new Error(`no connection: ${e.message}`);
  }
}

/** Fetches the files that are not here yet; for one that cannot be had, reading it says why. */
export async function load(paths) {
  await Promise.all([...new Set(paths)].filter((path) => !files.has(path)).map(async (path) => files.set(path, await get(path))));
}

/** Fetches what builds asked for in vain → whether there was any such file. Never the same one twice, so a loop over it ends. */
export async function loadAsked() {
  const paths = [...asked];
  asked.clear();
  await load(paths);
  return paths.length > 0;
}

/** Lets the files that could not be had be tried again. */
export function forgetFailures() {
  for (const [path, file] of files) if (file instanceof Error) files.delete(path);
}

export function readBytes(path) {
  const file = files.get(path);
  if (file instanceof Uint8Array) return file;
  if (!file) asked.add(path);
  throw file ?? new Error("not loaded");
}
export const readText = (path) => new TextDecoder("utf-8", { ignoreBOM: true }).decode(readBytes(path));

export const toBase64 = (bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
export const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export const byteLength = (text) => new TextEncoder().encode(text).length;
/** null in a browser that cannot gzip (Safari before 16.4). */
export async function gzipLength(text) {
  if (typeof CompressionStream === "undefined") return null;
  let length = 0;
  const count = new WritableStream({ write(chunk) { length += chunk.length; } });
  await new Blob([text]).stream().pipeThrough(new CompressionStream("gzip")).pipeTo(count);
  return length;
}
/** Only a PNG avatar on a card needs it, and a site has no cards. */
export const inflate = () => { throw new Error("PNG avatars are not read in a browser"); };
