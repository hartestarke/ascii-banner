// What becomes of a config while it is edited. A banner takes a while to build, and
// the next change does not wait for it, so what the page shows is a `base` that is
// known to build and the changes since, in order. When a build works they are done
// with; when it does not, the one at fault goes and the others stay.
import { pathIn } from "./config.mjs";

const TOGETHER = 1000; // ms: changes of one value in a row are one step to undo
const text = JSON.stringify, copy = structuredClone;
const about = (a, b) => a !== null && b !== null && (a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`));

/**
 * `build(config)` → a promise of { ok, ... } or { ok: false, error }, or { skipped: true } when
 * hurry(), a word that a newer config waits, has ended it; `mend(config, error, path)` = what has to go
 * for the value picked at `path`: { path, without(config) } or null; `start()` → a config that builds for sure.
 * `on` = print(config), show(made, config, from), busy(is), said(error or note, { bad, stay }),
 * kept(config, { visiting }) = one of the visitor's own that built; visiting = by now a stranger's has taken its place.
 */
export function editor({ build, hurry, mend, start, on, now = () => performance.now() }) {
  // `mine` everywhere: whether a config is the visitor's own, or as a link brought it.
  let base = { config: start(), mine: true }, config = base.config;
  let changes = []; // since `base`: { path, edit, mine, step, typed, picked, gone, from }; step = it is one to undo, typed = the visit to a field it was typed in, gone = what went to make room for it
  let past = [], future = []; // { text, mine }
  let good = null, stuck = null; // the last that built: { config, made }; the answer to one that does not, while it is being typed
  let last = { path: null, at: 0 };
  const visits = new Map(); // by the path of a field one is in: { before, mark } = `base` and the length of `past` from before it, once some of what was typed is built
  let visit = null; // the last of them
  let version = 0, building = false, flying = 0; // flying = how many of the changes are being built

  const after = (from, list) => list.reduce((c, { edit }) => edit(c) ?? c, copy(from));
  const isMine = () => (changes.at(-1) ?? base).mine;
  const saved = (state) => ({ text: text(state.config), mine: state.mine });
  const isOpen = ({ typed }) => typed !== null && [...visits.values()].includes(typed);
  const forget = () => { last = { path: null, at: 0 }; };

  function change(edit, { path = null, typed = false, picked = null, from = null, apart = false, mine = true } = {}) {
    const next = after(config, [{ edit }]);
    if (text(next) === text(config)) return false;
    if (!typed && visit) for (const [at, was] of visits) if (was === visit) visits.set(at, visit = {}); // what was typed before it stands
    const time = now(), step = apart || !(path !== null && path === last.path && time - last.at < TOGETHER);
    const made = { path, edit, mine, step, typed: typed ? visit : null, picked, gone: [], from }, before = changes.length > flying ? changes.at(-1) : null;
    // Of a value that goes on changing one change is enough, but for what is being built already.
    if (before && !step && before.typed === made.typed) changes[changes.length - 1] = { ...made, step: before.step, from: from ?? before.from, edit: (c) => edit(before.edit(c) ?? c) };
    else changes.push(made);
    last = { path, at: time };
    future = [];
    config = next;
    touched();
    return true;
  }
  function touched() {
    stuck = null;
    on.print(config);
    if (building) hurry();
    else run();
  }
  /** To a config that is not one change further: what is being built is of no use any more. */
  function turnTo(state, left) {
    [base, changes, config] = [state, left, after(state.config, left)];
    version++;
    for (const at of visits.keys()) visits.set(at, {});
    visit = [...visits.values()].at(-1) ?? null;
    forget();
    touched();
  }

  async function run() {
    building = true;
    on.busy(true);
    await null; // what is changed in one go is built in one
    const gone = [];
    let error = null, first = false; // first = one change at a time, to find the one at fault
    for (;;) {
      const total = changes.length, n = first ? Math.min(1, total) : total, at = version, c = n === total ? copy(config) : after(base.config, changes.slice(0, n));
      flying = n;
      const made = stuck ?? await build(c);
      flying = 0;
      stuck = null;
      if (made.skipped || version !== at) { first = false; continue; }
      if (made.ok) {
        const built = changes.slice(0, n);
        gone.push(...built.flatMap((x) => x.gone));
        settle(c, n);
        good = { config: c, made };
        on.show(made, c, built.findLast((x) => x.from)?.from ?? null);
        if (base.mine) on.kept(c, { visiting: !isMine() });
        if (changes.length) continue;
        break;
      }
      if (changes.length !== total) { first = false; continue; } // the newer one may be right
      const wrong = pathIn(made.error), fault = n > 1 ? changes.findLast((x) => about(x.path, wrong)) : changes[0];
      // A value that was picked may only need another key gone.
      const pick = n > 1 ? changes.findLast((x) => x.picked !== null) : changes[0], out = (!fault || fault === pick) && pick?.picked && mend(c, made.error, pick.picked);
      if (out && !pick.gone.includes(out.path)) {
        const { edit } = pick;
        pick.edit = (x) => out.without(edit(x) ?? x);
        pick.gone.push(out.path);
        renew();
        continue;
      }
      if (total > 1 && (!fault || isOpen(fault)) && n > 1) { first = true; continue; }
      if (fault && isOpen(fault)) { // it is still being typed
        stuck = made;
        building = false;
        on.busy(false);
        return on.said(made.error, { bad: true, stay: true });
      }
      first = false;
      if (fault) {
        error ??= made.error;
        without(fault);
      } else if (past.length) { // it was on the way to one that built, and never did itself
        const { text: was, mine } = past.pop();
        base = { config: JSON.parse(was), mine };
      } else {
        error ??= made.error;
        if (text(base.config) === text(start())) break; // nothing left to try
        base = { config: start(), mine: true };
      }
      renew();
      if (good && text(good.config) === text(config)) break;
    }
    building = false;
    on.busy(false);
    if (error) on.said(error, { bad: true });
    else on.said(gone.length ? `${gone.join(", ")} went, to make room` : "");
  }
  /** The first n changes are built: each step among them is one to go back to. */
  function settle(c, n) {
    changes.slice(0, n).forEach((x, i) => {
      const was = { config: after(base.config, changes.slice(0, i)), mine: (changes[i - 1] ?? base).mine };
      if (x.typed && !x.typed.before) Object.assign(x.typed, { before: was, mark: past.length });
      if (x.step) past.push(saved(was));
    });
    base = { config: c, mine: (changes[n - 1] ?? base).mine };
    changes = changes.slice(n);
  }
  /** Takes a change back. What was typed goes as a whole, to the value there was when the field was entered. */
  function without(fault) {
    const { typed } = fault, i = changes.indexOf(fault), next = changes[i + 1];
    if (fault.step && next?.path === fault.path) next.step = true; // a step that began with it
    if (typed) takeBack(typed);
    else changes.splice(i, 1);
    forget();
  }
  function takeBack(typed) {
    if (typed.before) {
      base = typed.before;
      past.length = Math.min(past.length, typed.mark);
    }
    changes = changes.filter((x) => x.typed !== typed);
    delete typed.before;
  }
  function renew() {
    config = after(base.config, changes);
    on.print(config);
  }

  return {
    get config() { return config; },
    get canUndo() { return past.length > 0 || changes.some((x) => x.step); },
    get canRedo() { return future.length > 0; },
    /** What there is to take away: the config as it is, or the last that built where it does not. */
    get whole() { return stuck && good ? good.config : config; },
    get made() { return good?.made ?? null; },
    /** Begins with a config: one's own from last time, or a stranger's (`visiting`), which is not kept until it is changed. */
    open(c, { visiting = false } = {}) {
      if (!visiting) {
        config = copy(c);
        base = { config, mine: true };
      } else if (change(() => copy(c), { from: "start", mine: false })) return;
      on.print(config);
      if (!building) run();
    },
    change,
    enter(path) { visits.set(path, visit = {}); },
    /** `wrong` = what stands in the field is no value: then nothing of what was typed is. */
    leave(path, { wrong = false } = {}) {
      const left = visits.get(path);
      visits.delete(path);
      if (left === visit) visit = null;
      if (left && wrong && (left.before || changes.some((x) => x.typed === left))) {
        takeBack(left);
        turnTo(base, changes);
      } else if (stuck && !building) run();
    },
    undo() {
      const i = changes.findLastIndex((x) => x.step);
      if (i < 0 && !past.length) return;
      future.push(saved({ config, mine: isMine() }));
      if (i >= 0) return turnTo(base, changes.slice(0, i));
      const { text: was, mine } = past.pop();
      turnTo({ config: JSON.parse(was), mine }, []);
    },
    redo() {
      if (!future.length) return;
      const { text: was, mine } = future.pop(), left = future;
      change(() => JSON.parse(was), { mine });
      future = left;
      forget();
    },
  };
}
