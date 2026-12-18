// The few browser globals the site's modules reach for, so the same files run under
// JavaScriptCore's jsc (macOS) and Node. Imported first by run.js.
if (typeof globalThis.print !== 'function') globalThis.print = (...a) => console.log(...a);
if (!globalThis.crypto || typeof globalThis.crypto.randomUUID !== 'function') {
  let n = 0;
  globalThis.crypto = {randomUUID: () => 'id' + (++n).toString(36).padStart(7, '0')};
}
if (!globalThis.performance) globalThis.performance = {now: () => Date.now()};
