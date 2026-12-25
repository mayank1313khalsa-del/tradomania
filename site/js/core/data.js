// Market data for the page.
//  - data/engine.json, data/market.json: written by scripts/engine.py on GitHub Actions
//    (every 5 minutes in NSE hours, hourly otherwise). Stock prices inside are free,
//    delayed Yahoo Finance quotes.
//  - Crypto: Binance's public market-data streams (bid, ask, last) over WebSocket, with
//    automatic reconnection, a second host, and a REST fallback. Quote currency is USDT.
//  - Demo market: fictional instruments with generated prices, always labelled as such.
// Nothing here ever invents a price for a real symbol: when data is missing it says so.
import {emit, on, store} from './store.js';
import {rng32} from './util.js';

export const D = {engine: null, market: null, loadedAt: 0, error: null, universe: [], bySym: {}};
export const quotes = {};          // sym -> {price, bid, ask, bidQty, askQty, open24, ts, src, cur, delayed}
export const feed = {state: 'idle', host: null, lastMsg: 0, retries: 0, online: navigator.onLine};
const BASE = new URL('../../', import.meta.url).href;   // the site root, wherever it is hosted
export const dataUrl = p => BASE + 'data/' + p;

// ---------------------------------------------------------------- engine snapshot
export async function loadSnapshot(force = false) {
  try {
    const [e, m] = await Promise.all(['engine.json', 'market.json'].map(f =>
      fetch(dataUrl(f) + '?t=' + Date.now(), {cache: 'no-store'}).then(r => { if (!r.ok) throw new Error(f + ' HTTP ' + r.status); return r.json(); })));
    const changed = force || !D.engine || e.built_at !== D.engine.built_at;
    D.engine = e; D.market = m; D.loadedAt = Date.now(); D.error = null;
    if (changed) { buildUniverse(); emit('data', D); }
    return changed;
  } catch (err) {
    D.error = String(err.message || err);
    emit('dataError', D.error);
    return false;
  }
}
function buildUniverse() {
  const m = D.market, out = [];
  for (const x of m.indices || []) out.push({...x, kind: 'index', cur: 'INR', market: 'india'});
  for (const x of m.stocks || []) out.push({...x, kind: 'stock', cur: 'INR', market: 'india'});
  for (const x of m.crypto || []) out.push({...x, kind: 'crypto', cur: 'USDT', market: 'crypto', sector: 'Crypto'});
  D.universe = out; D.bySym = Object.fromEntries(out.map(x => [x.sym, x]));
  for (const x of out) {
    // engine snapshot prices: NSE from Yahoo (INR); crypto from Binance (USDT), or Yahoo's USD price when the engine fell back
    if (x.kind === 'crypto') { if (!quotes[x.sym]) quotes[x.sym] = {price: x.price, ts: (x.time || D.engine.built_at) * 1000, src: x.cur === 'USDT' ? 'engine-binance' : 'engine-yahoo', cur: x.cur || 'USD', delayed: true, open24: x.prev}; }
    else quotes[x.sym] = {price: x.price, ts: (x.time || D.engine.built_at) * 1000, src: 'engine-yahoo', cur: 'INR', delayed: true, prev: x.prev};
  }
  for (const x of DEMO) if (!quotes[x.sym]) demoInit(x);
}
export const findSym = s => D.bySym[String(s || '').toUpperCase()] || D.bySym[s] || DEMO.find(d => d.sym === String(s).toUpperCase()) || null;
/** Set when the published files went through scripts/education.py: Indian prices end at `cutoff`, 30+ days ago. */
export const education = () => D.engine?.education || null;
export const newestStockDay = () => education() ? '' : (D.market?.stocks || []).reduce((a, s) => s.day > a ? s.day : a, '');
export const engineAgeMs = () => D.engine ? Date.now() - D.engine.built_at * 1000 : Infinity;
// What the engine has for a market. Candidates are symbols whose entry trigger fired on its last run (they went
// through every gate, pass or fail). When there are none, which is most of the time, the symbols it is watching
// come next, ordered by its ranking score, with their walk-forward record. Neither is a recommendation.
export function engineIdeas(market, n = 3) {
  const kind = market === 'crypto' ? 'crypto' : 'stock', E = D.engine;
  const picks = (E?.picks?.[kind] || []).slice(0, n).map(p => ({...p, idea: 'candidate'}));
  if (picks.length) return picks;
  return (E?.leader || []).filter(x => x.kind === kind).slice(0, n).map(x => ({...x, sector: D.bySym[x.sym]?.sector || '', idea: 'watch'}));
}
// The market-wide evidence gate for the breakout rule: 'active' only when its out-of-sample record after costs
// has a 90% lower bound above zero. {status, why, n, mean} or null when the engine record is missing.
export function ruleStatus(market) {
  const x = (D.engine?.desks?.evidence?.market || D.engine?.strategy || {})[market === 'crypto' ? 'crypto' : 'india'];
  return x ? {status: x.status, why: x.why, n: x.net?.n ?? null, mean: x.net?.mean ?? null, lower90: x.lower90 ?? null} : null;
}
/** boot() has just loaded the first snapshot. */
export function startPolling() { setInterval(() => loadSnapshot(), 60000); }

