// The sandbox: a config that is its own panel, the banner it makes, and for the
// value that is picked everything it can be, drawn on that banner.
import { at, below, built, drop, lineIn, linesOf, pack, textOf, unpack } from "./config.mjs";
import { editor } from "./editor.mjs";
import { generator } from "./generator.mjs";
import { KINDS, MANY, START, choose, complete, isNumeric, known, mend, print, remember, shuffled, smaller, sourceOf, wrongWith } from "./knobs.mjs";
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
const NEWS = 5000; // ms
let size = "", news = null;
/** Nothing = the size of the file. News goes by itself, and nothing does not end it; what `stay`s goes when something else is said. `more` = a button after it. */
function say(words = "", { bad = false, stay = false, more = null } = {}) {
  if (!words && news !== null) return;
  clearTimeout(news);
  news = null;
  $("say").replaceChildren(words || size, ...(more ? [" ", more] : []));
  $("say").className = words ? (bad ? "bad" : "news") : "size";
  $("say").title = words;
  if (words && !stay) news = setTimeout(() => { news = null; say(); }, NEWS);
}
say("loading", { stay: true });

const lost = () => say("the generator did not load: reload the page", { bad: true, stay: true });
const banner = generator(lost), tiles = generator(lost); // one for the banner, one for the shelf: neither waits for the other
const { presets, error } = await banner({ ask: "presets" });
if (error) say(error, { bad: true, stay: true });

// --- The config, and what is on show of it. ---
// `ctx` = what choose() and the shelf know besides: options as they were tuned, and the last reveal that moved. An edit can be
// applied again later, so it keeps the one it was made with: what is new goes into a new object.
let ctx = { presets, tuned: {}, moving: null };
const start = () => complete(structuredClone(START), ctx);
const SLOW = 600; // ms, a build one may wonder about
let slow;
const wonder = () => { slow = setTimeout(() => say("building", { stay: true }), SLOW); };
let busy = false, wanted = null;
/** Something to take away: it waits until what is typed is settled and the banner of it is built. */
const taking = (take) => () => {
  ui.finish();
  if (busy) wanted = take;
  else take();
};
const edit = editor({
  build: (c) => banner({ config: built(c) }),
  hurry: () => banner.hurry(),
  mend: (c, wrong, path) => mend(c, wrong, path, ctx),
  start,
  on: {
    print: () => reprint(),
    busy(is) {
      clearTimeout(slow);
      busy = is;
      $("stage").ariaBusy = String(is);
      if (is) return wonder();
      const take = wanted;
      wanted = null;
      take?.();
    },
    show(made, c, from) {
      clearTimeout(slow);
      wonder(); // the next one is being built, if there is one: or else busy() ends it at once
      size = `${Math.round(made.stats.rawBytes / 1024)} KB`;
      show(made, c.reveal, from);
      lit(c);
      if (c.reveal.preset !== "none") ctx = { ...ctx, moving: c.reveal };
    },
    said(words, how) {
      const [warning] = edit.made?.warnings ?? [];
      if (words || !warning) say(words, how);
      else say(warning, { stay: true });
    },
    kept(c, { visiting }) {
      keep(c);
      if (!visiting) clean();
    },
  },
});
/** From where on a change is seen: a reveal from its start, an exit from just before it. */
const partOf = (path) => (path.startsWith("reveal.exit") ? "exit" : /^reveal\.(?!hold)/.test(path) ? "start" : null);
function set(path, value, how) {
  const now = ctx;
  edit.change((c) => choose(c, path, value, now), { path, from: partOf(path), ...how });
}

/** The page takes the banner's accent, light enough for text on black. */
const accentOf = (c) => c.accent ?? presets.palettes[c.palette].accent;
const lit = (c) => document.documentElement.style.setProperty("--accent", `oklch(from ${accentOf(c)} max(l, .72) c h)`);

// --- The panel. ---
let knobs = new Map(), blocks = new Set(); // path → its knob, for every value on the panel; blocks = the paths that take another key
function reprint() {
  ctx = { ...ctx, tuned: remember(edit.whole, ctx.tuned) };
  const lines = print(edit.config, ctx), parts = lines.flatMap((line) => line.parts);
  knobs = new Map(parts.filter((p) => p.path !== undefined).map((p) => [p.path, p.knob]));
  blocks = new Set(parts.filter((p) => p.add !== undefined).map((p) => p.add));
  ui.print(lines, accentOf(edit.config));
  $("undo").disabled = !edit.canUndo;
  $("redo").disabled = !edit.canRedo;
  stock();
}
const valueAt = (path) => (path === "palette" ? edit.config.palette ?? edit.config.accent : at(edit.config, path));
/** The texts of the banner, in order: the path of each. */
const texts = () => [...knobs.keys()].filter((path) => lineIn(path) && knobs.get(path).kind === "text");
const COARSE = matchMedia("(pointer: coarse)"); // a finger: a field in focus brings the keyboard over the page

