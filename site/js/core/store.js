// Settings and local persistence. Everything a guest does is kept in this browser's
// localStorage under the "t2:" prefix. Cross-tab changes arrive through the storage event,
// and writes that must not interleave (paper orders) go through withLock().
const P = 't2:';
const listeners = new Map();
export const store = {
  get(k, d) { try { const v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) { console.warn('storage full or blocked', e); return false; } emit(k, v); return true; },
  del(k) { try { localStorage.removeItem(P + k); } catch (e) {} emit(k, undefined); },
  keys() { try { return Object.keys(localStorage).filter(k => k.startsWith(P)).map(k => k.slice(P.length)); } catch (e) { return []; } }
};
export function on(k, fn) { if (!listeners.has(k)) listeners.set(k, new Set()); listeners.get(k).add(fn); return () => listeners.get(k).delete(fn); }
export function emit(k, v) { for (const fn of listeners.get(k) || []) try { fn(v); } catch (e) { console.error(e); } for (const fn of listeners.get('*') || []) try { fn(k, v); } catch (e) {} }
addEventListener('storage', e => { if (e.key && e.key.startsWith(P)) { let v; try { v = e.newValue == null ? undefined : JSON.parse(e.newValue); } catch (x) {} emit(e.key.slice(P.length), v); } });

// One writer at a time across tabs (Web Locks API); a promise chain inside one tab otherwise.
let chain = Promise.resolve();
export function withLock(name, fn) {
  if (navigator.locks && navigator.locks.request) return navigator.locks.request('t2-' + name, {mode: 'exclusive'}, () => fn());
  const run = chain.then(() => fn());
  chain = run.catch(() => {});
  return run;
}

export const DEFAULT_SETTINGS = {
  onboarded: false, lang: 'en', theme: 'dark', mode: 'beginner', motion: 'full', explain: false, name: '',
  markets: 'both', experience: 'beginner', goal: 'learn', homeMarket: 'india', tour: false, analysisPace: 'paced', simN: 20000, seed: 19
};
/** Everything this browser holds for the site, as the backup file Settings can import again. */
export const backup = () => { const out = {app: 'tradomania', v: 2, at: new Date().toISOString(), data: {}}; for (const k of Object.keys(localStorage)) if (k.startsWith(P)) out.data[k] = localStorage.getItem(k); return out; };
export const eraseAll = () => { for (const k of Object.keys(localStorage)) if (k.startsWith(P)) localStorage.removeItem(k); };
export const LEVELS = ['beginner', 'intermediate', 'elite'];
export function settings() {
  const s = {...DEFAULT_SETTINGS, ...store.get('settings', {})};
  if (!LEVELS.includes(s.mode)) s.mode = s.mode === 'advanced' ? 'elite' : 'beginner';   // 3.0 had two modes; Advanced is now Elite
  return s;
}
export function setSettings(patch) { const s = {...settings(), ...patch}; store.set('settings', s); return s; }