// ---------------------------------------------------------------- bars
const barCache = new Map();
export async function getBars(sym) {
  const key = sym + '@' + (D.engine?.built_at || 0);
  if (barCache.has(key)) return barCache.get(key);
  const p = fetch(dataUrl('bars/' + encodeURIComponent(sym.replace(/&/g, '_')) + '.json') + '?v=' + (D.engine?.built_at || 0)).then(r => { if (!r.ok) throw new Error('No bars for ' + sym); return r.json(); });
  barCache.set(key, p);
  try { return await p; } catch (e) { barCache.delete(key); throw e; }
}

// ---------------------------------------------------------------- live crypto (Binance public data)
const WS_HOSTS = ['wss://stream.binance.com:9443/stream?streams=', 'wss://data-stream.binance.vision/stream?streams='];
const REST = 'https://data-api.binance.vision/api/v3/';
let ws = null, restTimer = null, wsTimer = null, hostIx = 0;
export const cryptoSyms = () => (D.market?.crypto || []).map(c => c.sym);
export const pair = s => s.toUpperCase() + 'USDT';
export function startCrypto() {
  if (!cryptoSyms().length || !('WebSocket' in window)) return startRest();
  connect();
  addEventListener('online', () => { feed.online = true; if (feed.state !== 'live') { feed.retries = 0; connect(); } emit('feed', feed); });
  addEventListener('offline', () => { feed.online = false; feed.state = 'offline'; emit('feed', feed); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && feed.state !== 'live') connect(); });
}
function connect() {
  clearTimeout(wsTimer);
  // retire the old socket first, with its handlers detached, so its late close event cannot start a reconnect loop
  if (ws) { const old = ws; ws = null; old.onopen = old.onmessage = old.onclose = old.onerror = null; try { old.close(); } catch (e) {} }
  if (!navigator.onLine) { feed.state = 'offline'; emit('feed', feed); return; }
  const streams = cryptoSyms().flatMap(s => [s.toLowerCase() + 'usdt@bookTicker', s.toLowerCase() + 'usdt@miniTicker']).join('/');
  const url = WS_HOSTS[hostIx % WS_HOSTS.length] + streams;
  feed.state = 'connecting'; feed.host = url.split('/')[2]; emit('feed', feed);
  let opened = false, sock;
  try { sock = ws = new WebSocket(url); } catch (e) { return retry(); }
  const guard = setTimeout(() => { if (!opened && ws === sock) { try { sock.close(); } catch (e) {} } }, 9000);
  sock.onmessage = ev => {
    if (ws !== sock) return;
    opened = true; clearTimeout(guard);
    let m; try { m = JSON.parse(ev.data).data; } catch (e) { return; }
    if (!m || !m.s) return;
    const sym = m.s.replace(/USDT$/, ''), q = quotes[sym] || (quotes[sym] = {});
    const now = Date.now();
    if (m.e === '24hrMiniTicker') { q.price = +m.c; q.open24 = +m.o; q.high24 = +m.h; q.low24 = +m.l; q.vol24 = +m.q; }
    else if ('b' in m && 'a' in m) { q.bid = +m.b; q.ask = +m.a; q.bidQty = +m.B; q.askQty = +m.A; if (!q.price || q.src !== 'binance-ws') q.price = (q.bid + q.ask) / 2; }
    q.ts = now; q.src = 'binance-ws'; q.cur = 'USDT'; q.delayed = false;
    feed.lastMsg = now;
    if (feed.state !== 'live') { feed.state = 'live'; feed.retries = 0; stopRest(); emit('feed', feed); }
    emit('quote', sym);
  };
  sock.onclose = () => {
    clearTimeout(guard);
    if (ws !== sock) return;
    ws = null;
    if (feed.state !== 'offline') { feed.state = 'reconnecting'; emit('feed', feed); }
    retry();
  };
  sock.onerror = () => {};
}
function retry() {
  clearTimeout(wsTimer);
  feed.retries++;
  hostIx++;                                    // alternate hosts on every failure
  startRest();                                 // keep quotes coming while the socket is down
  const wait = Math.min(30000, 1000 * 2 ** Math.min(feed.retries, 5));
  wsTimer = setTimeout(connect, wait);
}
// a socket can go quiet without closing (sleeping laptop, captive Wi-Fi): reconnect when nothing arrives for 45 s
setInterval(() => { if (ws && feed.state === 'live' && Date.now() - (feed.lastMsg || 0) > 45000) { feed.state = 'reconnecting'; emit('feed', feed); connect(); } }, 15000);
function startRest() {
  if (restTimer) return;
  const poll = async () => {
    if (!navigator.onLine) { feed.state = 'offline'; emit('feed', feed); return; }
    try {
      const syms = encodeURIComponent(JSON.stringify(cryptoSyms().map(pair)));
      const [bt, t24] = await Promise.all([fetch(REST + 'ticker/bookTicker?symbols=' + syms).then(r => r.json()), fetch(REST + 'ticker/24hr?type=MINI&symbols=' + syms).then(r => r.json())]);
      const now = Date.now();
      for (const b of bt) { const s = b.symbol.replace(/USDT$/, ''), q = quotes[s] || (quotes[s] = {}); Object.assign(q, {bid: +b.bidPrice, ask: +b.askPrice, bidQty: +b.bidQty, askQty: +b.askQty, ts: now, src: 'binance-rest', cur: 'USDT', delayed: false}); }
      for (const m of t24) { const s = m.symbol.replace(/USDT$/, ''), q = quotes[s]; if (q) Object.assign(q, {price: +m.lastPrice, open24: +m.openPrice, high24: +m.highPrice, low24: +m.lowPrice}); emit('quote', s); }
      if (feed.state !== 'live') { feed.state = 'rest'; emit('feed', feed); }
    } catch (e) { if (feed.state !== 'live') { feed.state = 'down'; emit('feed', feed); } }
  };
  poll(); restTimer = setInterval(poll, 5000);
}
function stopRest() { clearInterval(restTimer); restTimer = null; }

