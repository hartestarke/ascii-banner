// A config as the page edits it: plain data, read and written by path, "field.options.size".

export const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
export const at = (o, path) => (path === "" ? o : path.split(".").reduce((v, key) => v?.[key], o));

/** What a value given in short stands for: a line of text alone is { text }. */
const LONG = { "taglines.N": "text" };
const longOf = (path) => LONG[path.replace(/\d+/, "N")];

export function put(o, path, value) {
  const keys = path.split("."), last = keys.pop();
  let v = o;
  keys.forEach((key, i) => {
    const long = longOf(keys.slice(0, i + 1).join("."));
    if (long && !isObj(v[key])) v[key] = { [long]: v[key] };
    v = v[key] ??= {};
  });
  v[last] = value;
}

/** Takes a key or an item out. A block it leaves empty goes too, and one that is back to its short form gets it. */
export function drop(o, path) {
  const cut = path.lastIndexOf("."), above = path.slice(0, Math.max(0, cut)), key = path.slice(cut + 1), v = at(o, above);
  if (Array.isArray(v)) return void v.splice(Number(key), 1);
  delete v[key];
  if (!above) return;
  const left = Object.keys(v), long = longOf(above);
  if (!left.length) drop(o, above);
  else if (long && left.length === 1 && left[0] === long) put(o, above, v[long]);
}

export const textOf = (line) => (isObj(line) ? line.text : line);
/** The config a banner is built of: without the lines nobody has written yet. */
export const built = (c) => ({ ...c, taglines: c.taglines.filter((line) => textOf(line).trim() !== "") });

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
