// The generator in a worker of its own (worker.mjs). It answers in order; a build
// that never ends, as of a banner of a million cells, costs the worker and not the page.
const PATIENCE = 30000; // ms a build may take, once the worker is there

/** → ask(request) → a promise of the answer. `onLost` = the worker could not be loaded. */
export function generator(onLost) {
  let worker, ready, waiting = [], timer;
  const start = () => {
    ready = false;
    worker = new Worker(new URL("./worker.mjs", import.meta.url), { type: "module" });
    worker.onerror = onLost;
    worker.onmessage = ({ data }) => {
      if (data.ready) ready = true;
      else waiting.shift().done(data);
      watch();
    };
  };
  const watch = () => {
    clearTimeout(timer);
    if (ready && waiting.length) timer = setTimeout(giveUp, PATIENCE);
  };
  const giveUp = () => {
    worker.terminate();
    const [first, ...rest] = waiting;
    waiting = rest;
    start();
    for (const { request } of rest) worker.postMessage(request);
    first.done({ ok: false, error: `not done in ${PATIENCE / 1000} s: ask for fewer frames or larger cells` });
  };
  start();
  return (request) => new Promise((done) => {
    waiting.push({ request, done });
    worker.postMessage(request);
    if (waiting.length === 1) watch();
  });
}
