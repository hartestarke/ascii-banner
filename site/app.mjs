// The sandbox: a config that is its own panel, the banner it makes, and for the
// value that is picked everything it can be, drawn on that banner.
import { at, built, drop, pack, unpack } from "./config.mjs";
import { generator } from "./generator.mjs";
import { KINDS, START, choose, complete, isNumeric, known, mend, print, shuffled, sourceOf } from "./knobs.mjs";
import { panel } from "./panel.mjs";
import { shelfOf } from "./shelves.mjs";
import { show } from "./stage.mjs";

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

// --- What the bar says. ---
let size = "", news;
/** Nothing = the size of the file. An error stays while it is one (`stay`), news goes by itself; `more` = a button after it. */
function say(words = "", { bad = false, stay = false, more = null } = {}) {
  clearTimeout(news);
  $("say").replaceChildren(words || size, ...(more ? [" ", more] : []));
  $("say").className = words ? (bad ? "bad" : "news") : "size";
  if (words && !stay) news = setTimeout(say, 4000);
}
say("loading", { stay: true });

const lost = () => say("the generator did not load: reload the page", { bad: true, stay: true });
const banner = generator(lost), tiles = generator(lost); // one for the banner, one for the shelf: neither waits for the other

// --- The config: `good` = the last that built, `past` and `future` = what undo and redo go back to, as text. ---
const { presets, error } = await banner({ ask: "presets" });
if (error) say(error, { bad: true, stay: true });
const ctx = { presets }, KEPT = "ascii-banner sandbox";
const start = () => complete(structuredClone(START), ctx);
let config = start(), good = config, past = [], future = [], broken = false;

const TOGETHER = 1000; // ms: changes of one value in a row are one step to undo
let last = { group: null, at: 0 };
/** `edit` changes the config or returns another; `how` = what draw() takes, and `group` = the value it is about. */
function change(edit, { group = null, ...how } = {}) {
  const before = JSON.stringify(config), now = performance.now();
  config = edit(config) ?? config;
  if (JSON.stringify(config) === before) return;
  if (!group || group !== last.group || now - last.at > TOGETHER) past.push(before);
  last = { group, at: now };
  future = [];
  draw(how);
}
function back(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(config));
  config = JSON.parse(from.pop());
  last = { group: null, at: 0 };
  settle();
  draw();
}
/** From where on a change is seen: a reveal from its start, an exit from just before it. */
const partOf = (path) => (path.startsWith("reveal.exit") ? "exit" : /^reveal\.(?!hold)/.test(path) ? "start" : null);
const set = (path, value, how) => change((c) => choose(c, path, value, ctx), { group: path, from: partOf(path), ...how });

let busy = false, wanted = null;
/** Builds the config as it is by then. `from` = see show(); `bound` = a value that cannot be is let go of; `picked` = the path of one for which others make room. */
async function draw({ from = null, bound = false, picked = null } = {}) {
  reprint();
  wanted = { from: from ?? wanted?.from, bound, picked };
  if (busy) return;
  busy = true;
  $("stage").ariaBusy = "true";
  while (wanted) {
    const { from: part, bound: lets, picked: path } = wanted, c = structuredClone(config);
    wanted = null;
    const slow = setTimeout(() => say("building", { stay: true }), 600);
    let made = await banner({ config: built(c) }), gone = [];
    for (let out; !made.ok && path && (out = mend(c, made.error, path, ctx));) {
      gone.push(out);
      made = await banner({ config: built(c) });
    }
    clearTimeout(slow);
    broken = !made.ok;
    if (made.ok) {
      if (gone.length && !wanted) config = structuredClone(c);
      good = c;
      size = `${Math.round(made.stats.rawBytes / 1024)} KB`;
      svg = made.svg;
      show(made, c.reveal, part);
      keep(c);
      lit(c);
      if (gone.length) say(`${gone.join(", ")} went: not with this ${path.split(".").pop()}`);
      else if (made.warnings.length) say(made.warnings[0], { stay: true });
      else say();
      if (gone.length) reprint();
    } else if (lets || !typing()) {
      if (!wanted) letGo();
      say(made.error, { bad: true });
    } else say(made.error, { bad: true, stay: true });
  }
  busy = false;
  $("stage").ariaBusy = "false";
}
let svg = null;
/** Back to the last config that built. */
function letGo() {
  config = structuredClone(good);
  broken = false;
  if (past.at(-1) === JSON.stringify(good)) past.pop();
  reprint();
}
const typing = () => $("config").contains(document.activeElement) && document.activeElement.type === "text";

