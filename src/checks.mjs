// What is said of a wrong value, and how: the errors a user can fix, and checks
// that throw them with the path of the key at fault.

/** A problem the user can fix in their config or invocation (CLI exit 1). */
export class ConfigError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = "ConfigError";
  }
}

/**
 * A plugin's code threw or broke its contract. The message names the plugin, the
 * kind and the preset, which are its `plugin`, `kind` and `preset` as well;
 * `cause` = what the plugin threw, null if it threw nothing.
 */
export class PluginError extends ConfigError {
  constructor(message, { plugin, kind, preset, cause = null }) {
    super(message, { cause });
    this.name = "PluginError";
    Object.assign(this, { plugin, kind, preset });
  }
}

const OWN = [...["./", "../bin/"].map((dir) => new URL(dir, import.meta.url).href), "node:"];
/** Whether a line of a stack is a place in the tool or in Node, not in a plugin or a config. */
export const isOwn = (line) => OWN.some((own) => line.includes(own));
/** The stack of an error in a plugin's or a config's code down to the last line that is not the tool's or Node's; null without one. */
export function stackOf(e) {
  const lines = String(e?.stack ?? "").split("\n");
  const last = lines.findLastIndex((line) => /^\s+at /.test(line) && !isOwn(line));
  return last < 0 ? null : lines.slice(0, last + 1).join("\n");
}

// C0 controls other than tab, LF and CR, and DEL: XML 1.0 forbids the former.
const CONTROL_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFE\uFFFF]/;

export const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
export const describe = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "string" ? JSON.stringify(v) : typeof v);
/** typeof, with arrays told apart from objects: the type names NULLABLE uses. */
export const kind = (v) => (Array.isArray(v) ? "array" : typeof v);

/** The edits that make one word of another: a letter added, dropped or replaced, or two neighbours swapped. */
function edits(a, b) {
  let before, row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]), swapped ? before[j - 2] + 1 : Infinity);
    }
    [before, row] = [row, next];
  }
  return row[b.length];
}

const LETTERS_PER_EDIT = 3; // with more edits than one in so many letters it is another word, not a slip
/** The end of an error about `v`, which is none of `names`: the closest of them, "" if none is close. Case does not count. */
export function didYouMean(v, names) {
  if (typeof v !== "string") return "";
  let best = null, least = Infinity;
  for (const name of names.filter((n) => typeof n === "string")) {
    const most = Math.floor(Math.max(v.length, name.length) / LETTERS_PER_EDIT);
    if (Math.abs(v.length - name.length) > most) continue; // `v` can be a text of any length
    const n = edits(v.toLowerCase(), name.toLowerCase());
    if (n <= most && n < least) [best, least] = [name, n];
  }
  return best === null ? "" : `; did you mean ${JSON.stringify(best)}?`;
}

export function check(ok, path, msg) {
  if (!ok) throw new ConfigError(`${path}: ${msg}`);
}
export const expectObject = (v, path, hint = "") => check(isObj(v), path, `expected an object, got ${describe(v)}${hint}`);
export const positive = (v, path) => check(v > 0, path, `must be > 0, got ${v}`);
export const nonNeg = (v, path) => check(v >= 0, path, `must be >= 0, got ${v}`);
export const unit = (v, path) => check(v >= 0 && v <= 1, path, `must be within [0, 1], got ${v}`);
export const fraction = (v, path) => check(v > 0 && v <= 1, path, `must be within (0, 1], got ${v}`);
export const int = (v, path, min, hint) =>
  check(Number.isInteger(v) && (min == null || v >= min), path,
    `must be an integer${min == null ? "" : ` >= ${min}`}${hint ? ` (${hint})` : ""}, got ${v}`);
/** A number from `min` to `max`, or beyond `above` and short of `below`, whichever of them are given; `integer` = a whole one. */
export function within(v, path, { min, max, above, below, integer = false }, hint) {
  const ok = Number.isFinite(v) && (!integer || Number.isInteger(v)) && !(v < min || v > max || v <= above || v >= below);
  const bounds = min !== undefined && max !== undefined ? [`from ${min} to ${max}`]
    : [min !== undefined && `at least ${min}`, above !== undefined && `above ${above}`, max !== undefined && `at most ${max}`, below !== undefined && `below ${below}`].filter(Boolean);
  check(ok, path, `must be ${[...(integer ? ["an integer"] : []), bounds.join(" and ")].join(" ")}${hint ? ` (${hint})` : ""}, got ${v}`);
}
export const oneOf = (v, path, values, hint = "") =>
  check(values.includes(v), path, `must be one of ${values.map((x) => JSON.stringify(x)).join(", ")}, got ${JSON.stringify(v)}${hint}${didYouMean(v, values)}`);
export const hexColour = (v, path) =>
  check(typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v), path, `must be a #rrggbb hex colour, got ${describe(v)}`);
export const plainText = (v, path) =>
  check(!CONTROL_CHARS.test(v), path, `must not contain control characters (not allowed in XML), got ${describe(v)}`);
export const colourList = (v, path, min, max) => {
  check(v.length >= min && v.length <= max, path, `must hold ${min} to ${max} #rrggbb colours, got ${v.length}`);
  v.forEach((x, i) => hexColour(x, `${path}[${i}]`));
};
/** A KEYWORD_OR_PX value: one of `keywords`, or a number of px that `px(v)` accepts, as `range` words it. */
export const keywordOrPx = (v, path, keywords, px, range) =>
  typeof v === "number"
    ? check(px(v), path, `must be ${range}, got ${v}`)
    : check(keywords.includes(v), path, `must be ${keywords.map((k) => JSON.stringify(k)).join(", ")} or ${range}, got ${describe(v)}${didYouMean(v, keywords)}`);
export const finite = (v, path) => {
  if (typeof v === "number" && !Number.isFinite(v)) throw new ConfigError(`${path}: expected a finite number, got ${v}`);
  return v;
};
