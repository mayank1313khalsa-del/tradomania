// Test helpers: a seeded random source, a suite that counts cases and checks, and file reading.

/** mulberry32: small, fast, and the same sequence everywhere for a given seed. */
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  next.int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  next.pick = arr => arr[Math.floor(next() * arr.length)];
  next.uniform = (lo, hi) => lo + next() * (hi - lo);
  next.logu = (lo, hi) => Math.exp(Math.log(lo) + next() * (Math.log(hi) - Math.log(lo)));
  next.normal = () => { let u = 0, v = 0; while (!u) u = next(); while (!v) v = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  return next;
}

export class Suite {
  constructor(name, seed) { this.name = name; this.seed = seed; this.cases = 0; this.checks = 0; this.failed = 0; this.examples = []; this.t0 = Date.now(); }
  /** One generated case (an input the suite made up and ran). */
  case() { this.cases++; }
  check(ok, what, detail) {
    this.checks++;
    if (ok) return true;
    this.failed++;
    if (this.examples.length < 12) this.examples.push(what + (detail === undefined ? '' : ' :: ' + safe(detail)));
    return false;
  }
  near(a, b, tol, what, detail) { return this.check(Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (tol ${tol})`, detail); }
  get ms() { return Date.now() - this.t0; }
}
function safe(x) { try { return JSON.stringify(x).slice(0, 600); } catch { return String(x); } }

export async function readText(path) {
  if (typeof globalThis.readFile === 'function') return globalThis.readFile(path);   // jsc
  const fs = await import('node:fs');
  return fs.readFileSync(path, 'utf8');
}
