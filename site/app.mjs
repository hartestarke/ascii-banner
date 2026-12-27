// The sandbox: a config that is its own panel, the banner it makes, and for the
// value that is picked everything it can be, drawn on that banner.
const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

// --- The generator, in workers: one for the banner, one for the tiles, so that neither waits for the other. ---
function generator() {
  const worker = new Worker(new URL("./worker.mjs", import.meta.url), { type: "module" }), waiting = new Map();
  let last = 0;
  worker.onerror = () => say("the generator did not load: reload the page", "bad");
  worker.onmessage = ({ data }) => {
    waiting.get(data.id)?.(data);
    waiting.delete(data.id);
  };
  return (request) => new Promise((done) => {
    waiting.set(++last, done);
    worker.postMessage({ id: last, ...request });
  });
}
const banner = generator(), tiles = generator();

// --- The config. `shown` is what the page has; what is copied is what one sees. ---
const SCENES = ["blackhole", "eye", "tornado", "jellyfish", "fire", "solid"]; // which stand beside the text
const BESIDE = { x: 0, fill: 0.5 }, ACROSS = { x: 0.5, fill: 0.84 };
const FINE = { cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8 }; // the cells the scenes are drawn for, which they do not ask for by themselves
const fieldOf = (preset) => ({ preset, ...(SCENES.includes(preset) && FINE), options: {} });
const START = {
  taglines: ["your project"],
  palette: "lagoon",
  tagline: { font: "sans", ...ACROSS, knockout: 8, depth: 0 },
  field: { preset: "honeycomb", options: {} },
  reveal: { preset: "decrypt", seconds: 1.8, hold: 5.2, exit: { preset: "dissolve" } },
};
let presets, config = structuredClone(START), good = config, picked = "field.preset"; // `good` = the last that built
const past = [];

const at = (o, path) => path.split(".").reduce((v, key) => v?.[key], o);
const put = (o, path, value) => {
  const keys = path.split("."), last = keys.pop();
  keys.reduce((v, key) => (v[key] ??= {}), o)[last] = value;
};
/** `config` with every option of its field written out, but those that work themselves out. */
const whole = (c) => {
  const all = { ...presets.fields[c.field.preset]?.options, ...c.field.options };
  return { ...c, field: { ...c.field, options: Object.fromEntries(Object.entries(all).filter(([, v]) => v !== null)) } };
};

/** Changes the config; `again` = the banner starts over, or its reveal would not be seen; `bound` = back to what built if this does not. */
function change(edit, { again = false, step = true, bound = false } = {}) {
  if (step) past.push(JSON.stringify(config));
  edit(config);
  $("undo").disabled = !past.length;
  draw(again, bound);
}
const pick = (path, value) => change((c) => {
  put(c, path, value);
  if (path === "field.preset") {
    c.field = fieldOf(value);
    const scene = SCENES.includes(value);
    if (scene !== (c.tagline.fill === BESIDE.fill)) Object.assign(c.tagline, scene ? BESIDE : ACROSS);
  }
}, { again: path.startsWith("reveal") });

// --- What can be picked: names, and the small banner each is shown on. ---
const SMALL = { width: 384, height: 108 }, LOW = { width: 420, height: 90 };
/** The names of `all`, those of `first` in front. */
const led = (first, all) => [...first, ...all.filter((n) => !first.includes(n))];
const FIRST = ["honeycomb", "helix", "labyrinth", "mosaic", "ridges", "braid", "scales", "strings", "currents", "aurora", ...SCENES]; // what is new and what is drawn, before the soft shades
const still = (c, own) => ({ ...c, size: SMALL, ...own, reveal: { preset: "none" }, field: { ...(own.field ?? c.field), fps: 0, alpha: { lo: 0.45, hi: 1 } } });
const text = (c) => [c.taglines.find((t) => t.trim()) ?? "text"];
const flat = (c, own = {}) => ({ palette: c.palette, taglines: text(c), size: LOW, field: { preset: "none" }, tagline: { font: c.tagline.font, fill: 0.9, maxHeight: 0.8 }, reveal: { preset: "none" }, ...own });
const SHELVES = {
  "field.preset": { names: () => led(FIRST, Object.keys(presets.fields)), size: SMALL, tile: (c, name) => still(c, { field: fieldOf(name), taglines: [], tagline: {} }) },
  palette: { names: () => Object.keys(presets.palettes), size: SMALL, tile: (c, name) => still(c, { palette: name, taglines: text(c) }) },
  "tagline.font": { names: () => led(Object.keys(presets.fonts).filter((n) => presets.fonts[n].kind === "outline"), Object.keys(presets.fonts)), size: LOW, tile: (c, name) => flat(c, { tagline: { font: name, fill: 0.9, maxHeight: 0.8 } }) },
  "reveal.preset": { names: () => [...Object.keys(presets.reveals)], size: LOW, tile: (c, name) => flat(c, { reveal: { preset: name, seconds: 1.4, hold: 1.4 } }) },
  "reveal.exit.preset": { names: () => ["none", ...Object.keys(presets.exits).filter((n) => n !== "none")], size: LOW, tile: (c, name) => flat(c, { reveal: { preset: "none", seconds: 0.5, hold: 2.5, exit: { preset: name, seconds: 1.8 } } }) },
};

