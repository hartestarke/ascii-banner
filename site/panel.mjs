// The config as a panel. Whatever is lit in it is a field: type into it, turn the
// wheel over it or press the up and down arrows, and drag a number sideways. With
// shift a step is ten times as long, with alt a tenth.
import { KINDS, LONGEST, isNumeric } from "./knobs.mjs";

const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};
const PX = 6; // of a drag that make a step
const NOTCH = 100, LINES = 3; // px, or lines, a mouse's wheel turns by a notch, which is a step; a busy browser gives several as one
const GESTURE = 250; // ms without a turn of the wheel that end one
const SLACK = 3; // px a hand on the wheel may push the mouse
const CLICK = 60; // ms after a press within which its click comes
const COARSE = matchMedia("(pointer: coarse)");
const HOW = { number: "type, turn the wheel or drag", name: "type or turn the wheel", colour: "type or turn the wheel", palette: "type or turn the wheel" };
const BUTTONS = { drop: "-", add: "+", more: "+", below: "/" }; // what its id has after the path
const scaleOf = (e) => (e.shiftKey ? 10 : e.altKey ? 0.1 : 1);

/**
 * `act` = what the page does: open(path); type(path, text) → whether that is a value; step(path, n, scale);
 * set(path, value); enter(path, wrong), leave(path, wrong), wrong = the text in the field where it is no value, or null;
 * cancel(path); empty(path); and add, more, below, drop(path) for the buttons.
 */
