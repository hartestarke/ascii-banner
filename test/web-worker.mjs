// As much of a browser's worker as site/worker.mjs uses, for site.test.mjs: a thread
// whose fetch() answers from disk. workerData = the URL of the module to run;
// { fetched } = the path of a URL it asks for.
import { readFile } from "node:fs/promises";
import { parentPort, workerData } from "node:worker_threads";

const NO_CONNECTION = "offline.flf"; // a file of this name cannot be reached

globalThis.postMessage = (message) => parentPort.postMessage(message);
globalThis.addEventListener = (type, listener) => parentPort.on(type, (data) => listener({ data }));
globalThis.fetch = async (url) => {
  parentPort.postMessage({ fetched: url.pathname });
  if (url.pathname.endsWith(NO_CONNECTION)) throw new TypeError("fetch failed");
  return readFile(url).then((bytes) => new Response(bytes), () => new Response("<!doctype html>", { status: 404 }));
};
await import(workerData);