/** Binance 5-minute candles for the last `days` UTC days, grouped by day, with volume.
    onProgress gets a real event after every request. */
export async function binanceDays(sym, days = 30, onProgress) {
  const end = Date.now(), start = end - days * 864e5, out = [];
  let from = start, n = 0;
  const total = Math.ceil(days * 288 / 1000);
  while (from < end) {
    const r = await fetch(`${REST}klines?symbol=${pair(sym)}&interval=5m&limit=1000&startTime=${from}`);
    if (!r.ok) throw new Error('Binance HTTP ' + r.status);
    const k = await r.json();
    if (!k.length) break;
    out.push(...k); n++;
    onProgress && onProgress({request: n, total, bars: out.length});
    from = k[k.length - 1][0] + 300000;
    if (k.length < 1000) break;
  }
  const byDay = new Map();
  for (const c of out) {
    if (c[6] > end) continue;  // drop the candle still forming
    const t = new Date(c[0]), key = t.toISOString().slice(0, 10), m = t.getUTCHours() * 60 + t.getUTCMinutes();
    if (!byDay.has(key)) byDay.set(key, {d: key, t: [], b: [], v: []});
    const d = byDay.get(key); d.t.push(m); d.b.push([+c[1], +c[2], +c[3], +c[4]]); d.v.push(+c[5]);
  }
  return {sym, tz: 'UTC', cur: 'USDT', src: 'Binance spot ' + pair(sym) + ' 5-minute klines', days: [...byDay.values()]};
}

