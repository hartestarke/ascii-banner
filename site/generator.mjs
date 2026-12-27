// The generator in a worker of its own (worker.mjs). It answers in order; a build
// that never ends, as of a banner of a million cells, costs the worker and not the page.
const PATIENCE = 30000, HURRY = 2500; // ms a build may take, once the worker is there: at all, and while a newer one waits

/** → ask(request) → a promise of the answer; ask.hurry() = its request is out of date, so it need not be waited for long: then the answer is { skipped: true }. `onLost` = the worker could not be loaded. */
export function generator(onLost) {
  let worker, ready, waiting = [], timer, begun = 0;
  const start = () => {
    ready = false;
    worker = new Worker(new URL("./worker.mjs", import.meta.url), { type: "module" });
    worker.onerror = onLost;
    worker.onmessage = ({ data }) => {
      if (data.ready) ready = true;
      else waiting.shift().done(data);
      begun = performance.now();
      watch();
    };
  };
  const watch = () => {
    clearTimeout(timer);
    if (ready && waiting.length) timer = setTimeout(giveUp, begun + (waiting[0].late ? HURRY : PATIENCE) - performance.now());
  };
  const giveUp = () => {
    worker.terminate();
    const [first, ...rest] = waiting;
    waiting = rest;
    start();
    for (const { request } of rest) worker.postMessage(request);
    first.done(first.late ? { skipped: true } : { ok: false, error: `not done in ${PATIENCE / 1000} s: ask for fewer frames or larger cells` });
  };
  start();
  const ask = (request) => new Promise((done) => {
    waiting.push({ request, done, late: false });
    worker.postMessage(request);
    if (waiting.length === 1) { begun = performance.now(); watch(); }
  });
  ask.hurry = () => {
    if (!waiting.length) return;
    waiting[0].late = true;
    watch();
  };
  return ask;
}
