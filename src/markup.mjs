// Whether a preset's markup can stand in a banner. An SVG is XML: over one bare &
// or a tag left open a browser shows nothing of it at all.
const ASIDE = /<!--(?:(?!--)[^])*-->|<!\[CDATA\[[^]*?\]\]>/g;
const BARE = /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);)/i;
const TAG = /<(\/?)([a-z_][\w.:-]*)((?:\s+[\w.:-]+\s*=\s*(?:"[^<"]*"|'[^<']*'))*)\s*(\/?)>/iy;
const VALUE = /"[^"]*"|'[^']*'/g;

/** What keeps `markup`, or CSS, which stands in a <style>, from being well-formed by itself; null if nothing does. */
export function malformed(markup) {
  const text = markup.replace(ASIDE, "");
  const at = (i) => JSON.stringify(text.slice(i, i + 40));
  const bare = text.search(BARE);
  if (bare >= 0) return `a bare & at ${at(bare)}; write it &amp;`;
  const declares = text.includes("xmlns:"), open = [];
  for (let i = text.indexOf("<"); i >= 0; i = text.indexOf("<", TAG.lastIndex)) {
    TAG.lastIndex = i;
    const [tag, closes, name, given, alone] = TAG.exec(text) ?? [];
    if (!tag) return `no whole tag at ${at(i)}; attributes are name="value", and a < of the text is &lt;`;
    if (closes) {
      const last = open.pop();
      if (last !== name) return `${tag} ${last ? `where <${last}> is still open` : "that closes nothing"}`;
      continue;
    }
    if (!alone) open.push(name);
    const names = given && [name, ...given.replace(VALUE, "").split(/[\s=]+/).filter(Boolean)];
    const twice = names && names.find((n, k) => k && names.indexOf(n, 1) < k);
    if (/\b(?:undefined|NaN)\b/.test(given)) return `undefined or NaN in ${JSON.stringify(tag.slice(0, 80))}`;
    if (twice) return `${twice} given twice at ${at(i)}`;
    const foreign = !declares && (names || [name]).find((n) => n.includes(":") && !n.startsWith("xml:"));
    if (foreign) return `${foreign} at ${at(i)}, whose prefix is not declared${foreign === "xlink:href" ? "; write it href" : ""}`;
  }
  return open.length ? `<${open.at(-1)}> that is not closed` : null;
}