const ui = panel($("config"), {
  open(path) {
    edit.enter(path);
    if (knobs.get(path)?.kind !== "text") reveal(path);
  },
  type(path, text) {
    const knob = knobs.get(path);
    if (!knob) return true;
    const value = KINDS[knob.kind].read(text, knob, presets);
    if (["name", "palette"].includes(knob.kind)) sift(text);
    if (value !== undefined && value !== valueAt(path)) set(path, value, { typed: true, picked: knob.kind === "name" ? path : null });
    return value !== undefined;
  },
  step(path, n, scale) {
    const knob = knobs.get(path);
    if (!knob) return;
    ui.finish({ stay: true });
    set(path, KINDS[knob.kind].step(valueAt(path), n, knob, presets, scale), { picked: isNumeric(knob) ? null : path });
  },
  set,
  enter(path, wrong) {
    const knob = knobs.get(path);
    if (knob?.kind === "text" && lineIn(path)) return under(path);
    // What is no value may be the beginning of one.
    const found = wrong && sifted && shelf.tiles.find((t) => !t.el.hidden && t.name.startsWith(sifted));
    if (found) pick(found, { stay: true });
    else leave(path, wrong);
    edit.enter(path);
    document.activeElement.select?.();
  },
  leave,
  cancel(path) { edit.leave(path, { wrong: true }); sift(""); reprint(); },
  empty(path) {
    const line = lineIn(path), all = texts(), i = all.indexOf(path);
    if (!line || all.length < 2) return;
    edit.change((c) => { drop(c, line); });
    ui.focus(texts()[Math.max(0, i - 1)], { end: true });
  },
  add(path) {
    const to = `${path}+`, keys = stockOf(to)?.tiles ?? [];
    if (keys.length === 1) { open = to; return pick(keys[0]); }
    reveal(to);
    if (!COARSE.matches) shelf.tiles[0]?.el.focus({ preventScroll: true });
  },
  more(path) {
    if (path === "taglines") {
      edit.change((c) => { c.taglines.push(""); });
      return ui.focus(texts().at(-1));
    }
    edit.change((c) => { at(c, path).push(at(c, path).at(-1)); });
    reveal(`${path}.${at(edit.config, path).length - 1}`);
  },
  below: (path) => under(path),
  drop(path) { edit.change((c) => { drop(c, path); complete(c, ctx); }, { picked: path }); },
});
let hush = false;
/** Ends what is being typed, and if it is no value says nothing of it: something else is wanted. → whether it was none. */
function abandon(how) {
  hush = true;
  const wrong = ui.finish(how);
  hush = false;
  return wrong;
}
/** `wrong` = what stands in the field and is no value. */
function leave(path, wrong) {
  const knob = knobs.get(path);
  sift("");
  edit.leave(path, { wrong: wrong !== null });
  if (wrong !== null && knob && !hush) say(wrongWith(path, wrong, knob, presets), { bad: true });
  reprint();
}
function under(path) {
  let to;
  if (linesOf(edit.config.taglines[path.split(".")[1]]).length >= MANY) return;
  edit.change((c) => { to = below(c, path, smaller(c, ctx)); });
  ui.focus(to);
}

