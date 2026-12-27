// Markup of one row of banded cells, shared by the field and the reveals that
// draw cells of their own. Rows repeat by the thousand, so every byte counts.

// `>` too: a literal "]]>" is not allowed in XML character data.
export const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Element of a run inside a <text>. Without an href <a> is a plain inline
 * container that draws like <tspan>, and its tags are half as long. It takes
 * no x or y: a run that is placed on its own still needs a <tspan>. So does one
 * filled with a gradient: WebKit (Safari) draws nothing of it inside an <a>.
 */
export const RUN = "a";
export const runIn = (gradient) => (gradient ? "tspan" : RUN);

/**
 * A row as markup: `at` = the <text>'s position attributes, `chars` its glyphs
 * (" " = blank), `bands` their bands (-1 = blank), `cls` + band the class of a
 * fill, `run` the element of a run, runIn() of that fill. It takes the shorter of two encodings, both glyph-exact and x-free
 * (white-space:pre advances through the spaces): one <text> per band, or runs
 * in one <text>. The runs keep no glyph in the bare <text>: Firefox places a
 * glyph in a child 1/60 px off one directly in <text>, flipping its pixel snap.
 */
export function bandedRow(at, chars, bands, cls, run = RUN) {
  const count = [];
  for (const b of bands) if (b >= 0) count[b] = (count[b] ?? 0) + 1;
  const perBand = Array.from(count, (n, b) => {
    if (!n) return "";
    const s = chars.map((c, i) => (bands[i] === b ? c : " ")).join("").trimEnd();
    return `<text class="${cls}${b}"${at}>${esc(s)}</text>`;
  }).join("");
  const base = Array.from(count, (n) => n ?? 0).reduce((m, n, b, all) => (n > all[m] ? b : m), 0); // ties → the dimmer band
  const open = (b) => (b === base ? `<${run}>` : `<${run} class="${cls}${b}">`);
  let body = "", band = -1, gap = "";
  chars.forEach((c, i) => {
    const b = bands[i];
    if (b < 0) return void (gap += c);
    if (b === band) body += gap;
    else body += band < 0 ? open(b) + gap : `</${run}>${gap}${open(b)}`;
    band = b;
    gap = "";
    body += esc(c);
  });
  const runs = `<text class="${cls}${base}"${at}>${body}</${run}></text>`;
  // Both encodings carry each glyph once, so string length ranks UTF-8 bytes too.
  return perBand.length <= runs.length ? perBand : runs;
}