/** The page takes the banner's accent, light enough for text on black. */
const accentOf = (c) => c.accent ?? presets.palettes[c.palette]?.accent;
const lit = (c) => document.documentElement.style.setProperty("--accent", `oklch(from ${accentOf(c)} max(l, .72) c h)`);

// --- The panel. ---
let knobs = new Map(); // path → its knob, for every value on the panel
let lines = [];
function reprint() {
  lines = print(config, ctx);
  knobs = new Map(lines.flatMap(({ parts }) => parts).filter((p) => p.path !== undefined).map((p) => [p.path, p.knob]));
  ui.print(lines, accentOf(config));
  $("undo").disabled = !past.length;
  if (!open.endsWith("+") && !knobs.has(open)) open = "field.preset";
  ui.pressed(open);
  stock();
}
const settle = () => ui.settle();
const valueAt = (path) => (path === "palette" ? config.palette ?? config.accent : at(config, path));

let hand = { path: null, value: null, at: 0 }; // where the wheel or a drag is, which can lie beyond what builds
const ui = panel($("config"), {
  open(path) { if (knobs.get(path)?.kind !== "text") reveal(path); },
  type(path, text) {
    const knob = knobs.get(path), value = KINDS[knob.kind].read(text, knob, presets);
    if (["name", "palette"].includes(knob.kind)) sift(text);
    if (value !== undefined && value !== valueAt(path)) set(path, value, { picked: knob.kind === "name" ? path : null });
    return value !== undefined;
  },
  step(path, n, scale) {
    const knob = knobs.get(path), now = performance.now(), from = hand.path === path && now - hand.at < TOGETHER ? hand.value : valueAt(path);
    const value = KINDS[knob.kind].step(from, n, knob, presets, scale);
    hand = { path, value, at: now };
    settle();
    set(path, value, { bound: true, picked: isNumeric(knob) ? null : path });
  },
  set(path, value) { set(path, value); },
  enter(path) {
    const line = /^taglines\.(\d+)/.exec(path), found = line ? null : shelf.tiles.filter((t) => !t.el.hidden && t.name.startsWith(sifted));
    if (line) {
      change((c) => { c.taglines.splice(Number(line[1]) + 1, 0, ""); });
      ui.focus(`taglines.${Number(line[1]) + 1}`);
    } else if (found?.length && sifted && !["number", "text"].includes(knobs.get(path).kind)) pick(found[0]);
    reprint();
    document.activeElement.select?.();
  },
  leave() {
    sift("");
    settle();
    if (broken && !busy) { letGo(); say(); } else reprint();
  },
  empty(path) {
    const i = Number(path.split(".")[1]);
    if (config.taglines.length < 2) return;
    change((c) => { c.taglines.splice(i, 1); });
    const to = `taglines.${Math.max(0, i - 1)}`;
    ui.focus(to) || ui.focus(`${to}.text`);
  },
  add(path) {
    const keys = shelfOf(`${path}+`, null, config, ctx).tiles;
    if (keys.length > 1) return reveal(`${path}+`);
    open = `${path}+`;
    pick(keys[0]);
  },
  more(path) {
    if (path === "taglines") {
      change((c) => { c.taglines.push(""); });
      return ui.focus(`taglines.${config.taglines.length - 1}`);
    }
    change((c) => { at(c, path).push(at(c, path).at(-1)); });
    reveal(`${path}.${at(config, path).length - 1}`);
  },
  drop(path) { change((c) => { drop(c, path); complete(c, ctx); }, { picked: path }); },
});

