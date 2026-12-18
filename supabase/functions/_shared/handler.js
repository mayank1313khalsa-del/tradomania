// The server side of cloud paper trading, as pure functions (no I/O): the Edge Functions fetch prices
// and read and write the database around them, and the generated tests run these directly
// (webtests/suites/cloud.js). The engine is the browser's own (paper.js, copied here by
// supabase/sync-shared.sh), fed with prices the server fetched itself: a browser can ask for an
// order, never set a price, a fill or a balance.
import * as P from './paper.js';
import {nseStatus, cryptoStatus, istParts, utcParts} from './clock.js';

export const CLOUD_MARKETS = ['india', 'crypto'];   // the demo market has no real feed: it stays in the browser
export const OPS = ['open', 'place', 'cancel', 'modify', 'close', 'protect', 'reset', 'note', 'sync'];
export const START_LIMITS = {india: [1000, 1e8], crypto: [10, 1e6]};
const BAR_MS = 300000;
const str = (v, n = 64) => String(v ?? '').slice(0, n);
const num = v => (v === '' || v == null || typeof v === 'object' || !Number.isFinite(Number(v)) ? null : Number(v));
const sym = v => str(v, 20).toUpperCase().replace(/[^A-Z0-9&\-_.^]/g, '');
const live = o => o.status === 'open' || o.status === 'partial';
const clone = x => JSON.parse(JSON.stringify(x));

export function startFor(market, v) {
  const [lo, hi] = START_LIMITS[market], x = Number(v);
  return Number.isFinite(x) && x >= lo && x <= hi ? x : P.START[market];
}
export const statusAt = (market, now, dataDay) => market === 'india' ? nseStatus(new Date(now), dataDay || null) : cryptoStatus(new Date(now));
export const dayKeyAt = (market, now) => (market === 'india' ? istParts(new Date(now)) : utcParts(new Date(now))).key;

/** The symbols a request needs a server price for. */
export function symbolsFor(acc, op, args = {}) {
  if (op === 'place') return [sym(args.req?.sym)].filter(Boolean);
  if (op === 'close' || op === 'protect') return [sym(args.sym)].filter(Boolean);
  if (op === 'modify') { const o = acc?.orders.find(x => x.id === str(args.id, 80)); return o ? [o.sym] : []; }
  if (op === 'sync') return [...new Set([...Object.keys(acc?.positions || {}), ...(acc?.orders || []).filter(live).map(o => o.sym)])];
  return [];
}

const PLAN_NUM = ['at', 'entry', 'stop', 'target', 'tf', 'sf', 'evNet', 'n', 'seed', 'waitFor'];
function cleanPlan(p) {
  if (!p || typeof p !== 'object') return null;
  const out = {from: str(p.from, 20), state: /^[a-z]{2,20}$/.test(p.state) ? p.state : 'unknown'};
  for (const k of PLAN_NUM) out[k] = num(p[k]);
  return out;
}
/** A browser's order request, cut down to the fields the engine reads. Prices in it are limits and
    stop levels the user typed; the fill price always comes from the server's own quote. */
export function cleanReq(r = {}) {
  r = r && typeof r === 'object' ? r : {};
  return {sym: sym(r.sym), name: str(r.name, 80), side: r.side === 'sell' ? 'sell' : 'buy', type: r.type === 'limit' ? 'limit' : 'market',
    qty: num(r.qty), limit: num(r.limit), sl: num(r.sl), tp: num(r.tp), product: r.product === 'delivery' ? 'delivery' : 'intraday',
    tif: r.tif === 'day' ? 'day' : 'gtc', key: r.key ? str(r.key, 80) : undefined, confirmDup: !!r.confirmDup, note: str(r.note, 500),
    strategy: str(r.strategy, 40) || 'manual', plan: cleanPlan(r.plan)};
}

/** Rows the price worker visits: open orders, plus NSE intraday positions (the 3:20 PM square-off). */
export const workCount = acc => !acc ? 0 : acc.orders.filter(live).length + (acc.market === 'india' ? Object.values(acc.positions).filter(p => p.product === 'intraday').length : 0);

/** Expiry, the current quotes and an equity snapshot: what the open page's clock does in guest mode. */
function syncAcc(acc, market, quotes, liq, now, status) {
  let a = acc; const events = [];
  const ctx = s => ({now, status, liq: (s && liq[s]) || {}, marks: P.marks(a, x => quotes[x])});
  const ex = P.expire(a, ctx()); a = ex.acc; events.push(...ex.events);
  for (const s of symbolsFor(a, 'sync')) {
    const q = quotes[s]; if (!q) continue;
    const r = P.onQuote(a, s, q, ctx(s)); a = r.acc; events.push(...r.events);
  }
  if (Object.keys(a.positions).every(s => quotes[s])) {   // never draw the curve from missing prices
    const c = clone(a), before = JSON.stringify([c.curve.length, c.dayStart]);
    P.snapshot(c, P.marks(c, x => quotes[x]), now, dayKeyAt(market, now));
    if (JSON.stringify([c.curve.length, c.dayStart]) !== before) a = c;
  }
  return {acc: a, events};
}