// --- The shelf: `open` = the path whose values are on it, or that of a block with a "+" after it, for the keys it could have. ---
let open = "field.preset", shelf = { key: null, tiles: [] }, sifted = "";
const stockOf = (path) => ((path.endsWith("+") ? blocks.has(path.slice(0, -1)) : knobs.has(path)) ? shelfOf(path, knobs.get(path), edit.whole, ctx) : null);
/** Puts the values of a path on the shelf, if they are anything to look at. */
function reveal(path) {
  if (!stockOf(path)?.tiles.length) return;
  open = path;
  stock();
}
function pick({ pick: choice, opens }, how) {
  const path = opens ?? open;
  abandon(how);
  sift("");
  edit.change((c) => { choice(c); }, { path, from: partOf(path), picked: path, apart: true });
  if (!opens) return;
  const added = [...knobs.keys()].find((p) => p === opens || p.startsWith(`${opens}.`));
  if (added && (COARSE.matches || !ui.focus(added))) reveal(added);
}
function stock() {
  let found = stockOf(open);
  if (!found?.tiles.length) found = stockOf(open = "field.preset"); // what was open is gone
  ui.mark(open);
  const { size: s, tiles: all } = found, key = JSON.stringify([open, all.map((t) => t.name)]), held = shelf.key !== key && $("shelf").contains(document.activeElement);
  if (shelf.key !== key) {
    for (const t of shelf.tiles) { seen.unobserve(t.el); URL.revokeObjectURL(t.url); }
    sifted = "";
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
  if (held) (shelf.tiles.find((t) => t.el.ariaPressed === "true") ?? shelf.tiles[0]).el.focus({ preventScroll: true }); // the tile the keyboard was on is gone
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
$("shelf").addEventListener("keydown", (e) => {
  const tile = e.target.closest(".tile"), all = shelf.tiles.map((t) => t.el).filter((el) => el.checkVisibility()), i = all.indexOf(tile);
  if (i < 0) return;
  if (e.key === "Escape") document.getElementById(open)?.focus();
  else {
    const here = tile.getBoundingClientRect(), middle = (el) => { const r = el.getBoundingClientRect(); return Math.hypot(r.x - here.x, r.y - here.y); };
    const side = { ArrowDown: (r) => r.top >= here.bottom, ArrowUp: (r) => r.bottom <= here.top }[e.key];
    const to = side ? all.filter((el) => side(el.getBoundingClientRect())).sort((a, b) => middle(a) - middle(b))[0] : { ArrowRight: all[i + 1], ArrowLeft: all[i - 1] }[e.key];
    if (!to && !/^Arrow/.test(e.key)) return;
    to?.focus();
  }
  e.preventDefault();
});

// --- The bar. ---
$("shuffle").onclick = () => {
  abandon();
  const next = shuffled(edit.config, ctx);
  edit.change(() => structuredClone(next), { from: "start", picked: "tagline.font" });
};
$("undo").onclick = () => { if (!abandon({ stay: true })) edit.undo(); }; // a wrong value is what there is to undo
$("redo").onclick = () => { abandon({ stay: true }); edit.redo(); };
$("reset").onclick = () => {
  abandon();
  ctx = { ...ctx, tuned: {} };
  edit.change(start, { from: "start" });
};
addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const key = /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : { KeyZ: "z", KeyY: "y" }[e.code]; // by its place where the layout is not a latin one
  if (key === "z" && !e.shiftKey) $("undo").onclick();
  else if (key === "y" || key === "z") $("redo").onclick();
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
$("copy").onclick = taking(() => clip(sourceOf(print(built(edit.whole), ctx)), "banner.config.mjs is in the clipboard"));
$("link").onclick = taking(() => clip(`${location.href.split("#")[0]}#${pack(built(edit.whole))}`, "a link to this banner is in the clipboard"));
const framed = self !== top; // a page inside another is seldom let download, and its address is not the one in the bar
if (framed) {
  $("save").textContent = "copy svg";
  $("link").hidden = true;
}
$("save").onclick = taking(() => {
  if (!edit.made) return;
  const { svg } = edit.made, { taglines, size: { width } = { width: 880 } } = edit.whole;
  if (framed) return clip(svg, "banner.svg is in the clipboard");
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  make("a", { download: "banner.svg", href: url }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  const alt = taglines.map((t) => linesOf(t).map(textOf).join(" ")).join(", ").replace(/\s+/g, " ").replace(/[&"<>]/g, "").trim();
  const tag = `<img src="banner.svg" width="${width}" alt="${alt}">`;
  say(tag, { stay: true, more: make("button", { type: "button", textContent: "copy", onclick: () => clip(tag, "it is in the clipboard, for the README") }) });
});

// --- What was here before, or came with a link. ---
const KEPT = "ascii-banner sandbox";
function keep(c) {
  try { localStorage.setItem(KEPT, JSON.stringify(c)); } catch { /* a private window, or a frame without storage */ }
}
function kept() {
  try { return JSON.parse(localStorage.getItem(KEPT)); } catch { return null; }
}
/** Takes a link's config out of the address, or a reload would bring it back over one's own changes. */
const clean = () => { if (location.hash) history.replaceState(null, "", location.pathname + location.search); };
/** Shows the config of the address, if it has one. One's own stays kept until that is changed, and undo goes back to it. */
function arrive() {
  if (location.hash.length < 2) return;
  const linked = known(unpack(location.hash.slice(1)), ctx);
  if (linked) {
    abandon({ stay: true });
    return edit.open(linked, { visiting: true });
  }
  clean();
  say("no banner in this link: it may have been cut off", { bad: true });
}
edit.open(known(kept(), ctx) ?? start());
arrive();
lit(edit.config);
addEventListener("hashchange", arrive);
if (!framed && matchMedia("(hover: hover)").matches) ui.focus(texts()[0], { all: true });
