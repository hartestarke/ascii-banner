// The config as a panel. Whatever is lit in it is a field: type into it, turn the
// wheel over it or press the up and down arrows, and drag a number sideways. With
// shift a step is ten times as long, with alt a tenth.
import { KINDS, isNumeric } from "./knobs.mjs";

const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};
const PX = 6; // of a drag that make a step
const NOTCH = 100, LINES = 3; // px, or lines, a mouse's wheel turns by a notch, which is a step; a busy browser gives several as one
const GESTURE = 250; // ms without a turn of the wheel that end one
const COARSE = matchMedia("(pointer: coarse)");
const scaleOf = (e) => (e.shiftKey ? 10 : e.altKey ? 0.1 : 1);

/**
 * `act` = what the page does: open(path), type(path, text) → whether that is a value,
 * step(path, n, scale), set(path, value), enter(path), leave(path), add(path), more(path), drop(path).
 * → { print(lines), focus(path), mark(path, bad) }
 */
export function panel(el, act) {
  let fields = new Map(), shape = null; // path → { box, input, swatch, part }; shape = all but the values
  const pathOf = (target) => target.closest?.("[data-path]")?.dataset.path;

  function field(part) {
    const { path, knob, value } = part, quoted = typeof value === "string", key = path.split(".").pop();
    const input = make("input", { id: path, type: "text", spellcheck: false, autocomplete: "off", autocapitalize: "off", ariaLabel: path });
    if (knob.kind === "number" && !(knob.min < 0) && knob.min !== undefined) input.inputMode = "decimal"; // a keypad for that has no minus
    const swatch = knob.kind === "colour" || knob.kind === "palette" ? make("input", { type: "color", tabIndex: -1, ariaLabel: `${key}: pick a colour` }) : null;
    const box = make("span", { className: `v ${knob.kind}` }, ...(swatch ? [swatch] : []), ...(quoted ? ['"', input, '"'] : [input]));
    box.dataset.path = path;
    fields.set(path, { box, input, swatch, part });
    return box;
  }
  function write(path, value, hue) {
    const f = fields.get(path), text = KINDS[f.part.knob.kind].write(value);
    f.part.value = value;
    if (f.input.value !== text) f.input.value = text;
    fit(f.input);
    f.box.classList.remove("bad");
    if (f.swatch) f.swatch.value = String(hue ?? value).toLowerCase();
  }
  /** A field is as wide as its text: field-sizing does it where a glyph can take two columns. */
  const fit = (input) => { input.style.width = `${Math.max(input.closest(".text") ? 4 : 1, [...input.value].length)}ch`; };

  const button = (part) => {
    const [what, words] = part.drop !== undefined ? ["drop", "-"] : [part.add !== undefined ? "add" : "more", ["+", ...(part.words ? [part.words] : [])].join(" ")];
    const b = make("button", { type: "button", className: what, textContent: words, ariaLabel: what === "drop" ? `Take out ${part.drop}` : null, onclick: () => act[what](part[what]) });
    b.id = `${part[what]}${what === "drop" ? "-" : "+"}`;
    return b;
  };

  /** A line of the panel: it breaks between `key: value,` and the next, never inside one. */
  function line({ indent, parts }) {
    const row = make("div");
    let text = "", piece = null;
    const flush = (last) => {
      const mark = piece ? /^\S*/.exec(text)[0] : "", end = last ? text.length : text.length - /(\S+: |\S*)$/.exec(text)[0].length, from = Math.max(mark.length, end);
      piece?.append(mark);
      row.append(text.slice(mark.length, from));
      const start = text.slice(from);
      text = "";
      return start;
    };
    for (const part of parts) {
      if (typeof part === "string") { text += part; continue; }
      if (part.lead) text += part.lead;
      const node = part.path !== undefined ? field(part) : button(part);
      if (part.drop !== undefined && piece && text === part.lead) { piece.append(text, node); text = ""; continue; } // stays with what it takes out
      row.append(piece = make("span", { className: "whole" }, flush(false), node));
    }
    flush(true);
    row.style.setProperty("--in", indent);
    return row;
  }

  /** `hue` = the colour of the palette, for its swatch. */
  function print(lines, hue) {
    const now = JSON.stringify(lines.map(({ indent, parts }) => [indent, parts.map((p) => (typeof p === "string" ? p : p.path !== undefined ? [p.path, p.knob.kind, typeof p.value] : p))]));
    if (now !== shape) {
      const { activeElement: was } = document, id = el.contains(was) ? was.id : null, marked = id && was.type === "text" ? [was.selectionStart, was.selectionEnd] : null, typed = marked && was.value;
      shape = now;
      fields = new Map();
      rebuilding = true;
      el.replaceChildren(...lines.map(line));
      const again = id && document.getElementById(id);
      again?.focus({ preventScroll: true });
      rebuilding = false;
      if (again && marked && again.type === "text") { again.value = typed; again.setSelectionRange(...marked); }
    }
    for (const { parts } of lines) for (const p of parts) if (p.path !== undefined) {
      const f = fields.get(p.path);
      f.part = p;
      if (typing === p.path && f.input === document.activeElement) fit(f.input); // as it is being typed
      else write(p.path, p.value, p.path === "palette" ? hue : undefined);
    }
  }
  let rebuilding = false, typing = null; // typing = the path of the field that is being typed into

  // --- Typing. ---
  el.addEventListener("focusin", ({ target }) => {
    const path = pathOf(target);
    if (rebuilding || path === undefined || target.type !== "text") return;
    if (!target.closest(".text")) target.select();
    act.open(path);
  });
  el.addEventListener("focusout", ({ target }) => {
    const path = pathOf(target);
    if (rebuilding || path === undefined || target.type !== "text") return;
    typing = null;
    if (COARSE.matches) target.readOnly = false;
    act.leave(path);
  });
  el.addEventListener("input", ({ target }) => {
    const path = pathOf(target);
    if (target.type === "color") return act.set(path, target.value.toUpperCase());
    typing = path;
    fit(target);
    fields.get(path).box.classList.toggle("bad", !act.type(path, target.value));
  });
  el.addEventListener("keydown", (e) => {
    const path = pathOf(e.target);
    if (path === undefined || e.isComposing || e.target.type !== "text") return;
    const by = { ArrowUp: 1, ArrowDown: -1 }[e.key], { knob } = fields.get(path).part, input = e.target;
    if (by && knob.kind !== "text") {
      typing = null;
      act.step(path, isNumeric(knob) ? by : -by, scaleOf(e));
      fields.get(path)?.input.select();
    } else if (e.key === "Enter") {
      typing = null;
      act.enter(path);
    } else if (e.key === "Escape") {
      typing = null;
      act.leave(path);
      input.blur();
    } else if (e.key === "Backspace" && !input.value && knob.kind === "text" && /^taglines\.\d+(\.text)?$/.test(path)) act.empty(path);
    else return;
    e.preventDefault();
  });

  // --- Dragging a number, clicking into any field. ---
  let drag = null, dragged = false, fresh = false; // fresh = the press was on a field that was not being typed into
  el.addEventListener("pointerdown", (e) => {
    const path = pathOf(e.target), f = fields.get(path);
    dragged = false;
    fresh = Boolean(f) && !e.button && e.target !== f.swatch && f.input !== document.activeElement;
    if (!fresh) return;
    drag = { path, x: e.clientX, n: 0, number: isNumeric(f.part.knob) };
    // On a phone the first tap on a name shows what there is; the second is to type.
    if (COARSE.matches && ["name", "palette", "colour"].includes(f.part.knob.kind)) f.input.readOnly = true;
  });
  el.addEventListener("mousedown", (e) => { if (fresh) e.preventDefault(); }); // or the browser marks text meanwhile
  addEventListener("pointermove", (e) => {
    if (!drag?.number) return;
    const n = Math.round((e.clientX - drag.x) / PX);
    if (n === drag.n) return;
    act.step(drag.path, n - drag.n, scaleOf(e));
    fields.get(drag.path)?.box.classList.add("held");
    drag.n = n;
    dragged = true;
  });
  const end = () => {
    if (drag) fields.get(drag.path)?.box.classList.remove("held");
    drag = null;
  };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
  el.addEventListener("click", (e) => {
    const f = fields.get(pathOf(e.target));
    if (!f || e.target === f.swatch || dragged) return;
    if (!fresh) {
      if (!f.input.readOnly) return;
      f.input.readOnly = false;
      rebuilding = true; // the same field, now with a keyboard
      f.input.blur();
      rebuilding = false;
    }
    f.input.focus({ preventScroll: true });
  });

  // --- The wheel. A turn that began beside a value scrolls on over it, one that began on a value stays with it. ---
  // So does the next, if the mouse was not moved: a value can get narrower and slip away under it.
  let turn = { at: -Infinity, path: undefined, sum: 0, x: 0, y: 0 };
  el.addEventListener("wheel", (e) => {
    if (e.ctrlKey) return; // zooms the page
    const { clientX: x, clientY: y } = e, stays = turn.path !== undefined && x === turn.x && y === turn.y;
    if (!stays && e.timeStamp - turn.at > GESTURE) {
      const path = pathOf(e.target);
      turn = { path: fields.has(path) && fields.get(path).part.knob.kind !== "text" ? path : undefined, sum: 0, x, y };
    }
    turn.at = e.timeStamp;
    if (turn.path === undefined || !fields.has(turn.path)) return;
    e.preventDefault();
    turn.sum += ((e.deltaY || e.deltaX) * (e.deltaMode ? NOTCH / LINES : 1)) / NOTCH; // with shift a wheel turns sideways
    const n = Math.round(turn.sum); // a finger on a touchpad gets there bit by bit
    if (!n) return;
    turn.sum = 0;
    typing = null;
    act.step(turn.path, isNumeric(fields.get(turn.path).part.knob) ? -n : n, scaleOf(e));
  }, { passive: false });

  return {
    print,
    focus(path) { const f = fields.get(path); f?.input.focus({ preventScroll: false }); return !!f; },
    has: (path) => fields.has(path),
    pressed(path) { for (const [p, { box }] of fields) box.classList.toggle("open", p === path); for (const b of el.querySelectorAll("button")) b.classList.toggle("open", b.id === path); },
    settle() { typing = null; },
  };
}