let shelf = { key: null, tiles: [] };
function openShelf() {
  const { names, size, tile } = SHELVES[picked];
  if (shelf.key !== picked) {
    shelf = { key: picked, tiles: names().map((name) => {
      const box = make("div"), el = make("button", { type: "button", className: "tile", onclick: () => pick(picked, name) }, box, make("span", { textContent: name }));
      return { name, el, box, want: null, has: null, seen: false };
    }) };
    $("shelf").style.setProperty("--ratio", `${size.width} / ${size.height}`);
    $("shelf").replaceChildren(...shelf.tiles.map((t) => t.el));
    $("shelf").scrollTo(0, 0);
    for (const t of shelf.tiles) seen.observe(t.el);
  }
  for (const t of shelf.tiles) {
    t.want = JSON.stringify(tile(config, t.name));
    const mine = at(config, picked) === t.name;
    if (mine && t.el.ariaPressed !== "true") t.el.scrollIntoView({ block: "nearest", inline: "nearest" });
    t.el.ariaPressed = String(mine);
  }
  paint();
}
const seen = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    const t = shelf.tiles.find((x) => x.el === target);
    if (t) t.seen = isIntersecting;
  }
  paint();
}, { root: $("shelf"), rootMargin: "200px" });

let painting = false;
/** Draws the tiles one after another, those in sight only, each as the config has it by then. */
async function paint() {
  if (painting) return;
  painting = true;
  for (let t; (t = shelf.tiles.find((x) => x.seen && x.want !== x.has));) {
    const { want } = t, made = await tiles({ config: JSON.parse(want) });
    t.has = want;
    if (!made.ok) continue; // the picture it had stays
    const old = t.box.querySelector("img")?.src;
    t.box.replaceChildren(make("img", { alt: "", src: URL.createObjectURL(new Blob([made.svg], { type: "image/svg+xml" })) }));
    if (old) URL.revokeObjectURL(old);
  }
  painting = false;
}

// --- The banner on its page. ---
const root = $("banner").attachShadow({ mode: "open" });
// Chromium rounds the advances of text to whole px in a page, though not in an <img>. In Safari the cure takes a gradient off the letters.
const EVEN = navigator.vendor.startsWith("Google") ? "text{text-rendering:geometricPrecision!important}" : "";
let now = null, busy = false, stale = null, letters = [];

async function draw(again = false, bound = false) {
  print();
  if (presets) openShelf();
  stale = { again: again || stale?.again, bound };
  if (busy) return;
  busy = true;
  while (stale) {
    const { again: start, bound: back } = stale, wanted = structuredClone(config);
    stale = null;
    const made = await banner({ config: wanted });
    if (made.ok) {
      good = wanted;
      show(made, wanted, start);
    } else if (back) { // a number stops where the tool says no
      config = structuredClone(good);
      stale = null;
      print();
      openShelf();
    }
    say(made.ok ? `${Math.round(made.stats.rawBytes / 1024)} KB` : made.error, made.ok ? "size" : "bad");
  }
  busy = false;
}

function show(made, c, again) {
  const clock = now ? performance.now() - now.since : 0, { seconds, hold } = c.reveal;
  // The fonts of scripts beyond ASCII: a rule in a shadow tree is not read for them.
  for (const face of letters) document.fonts.delete(face);
  letters = [...made.svg.matchAll(/@font-face\{font-family:(B\d+);src:(url\([^)]+\))/g)].map(([, name, src]) => new FontFace(name, src));
  for (const face of letters) document.fonts.add(face);
  root.innerHTML = `<style>svg{display:block;width:100%;height:auto}${EVEN}</style>${made.svg}`;
  // A change shows on a line that is there: where it was, or just after it has come.
  const slot = (seconds + hold) * 1000, into = clock % slot, ms = again ? 0 : now && into > seconds * 1000 && into < slot - 2000 ? clock : seconds * 1000 + 50;
  for (const a of root.querySelector("svg").getAnimations({ subtree: true })) a.currentTime = ms;
  now = { svg: made.svg, since: performance.now() - ms };
  const accent = presets?.palettes[c.palette]?.accent;
  if (accent) document.documentElement.style.setProperty("--accent", lifted(accent));
}
/** The banner's accent, light enough for text on black. */
const lifted = (hex) => `oklch(from ${hex} max(l, .72) c h)`;

