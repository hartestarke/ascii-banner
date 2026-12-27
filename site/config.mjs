// A config as the page edits it: plain data, read and written by path, "field.options.size".

export const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
export const at = (o, path) => (path === "" ? o : path.split(".").reduce((v, key) => (v !== null && typeof v === "object" ? v[key] : undefined), o));
/** The path an error is about, as the page writes it: "taglines[0].font: ..." → taglines.0.font; null = about none. */
export const pathIn = (error) => /^([\w.[\]]+): /.exec(error)?.[1].replace(/\[(\d+)\]/g, ".$1") ?? null;

// --- Taglines: each a line, or a list of lines one under the other. A line is its text, or { text, ... } with a look of its own. ---
/** The path of the line a path leads into, "taglines.0" or "taglines.0.1"; undefined = into none. */
export const lineIn = (path) => /^taglines(\.\d+){1,2}(?=\.|\+|$)/.exec(path)?.[0];
const isLine = (path) => lineIn(path) === path;
export const textOf = (line) => (isObj(line) ? line.text : line);
export const linesOf = (tagline) => (Array.isArray(tagline) ? tagline : [tagline]);
/** Whether `test` holds for the look of any line that has one of its own. */
export const anyLine = (c, test) => c.taglines.some((tagline) => linesOf(tagline).some((line) => isObj(line) && test(line)));
/** The config a banner is built of: without the lines nobody has written yet. */
export function built(c) {
  const taglines = c.taglines.map((t) => linesOf(t).filter((line) => textOf(line).trim() !== "")).filter((lines) => lines.length);
  return { ...c, taglines: taglines.map((lines) => (lines.length > 1 ? lines : lines[0])) };
}

export function put(o, path, value) {
  const keys = path.split("."), last = keys.pop();
  let v = o;
  keys.forEach((key, i) => {
    if (typeof v[key] === "string" && isLine(keys.slice(0, i + 1).join("."))) v[key] = { text: v[key] };
    v = v[key] ??= {};
  });
  v[last] = value;
}

/** Takes a key or an item out. A block it leaves empty goes too, and what could be written shorter then is. */
export function drop(o, path) {
  const cut = path.lastIndexOf("."), above = path.slice(0, Math.max(0, cut)), key = path.slice(cut + 1), v = at(o, above);
  if (Array.isArray(v)) {
    v.splice(Number(key), 1);
    if (isLine(above) && v.length === 1) put(o, above, v[0]);
    return;
  }
  delete v[key];
  if (!above) return;
  const left = Object.keys(v);
  if (!left.length) drop(o, above);
  else if (isLine(above) && left.length === 1 && left[0] === "text") put(o, above, v.text);
}
/** Puts a line with a `look` under the one `path` leads into → the path of its text. */
export function below(o, path, look) {
  const [, tagline, i = 0] = lineIn(path).split(".").map(Number), lines = linesOf(o.taglines[tagline]);
  o.taglines[tagline] = [...lines.slice(0, i + 1), { text: "", ...look }, ...lines.slice(i + 1)];
  return `taglines.${tagline}.${i + 1}.text`;
}

// --- In a link: the config as JSON in base64url, whose letters all go into a URL's hash. ---
export const pack = (c) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(c)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** What pack() packed, or null: a link can hold anything. */
export function unpack(text) {
  try {
    const c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (ch) => ch.charCodeAt(0))));
    return isObj(c) ? c : null;
  } catch {
    return null;
  }
}
