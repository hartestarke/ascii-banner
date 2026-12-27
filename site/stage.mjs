// The banner on a page that is white on one side and dark on the other, with a
// dithered seam one can move.
const $ = (id) => document.getElementById(id);
const root = $("banner").attachShadow({ mode: "open" });
// Chromium rounds the advances of text to whole px in a page, though not in an <img>. In Safari the cure takes a gradient off the letters.
const EVEN = navigator.vendor.startsWith("Google") ? "text{text-rendering:geometricPrecision!important}" : "";
const TALLEST = 0.42; // of the window
const LEAD = 400; // ms before an exit

let since = null, letters = []; // since = when the banner on show began

/** Puts a banner on. `from` = "start", "exit" for just before a line leaves, or else where the one before was, on a line that is there. */
export function show({ svg, stats }, { seconds, hold, exit }, from) {
  const clock = since === null ? 0 : performance.now() - since;
  // The fonts of scripts beyond ASCII: a rule in a shadow tree is not read for them.
  for (const face of letters) document.fonts.delete(face);
  letters = [...svg.matchAll(/@font-face\{font-family:(B\d+);src:(url\([^)]+\))/g)].map(([, name, src]) => new FontFace(name, src));
  for (const face of letters) document.fonts.add(face);
  const [w, h] = stats.size.split("x").map(Number);
  $("banner").style.cssText = `aspect-ratio:${w}/${h};width:min(100%, ${w}px, ${(TALLEST * 100 * w) / h}vh)`;
  // Safari takes seconds to take thousands of rows down from the first to the last, and no time the other way round.
  for (const row of [...root.querySelectorAll("text")].reverse()) row.remove();
  root.innerHTML = `<style>svg{display:block;width:100%;height:auto}${EVEN}</style>${svg}`;
  const slot = (seconds + hold) * 1000, come = seconds * 1000, into = clock % slot;
  const ms = from === "start" ? 0 : from === "exit" ? Math.max(0, slot - (exit.seconds ?? 0) * 1000 - LEAD)
    : since !== null && into > come && into < slot - 2000 ? clock : come + 50;
  for (const a of root.querySelector("svg").getAnimations({ subtree: true })) a.currentTime = ms;
  since = performance.now() - ms;
}

// Bayer's threshold matrix between white and dark.
const PIXEL = 4, BAND = 12; // px a dot, dots across the seam
const bayer = (x, y) => { let v = 0; for (let b = 0; b < 3; b++) v |= ((((x ^ y) >> b) & 1) << (2 * (2 - b) + 1)) | (((y >> b) & 1) << (2 * (2 - b))); return (v + 0.5) / 64; };
function ground() {
  const el = $("ground"), { width, height } = $("stage").getBoundingClientRect(), w = Math.ceil(width / PIXEL), h = Math.ceil(height / PIXEL), g = el.getContext("2d");
  Object.assign(el, { width: w, height: h });
  Object.assign(el.style, { width: `${w * PIXEL}px`, height: `${h * PIXEL}px` });
  const css = getComputedStyle(document.documentElement), seam = ($("split").value / 100) * (w + 2 * BAND) - BAND;
  $("grip").style.left = `${Math.max(24, Math.min(width - 24, seam * PIXEL))}px`;
  g.fillStyle = css.getPropertyValue("--light");
  g.fillRect(0, 0, w, h);
  g.fillStyle = css.getPropertyValue("--dark");
  for (let x = Math.max(0, Math.floor(seam - BAND / 2)); x < w; x++) {
    const share = (x - seam) / BAND + 0.5;
    if (share >= 1) { g.fillRect(x, 0, w - x, h); break; }
    for (let y = 0; y < h; y++) if (bayer(x & 7, y & 7) < share) g.fillRect(x, y, 1, 1);
  }
}
$("split").oninput = ground;
new ResizeObserver(ground).observe($("stage"));