let size = "", news;
/** `kind`: "size" is what the bar says when it has nothing to tell, "bad" an error, which stays; news goes after a while. */
function say(words, kind = "") {
  clearTimeout(news);
  if (kind === "size") size = words;
  Object.assign($("say"), { textContent: words, className: kind });
  if (!kind) news = setTimeout(() => say(size, "size"), 3000);
}

// --- The config as text. ---
const choice = (path) => make("button", {
  type: "button", className: "v", id: path, textContent: JSON.stringify(at(config, path)), ariaExpanded: String(picked === path),
  onclick: () => { picked = path; print(); openShelf(); $(path).focus({ preventScroll: true }); },
});

/** A number one drags, or steps with the arrow keys, by `step` and between `least` and `most`. */
function number(path, value, step, least = -Infinity, most = Infinity) {
  const el = make("button", { type: "button", className: "v num", id: path, textContent: value, role: "spinbutton", ariaValueNow: value, ariaLabel: path.split(".").pop() });
  const near = (v) => +Math.min(most, Math.max(least, Math.round(v / step) * step)).toFixed(3);
  const set = (v, first) => change((c) => put(c, path, v), { step: first, again: path === "reveal.seconds", bound: true });
  el.onpointerdown = (e) => {
    const from = e.clientX, start = value;
    let last = value, moved = false;
    const move = ({ clientX }) => {
      const v = near(start + Math.round((clientX - from) / 6) * step);
      if (v === last) return;
      set(v, !moved);
      [last, moved] = [v, true];
      $(path)?.classList.add("held");
    };
    const up = () => { removeEventListener("pointermove", move); $(path)?.classList.remove("held"); };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up, { once: true });
    addEventListener("pointercancel", up, { once: true });
  };
  el.onkeydown = (e) => {
    const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const v = near(value + by * step);
    if (v !== value) set(v, true);
    $(path)?.focus();
  };
  return el;
}
const stepOf = (v) => (Number.isInteger(v) ? 1 : 10 ** (Math.floor(Math.log10(Math.abs(v))) - 1));

/** A line of the panel, `parts` being text and values: it breaks between `key: value,` and the next, never inside one. */
const line = (indent, ...parts) => {
  const el = make("div");
  let text = "", piece = null;
  const flush = (key) => {
    const mark = piece ? /^\S*/.exec(text)[0] : "", end = text.length - (key ? /(\S+: |\S*)$/.exec(text)[0].length : 0);
    piece?.append(mark);
    el.append(text.slice(mark.length, Math.max(mark.length, end)));
    const start = text.slice(Math.max(mark.length, end));
    text = "";
    return start;
  };
  for (const part of parts) {
    if (typeof part === "string") { text += part; continue; }
    const key = flush(true);
    el.append(piece = make("span", { className: "whole" }, key, part));
  }
  flush(false);
  el.style.setProperty("--in", indent);
  return el;
};

function words() {
  const parts = config.taglines.flatMap((words, i) => {
    const el = make("input", { className: "text", id: `line${i}`, value: words, spellcheck: false, ariaLabel: `Line ${i + 1}`, size: Math.max(4, words.length) });
    el.oninput = () => { el.size = Math.max(4, el.value.length); change((c) => { c.taglines[i] = el.value; }, { step: false }); };
    el.onfocus = () => { past.push(JSON.stringify(config)); };
    el.onkeydown = (e) => {
      if (e.key === "Enter") { change((c) => c.taglines.splice(i + 1, 0, "")); $(`line${i + 1}`).focus(); }
      if (e.key === "Backspace" && !el.value && config.taglines.length > 1) { e.preventDefault(); change((c) => c.taglines.splice(i, 1)); $(`line${Math.max(0, i - 1)}`).focus(); }
    };
    return ['"', el, '", '];
  });
  return [...parts, make("button", { type: "button", className: "add", textContent: "+ line", onclick: () => { change((c) => c.taglines.push("")); $(`line${config.taglines.length - 1}`).focus(); } })];
}

function options() {
  const all = whole(config).field.options, keys = Object.keys(all);
  return keys.flatMap((key, i) => {
    const v = all[key], path = `field.options.${key}`;
    return [`${key}: `, typeof v === "number" ? number(path, v, stepOf(presets.fields[config.field.preset].options[key] || 1)) : make("span", { textContent: JSON.stringify(v) }), i < keys.length - 1 ? ", " : ""];
  });
}