export function panel(el, act) {
  let fields = new Map(), shape = null; // path → { box, input, swatch, part }; shape = all but the values
  let typing = null, rebuilding = false; // typing = the path of the field that is being typed into
  const pathOf = (target) => target.closest?.("[data-path]")?.dataset.path;
  const ruler = document.body.appendChild(make("span", { className: "ruler", ariaHidden: "true" }));

  // --- What a panel built anew would break waits: a click that is not over, an open colour picker. ---
  let pressed = false, picking = false, waiting = null, left = [], timer;
  const settled = () => {
    if (!pressed) for (const leave of left.splice(0)) act.leave(...leave);
    if (waiting && !pressed && !picking) print(...waiting);
  };
  const release = () => { clearTimeout(timer); pressed = false; settled(); };
  addEventListener("pointerdown", () => { clearTimeout(timer); pressed = true; }, true);
  addEventListener("pointerup", () => { timer = setTimeout(release, CLICK); }, true);
  addEventListener("click", () => setTimeout(release), true);
  addEventListener("pointercancel", release);
  addEventListener("blur", release);
  /** It can build the panel anew, so the focus has to arrive where it goes first. */
  const leave = (path, wrong) => { left.push([path, wrong]); setTimeout(settled); };
  /**
   * Ends what is being typed before something else is done; `stay` = with the cursor where it is. Not left to the
   * browser: Safari leaves the focus in a field when a button is pressed. → whether what was typed was no value.
   */
  function finish({ stay = false } = {}) {
    const input = document.activeElement, path = el.contains(input) && input.type === "text" ? pathOf(input) : undefined, wrong = path === undefined ? null : wrongIn(path);
    typing = null;
    if (path !== undefined && !stay) input.blur();
    else if (wrong !== null) left.push([path, wrong]);
    const any = left.some(([, text]) => text !== null);
    release();
    if (stay && wrong !== null && fields.has(path)) act.open(path);
    return any;
  }

  function field(part) {
    const { path, knob, value } = part, quoted = typeof value === "string", key = path.split(".").pop();
    const input = make("input", { id: path, type: "text", spellcheck: false, autocomplete: "off", autocapitalize: "off", ariaLabel: path, ...(knob.kind === "text" && { maxLength: LONGEST }) });
    if (knob.kind === "number" && knob.min >= 0) input.inputMode = "decimal"; // a keypad for that has no minus
    const swatch = knob.kind === "colour" || knob.kind === "palette" ? make("input", { type: "color", tabIndex: -1, ariaLabel: `${key}: pick a colour` }) : null;
    const box = make("span", { className: `v ${knob.kind}`, title: HOW[knob.kind] ?? "" }, ...(swatch ? [swatch] : []), ...(quoted ? ['"', input, '"'] : [input]));
    box.dataset.path = path;
    fields.set(path, { box, input, swatch, part });
    return box;
  }
  function write({ part, input, box, swatch }, value, hue) {
    const text = KINDS[part.knob.kind].write(value), colour = String(hue ?? value).toLowerCase();
    if (input.value !== text) input.value = text;
    fit(input);
    box.classList.remove("bad");
    if (swatch && swatch.value !== colour) swatch.value = colour;
  }
  /** A field is as wide as its text, in which some scripts take two columns a letter. */
  function fit(input) {
    const least = input.closest(".text") ? 4 : 1;
    if (/^[ -~]*$/.test(input.value)) return void (input.style.width = `${Math.max(least, input.value.length)}ch`);
    ruler.textContent = input.value;
    input.style.width = `max(${least}ch, ${Math.ceil(ruler.getBoundingClientRect().width)}px)`;
  }

  const button = (part) => {
    const what = Object.keys(BUTTONS).find((key) => part[key] !== undefined), path = part[what];
    return make("button", { type: "button", id: path + BUTTONS[what], className: what, onclick() { finish(); act[what](path); },
      textContent: what === "drop" ? "×" : ["+", ...(part.words ? [part.words] : [])].join(" "), ariaLabel: what === "drop" ? `Take out ${path}` : null });
  };

  /** A line of the panel: it breaks between `key: value,` and the next, never inside one. */
  function line({ indent, parts }) {
    const row = make("div");
    let text = "", piece = null;
    /** Puts the text out → its end, which goes with what comes next: a key, or for a "×" the bracket it takes out. */
    const flush = (tail) => {
      const mark = piece ? /^\S*/.exec(text)[0] : "", end = text.length - tail.exec(text)[0].length, from = Math.max(mark.length, end);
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
      row.append(piece = make("span", { className: "whole" }, flush(part.drop !== undefined ? /\S*\s*$/ : /(\S+: |\S*)$/), node));
    }
    flush(/$/);
    row.style.setProperty("--in", indent);
    return row;
  }
  const buttons = () => [...el.querySelectorAll("button")];

  let opened;
  function mark() {
    for (const [path, { box }] of fields) box.classList.toggle("open", path === opened);
    for (const b of buttons()) b.classList.toggle("open", b.id === opened);
  }

  function rebuild(lines) {
    const { activeElement: was } = document, id = el.contains(was) ? was.id : null, marked = id && was.type === "text" ? [was.selectionStart, was.selectionEnd] : null, typed = marked && was.value, nth = id ? buttons().indexOf(was) : -1, order = [...fields.keys()];
    fields = new Map();
    rebuilding = true;
    el.replaceChildren(...lines.map(line));
    mark();
    const again = id && (document.getElementById(id) ?? buttons()[Math.min(nth, buttons().length - 1)]);
    again?.focus({ preventScroll: true });
    rebuilding = false;
    if (again && marked) { again.value = typed; again.setSelectionRange(...marked); }
    if (!marked || again) return;
    typing = null;
    leave(id, null);
    // The field is gone, and nobody has said where to go: the last one before it that is still there.
    const near = order.slice(0, order.indexOf(id)).findLast((path) => fields.has(path));
    if (near && !COARSE.matches) setTimeout(() => { if (document.activeElement === document.body) fields.get(near)?.input.focus({ preventScroll: true }); });
  }
  /** `hue` = the colour of the palette, for its swatch. */
  function print(lines, hue) {
    const now = JSON.stringify(lines.map(({ indent, parts }) => [indent, parts.map((p) => (typeof p === "string" ? p : p.path !== undefined ? [p.path, p.knob.kind, typeof p.value] : p))]));
    waiting = now !== shape && (pressed || picking) ? [lines, hue] : null;
    if (now !== shape && !waiting) {
      shape = now;
      rebuild(lines);
    }
    for (const { parts } of lines) for (const p of parts) {
      const f = p.path !== undefined && fields.get(p.path);
      if (!f || f.part.knob.kind !== p.knob.kind) continue; // it comes with the panel that waits
      f.part = p;
      if (typing === p.path && f.input === document.activeElement) fit(f.input); // as it is being typed
      else write(f, p.value, p.path === "palette" ? hue : undefined);
    }
  }

  // --- Typing. ---
  const wrongIn = (path) => { const f = fields.get(path); return f?.box.classList.contains("bad") ? f.input.value : null; };
  el.addEventListener("focusin", ({ target }) => {
    const path = pathOf(target);
    if (rebuilding || path === undefined || target.type !== "text") return;
    if (!target.closest(".text")) target.select();
    act.open(path);
  });
  el.addEventListener("focusout", ({ target }) => {
    const path = pathOf(target);
    if (rebuilding || path === undefined) return;
    if (target.type === "color") return void picked();
    typing = null;
    if (COARSE.matches) target.readOnly = false;
    leave(path, wrongIn(path));
  });
  el.addEventListener("input", ({ target }) => {
    const path = pathOf(target);
    if (target.type === "color") {
      picking = true;
      return act.set(path, target.value.toUpperCase());
    }
    typing = path;
    fit(target);
    fields.get(path).box.classList.toggle("bad", !act.type(path, target.value));
  });
  const picked = () => { picking = false; settled(); };
  el.addEventListener("change", ({ target }) => { if (target.type === "color") picked(); });
  el.addEventListener("keydown", (e) => {
    const path = pathOf(e.target);
    if (path === undefined || e.isComposing || e.keyCode === 229 || e.target.type !== "text") return; // 229 = Safari's word for a key that ends a composition
    const by = { ArrowUp: 1, ArrowDown: -1 }[e.key], { knob } = fields.get(path).part, input = e.target;
    if (by && knob.kind !== "text") {
      typing = null;
      act.step(path, isNumeric(knob) ? by : -by, scaleOf(e));
      fields.get(path)?.input.select();
    } else if (e.key === "Enter") {
      typing = null;
      act.enter(path, wrongIn(path));
    } else if (e.key === "Escape") {
      typing = null;
      if (knob.kind !== "text") act.cancel(path);
      input.blur();
    } else if (e.key === "Backspace" && !input.value && knob.kind === "text") act.empty(path);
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

  // --- The wheel turns the value the mouse was moved onto. One that came under it as the panel scrolled scrolls on. ---
  let mouse = { x: NaN, y: NaN }, rest = null, aimed; // rest = where the mouse was as the panel scrolled, until it leaves that place
  el.addEventListener("pointermove", (e) => {
    const { clientX: x, clientY: y } = e;
    if (e.pointerType === "touch" || (x === mouse.x && y === mouse.y)) return; // a browser says so too when what is under the mouse has moved
    mouse = { x, y };
    if (rest && Math.hypot(x - rest.x, y - rest.y) < SLACK) return;
    rest = null;
    aimed = pathOf(e.target);
  });
  el.addEventListener("pointerleave", () => { aimed = undefined; });
  addEventListener("scroll", ({ target }) => {
    if (target === el || target === document) [rest, aimed] = [mouse, undefined];
  }, true);
  let turn = { at: -Infinity, path: undefined, sum: 0 };
  el.addEventListener("wheel", (e) => {
    if (e.ctrlKey || pressed) return; // with ctrl it zooms the page
    if (e.timeStamp - turn.at > GESTURE || (turn.path !== undefined && turn.path !== aimed)) turn = { path: aimed, sum: 0 };
    turn.at = e.timeStamp;
    const f = fields.get(turn.path);
    if (!f || f.part.knob.kind === "text") return;
    e.preventDefault();
    turn.sum += ((e.deltaY || e.deltaX) * (e.deltaMode ? NOTCH / LINES : 1)) / NOTCH; // with shift a wheel turns sideways
    const n = Math.round(turn.sum); // a finger on a touchpad gets there bit by bit
    if (!n) return;
    turn.sum = 0;
    typing = null;
    act.step(turn.path, isNumeric(f.part.knob) ? -n : n, scaleOf(e));
  }, { passive: false });

  return {
    print,
    /** `end` = the cursor goes behind the text; `all` = the text is marked. */
    focus(path, { end: last = false, all = false } = {}) {
      if (waiting && !fields.has(path)) release(); // it is asked for in the click itself
      const input = fields.get(path)?.input;
      input?.focus();
      if (all) input?.select();
      else if (last) input?.setSelectionRange(input.value.length, input.value.length);
      return Boolean(input);
    },
    /** Marks the value, or the button, whose choices are on show. */
    mark(path) {
      opened = path;
      mark();
    },
    finish,
  };
}