/** Apply one browser request. acc is null only for 'open'. quotes: {SYM: quote} fetched by the server. */
export function handle({market, op, args = {}, acc = null, quotes = {}, liq = {}, now = Date.now(), dataDay = null}) {
  if (!CLOUD_MARKETS.includes(market)) return {error: 'market', events: []};
  if (!OPS.includes(op)) return {error: 'op', events: []};
  args = args && typeof args === 'object' ? args : {};
  if (op === 'open') return acc ? {acc, events: []} : {acc: P.createAccount(market, startFor(market, args.start), now), events: [{type: 'opened'}]};
  if (!acc) return {error: 'noAccount', events: []};
  if (acc.market !== market) return {error: 'market', events: []};
  const status = statusAt(market, now, dataDay), marks = P.marks(acc, s => quotes[s]);
  const ctx = (s, extra = {}) => ({now, status, liq: (s && liq[s]) || {}, marks, ...extra});
  const markOf = s => { const q = quotes[s]; return q && q.price > 0 ? q.price : undefined; };
  switch (op) {
    case 'place': {
      const req = cleanReq(args.req), r = P.place(acc, req, quotes[req.sym], ctx(req.sym, {confirmDup: req.confirmDup}));
      if (r.acc !== acc) (r.acc.checked = r.acc.checked || {})[req.sym] = r.acc.checked[req.sym] || now;
      return r;
    }
    case 'cancel': return P.cancel(acc, str(args.id, 80), ctx());
    case 'modify': {
      const id = str(args.id, 80), o = acc.orders.find(x => x.id === id), p = args.patch && typeof args.patch === 'object' ? args.patch : {};
      return P.modify(acc, id, {qty: num(p.qty), limit: num(p.limit), trigger: num(p.trigger), mark: o ? markOf(o.sym) : undefined}, ctx(o?.sym));
    }
    case 'close': { const s = sym(args.sym), qty = num(args.qty); return P.closePosition(acc, s, qty ?? undefined, quotes[s], ctx(s), args.key ? str(args.key, 80) : undefined); }
    case 'protect': {
      const s = sym(args.sym), mark = markOf(s) ?? acc.positions[s]?.avg;
      return P.protect(acc, s, {sl: num(args.sl) ?? '', tp: num(args.tp) ?? ''}, mark, ctx(s));
    }
    case 'reset': return {acc: P.reset(acc, startFor(market, args.start), now), events: [{type: 'reset'}]};
    case 'note': {
      const r = P.setNote(acc, str(args.id, 80), args.notes == null ? null : str(args.notes, 2000), Array.isArray(args.tags) ? args.tags.slice(0, 8).map(x => str(x, 30)) : null);
      return {events: [], ...r};
    }
    case 'sync': return syncAcc(acc, market, quotes, liq, now, status);
  }
  return {error: 'op', events: []};
}

/** The price worker's pass over one account. First the completed 5-minute bars since the last check,
    so a price that touched an order between two runs is not missed (a bar that touches both the stop
    and the target counts as the stop), then the current quotes, DAY expiry, the NSE square-off and an
    equity snapshot. bars: {SYM: [{at (bar start, ms), min, b: [o, h, l, c]}]}, complete bars only. */
export function settle({market, acc, quotes = {}, liq = {}, bars = {}, now = Date.now(), dataDay = null}) {
  if (!acc || !CLOUD_MARKETS.includes(market) || acc.market !== market) return {acc, events: [], error: 'market'};
  const status = statusAt(market, now, dataDay), events = [];
  let a = acc;
  for (const s of symbolsFor(a, 'sync')) {
    const since = a.checked?.[s] ?? now - 6 * 3600e3;
    const list = (bars[s] || []).filter(b => b.at >= since && b.at + BAR_MS <= now).sort((x, y) => x.at - y.at);
    if (!list.length) continue;
    const r = P.catchUp(a, s, list, {now, status, liq: liq[s] || {}, marks: P.marks(a, x => quotes[x])});
    a = r.changed ? r.acc : clone(a); events.push(...r.events);
    (a.checked = a.checked || {})[s] = list[list.length - 1].at + BAR_MS;
  }
  const r = syncAcc(a, market, quotes, liq, now, status);
  return {acc: r.acc, events: [...events, ...r.events]};
}