// --- The shelf: `open` = the path whose values are on it, or that of a block with a "+" after it, for the keys it could have. ---
let open = "field.preset", shelf = { key: null, tiles: [] }, sifted = "";
/** Puts the values of a path on the shelf, if they are anything to look at. */
function reveal(path) {
  if (!shelfOf(path, knobs.get(path), config, ctx)?.tiles.length) return;
  open = path;
  ui.pressed(open);
  stock();
}
function pick({ pick: choice, opens }) {
  const path = open;
  settle();
  change((c) => { choice(c); }, { from: partOf(opens ?? path), picked: opens ?? path });
  if (opens) reveal([...knobs.keys()].find((p) => p === opens || p.startsWith(`${opens}.`)) ?? path);
}
function stock() {
  const { size: s, tiles: all } = shelfOf(open, knobs.get(open), config, ctx), key = JSON.stringify([open, all.map((t) => t.name)]);
  if (shelf.key !== key) {
    for (const t of shelf.tiles) { seen.unobserve(t.el); URL.revokeObjectURL(t.url); }
    shelf = { key, tiles: all.map(({ name }) => {
      const box = make("div"), t = { name, box, want: null, has: null, seen: false, url: "" };
      t.el = make("button", { type: "button", className: "tile", onclick: () => pick(t) }, box, make("span", { textContent: name }));
      return t;
    }) };
    $("shelf").style.setProperty("--ratio", `${s.width} / ${s.height}`);
    $("shelf").replaceChildren(...shelf.tiles.map((t) => t.el));
    $("shelf").scrollTo(0, 0);
    for (const t of shelf.tiles) seen.observe(t.el);
  }
  shelf.tiles.forEach((t, i) => {
    Object.assign(t, { pick: all[i].pick, opens: all[i].opens, want: JSON.stringify(all[i].config) });
    if (all[i].now && t.el.ariaPressed !== "true") t.el.scrollIntoView({ block: "nearest", inline: "nearest" });
    t.el.ariaPressed = String(all[i].now);
  });
  paint();
}
/** Leaves on the shelf what has `text` in its name, or all if nothing has. */
function sift(text) {
  sifted = text.trim().toLowerCase();
  const exact = shelf.tiles.some((t) => t.name === sifted), any = !exact && shelf.tiles.some((t) => t.name.includes(sifted));
  for (const t of shelf.tiles) t.el.hidden = any && !t.name.includes(sifted);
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
    t.el.classList.toggle("none", !made.ok && !t.url); // it cannot be, as things are; a picture it had stays
    if (!made.ok || !t.el.isConnected) continue;
    URL.revokeObjectURL(t.url);
    t.url = URL.createObjectURL(new Blob([made.svg], { type: "image/svg+xml" }));
    t.box.replaceChildren(make("img", { alt: "", src: t.url }));
  }
  painting = false;
}

// --- The bar. ---
$("shuffle").onclick = () => change((c) => shuffled(c, ctx), { from: "start", picked: "tagline.font" });
$("undo").onclick = () => back(past, future);
$("reset").onclick = () => change(start, { from: "start" });
addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "z" && !e.shiftKey) back(past, future);
  else if (key === "y" || key === "z") back(future, past);
  else return;
  e.preventDefault(); // a field's own undo knows of its letters only
});

const clip = async (text, words) => {
  try {
    await navigator.clipboard.writeText(text);
    say(words);
  } catch {
    say("the browser keeps its clipboard closed", { bad: true });
  }
};
$("copy").onclick = () => clip(sourceOf(print(built(broken ? good : config), ctx)), "banner.config.mjs is in the clipboard");
$("link").onclick = () => clip(`${location.href.split("#")[0]}#${pack(built(broken ? good : config))}`, "a link to this banner is in the clipboard");
const framed = self !== top; // a page inside another is seldom let download, and its address is not the one in the bar
if (framed) {
  $("save").textContent = "copy svg";
  $("link").hidden = true;
}
$("save").onclick = () => {
  if (!svg) return;
  if (framed) return clip(svg, "banner.svg is in the clipboard");
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  make("a", { download: "banner.svg", href: url }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  const alt = good.taglines.map((l) => (typeof l === "string" ? l : l.text)).join(", ").replace(/\s+/g, " ").replace(/[&"<>]/g, "");
  const tag = `<img src="banner.svg" width="${good.size?.width ?? 880}" alt="${alt}">`;
  say(tag, { stay: true, more: make("button", { type: "button", textContent: "copy", onclick: () => clip(tag, "it is in the clipboard, for the README") }) });
};

// --- What was here before, or came with a link. ---
function keep(c) {
  try { localStorage.setItem(KEPT, JSON.stringify(c)); } catch { /* a private window, or a frame without storage */ }
}
function kept() {
  try { return JSON.parse(localStorage.getItem(KEPT)); } catch { return null; }
}
/** Takes the config of the address, if it has one: undo goes back to one's own. */
function arrive() {
  const linked = location.hash.length > 1 && known(unpack(location.hash.slice(1)), ctx);
  if (!linked) return false;
  history.replaceState(null, "", location.pathname + location.search); // or a reload would bring it back over one's own changes
  change(() => linked, { from: "start" });
  return true;
}
const mine = known(kept(), ctx);
if (mine) config = mine;
lit(config);
if (!arrive()) draw({ from: "start" });
addEventListener("hashchange", arrive);
if (!framed && matchMedia("(hover: hover)").matches) ui.focus("taglines.0");