/** The panel. */
function print() {
  const { tagline: t, reveal: r, field: f } = config, focus = document.activeElement, marked = focus?.classList.contains("text") && [focus.selectionStart, focus.selectionEnd];
  $("config").replaceChildren(
    line(0, "export default {"),
    line(1, "taglines: [", ...words(), "],"),
    line(1, "palette: ", choice("palette"), ","),
    line(1, "tagline: {"),
    line(2, "font: ", choice("tagline.font"), ", depth: ", number("tagline.depth", t.depth, 1, 0), ", knockout: ", number("tagline.knockout", t.knockout, 1, 0), ","),
    line(2, "x: ", number("tagline.x", t.x, 0.05, 0, 1), ", fill: ", number("tagline.fill", t.fill, 0.02, 0.1, 1), ","),
    line(1, "},"),
    line(1, "field: {"),
    line(2, "preset: ", choice("field.preset"), ","),
    ...(f.cells ? [line(2, `cells: "${f.cells}", fontSize: ${f.fontSize}, rowPitch: ${f.rowPitch}, fps: ${f.fps}, loopSeconds: ${f.loopSeconds},`)] : []),
    ...(presets ? [line(2, "options: { ", ...options(), " },")] : []),
    line(1, "},"),
    line(1, "reveal: {"),
    line(2, "preset: ", choice("reveal.preset"), ", seconds: ", number("reveal.seconds", r.seconds, 0.1, 0.1), ", hold: ", number("reveal.hold", r.hold, 0.1, 0), ","),
    line(2, "exit: { preset: ", choice("reveal.exit.preset"), " },"),
    line(1, "},"),
    line(0, "};"),
  );
  const again = focus?.id && $(focus.id);
  if (!again) return;
  again.focus({ preventScroll: true });
  if (marked) again.setSelectionRange(...marked);
}

// --- The ground: Bayer's threshold matrix between white and dark. ---
const PIXEL = 4, BAND = 12; // px a dot, dots across the seam
const bayer = (x, y) => { let v = 0; for (let b = 0; b < 3; b++) v |= ((((x ^ y) >> b) & 1) << (2 * (2 - b) + 1)) | (((y >> b) & 1) << (2 * (2 - b))); return (v + 0.5) / 64; };
function ground() {
  const el = $("ground"), { width, height } = $("stage").getBoundingClientRect(), w = Math.ceil(width / PIXEL), h = Math.ceil(height / PIXEL), g = el.getContext("2d");
  Object.assign(el, { width: w, height: h });
  Object.assign(el.style, { width: `${w * PIXEL}px`, height: `${h * PIXEL}px` });
  const css = getComputedStyle(document.documentElement), seam = ($("split").value / 100) * (w + 2 * BAND) - BAND;
  $("grip").style.left = `${Math.max(20, Math.min(width - 20, seam * PIXEL))}px`;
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

// --- The bar. ---
const any = (list) => list[Math.floor(Math.random() * list.length)];
const other = (names, now) => any(names.filter((n) => n !== now));
$("shuffle").onclick = () => change((c) => {
  const preset = other(Object.keys(presets.fields).filter((n) => n !== "none"), c.field.preset), scene = SCENES.includes(preset);
  c.palette = other(Object.keys(presets.palettes), c.palette);
  c.field = fieldOf(preset);
  Object.assign(c.tagline, scene ? BESIDE : ACROSS, { font: any(Object.entries(presets.fonts).filter(([, f]) => f.kind === "outline").map(([n]) => n)), depth: any([0, 0, 0, 3]) });
  c.reveal.preset = any(Object.keys(presets.reveals).filter((n) => !["none", "infall"].includes(n)));
  c.reveal.exit = { preset: any(Object.keys(presets.exits).filter((n) => n !== "infall")) };
}, { again: true });
$("undo").onclick = () => {
  config = JSON.parse(past.pop());
  $("undo").disabled = !past.length;
  draw();
};
const source = () => `export default ${JSON.stringify(whole(config), null, 2).replace(/^(\s*)"([A-Za-z_$][\w$]*)":/gm, "$1$2:")};\n`;
const clip = async (text, name) => {
  try {
    await navigator.clipboard.writeText(text);
    say(`${name} is in the clipboard`);
  } catch {
    say("the browser keeps its clipboard closed", "bad");
  }
};
$("copy").onclick = () => clip(source(), "banner.config.mjs");
const framed = self !== top; // a page inside another is seldom let download
if (framed) $("save").textContent = "copy svg";
$("save").onclick = async () => {
  if (!now) return;
  if (framed) return clip(now.svg, "banner.svg");
  const link = make("a", { download: "banner.svg", href: URL.createObjectURL(new Blob([now.svg], { type: "image/svg+xml" })) });
  link.click();
  say('<img src="banner.svg" width="880" alt="' + config.taglines.join(", ").replace(/[&"<]/g, "") + '">');
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

draw();
if (!framed && matchMedia("(hover: hover)").matches) $("line0").select();
({ presets } = await tiles({ ask: "presets" }));
draw();