// ---------------------------------------------------------------- demo market (fictional)
export const DEMO = [
  {sym: 'DEMO-ALPHA', name: 'Alpha Demo Ltd (fictional)', kind: 'demo', market: 'demo', cur: 'DEMO', base: 250, vol: 0.0016, sector: 'Demo'},
  {sym: 'DEMO-BETA', name: 'Beta Demo Industries (fictional)', kind: 'demo', market: 'demo', cur: 'DEMO', base: 1240, vol: 0.0011, sector: 'Demo'},
  {sym: 'DEMO-GAMMA', name: 'Gamma Demo Coin (fictional)', kind: 'demo', market: 'demo', cur: 'DEMO', base: 38, vol: 0.0035, sector: 'Demo'}
];
function demoInit(x) {
  const saved = store.get('demo-px', {})[x.sym];
  quotes[x.sym] = {price: saved?.p || x.base, open24: saved?.o || x.base, ts: Date.now(), src: 'demo', cur: 'DEMO', delayed: false, fictional: true};
  const q = quotes[x.sym]; q.bid = q.price * 0.9997; q.ask = q.price * 1.0003; q.bidQty = q.askQty = 500;
}
let demoTimer = null;
export function startDemo() {
  if (demoTimer) return;
  for (const x of DEMO) if (!quotes[x.sym]) demoInit(x);
  const rnd = rng32((Date.now() / 1000) | 0);
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  demoTimer = setInterval(() => {
    const save = {};
    for (const x of DEMO) {
      const q = quotes[x.sym];
      const shock = gauss() * x.vol + (rnd() < 0.004 ? gauss() * x.vol * 8 : 0);  // rare jumps, so gaps can be practised
      q.price = Math.max(0.01, q.price * Math.exp(shock));
      q.bid = q.price * 0.9997; q.ask = q.price * 1.0003; q.bidQty = q.askQty = 200 + Math.round(rnd() * 800); q.ts = Date.now();
      save[x.sym] = {p: q.price, o: q.open24};
      emit('quote', x.sym);
    }
    store.set('demo-px', save);
  }, 2000);
}
export function demoHistory(sym, bars = 120) {   // a fictional chart that ends at the current demo price
  const x = DEMO.find(d => d.sym === sym), q = quotes[sym]; if (!x || !q) return [];
  const r = rng32(sym.length * 7919 + Math.floor(Date.now() / 3e5));
  const out = []; let p = q.price;
  for (let i = 0; i < bars; i++) { const o = p / Math.exp((r() - 0.5) * x.vol * 6); const h = Math.max(o, p) * (1 + r() * x.vol * 2), l = Math.min(o, p) * (1 - r() * x.vol * 2); out.unshift([o, h, l, p]); p = o; }
  return out;
}

/** A quote for a symbol with its age; null when there is nothing we can stand behind. */
export function quote(sym) {
  const q = quotes[sym]; if (!q || !(q.price > 0)) return null;
  return {...q, age: Date.now() - q.ts};
}
export const onQuote = fn => on('quote', fn);
