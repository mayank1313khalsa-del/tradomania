// The paper-trading controller: keeps the three practice accounts (India ₹, crypto USDT, demo),
// feeds them prices, runs the clock (expiry, the 3:20 PM square-off), settles what happened
// while the page was closed from recorded 5-minute bars, and saves every change atomically.
// Guest mode stores accounts in this browser. Cloud mode (backend.js, when the site has a Supabase
// project and the visitor signs in) hands the India and crypto accounts to the server: every action
// goes to it, and its copy replaces the local one. The demo market always stays in the browser.
import * as P from './paper.js';
import {store, withLock, on, emit, settings} from './store.js';
import {D, quote, onQuote, getBars, binanceDays, newestStockDay, findSym, education} from './data.js';
import {nseStatus, cryptoStatus, istParts, utcParts} from './clock.js';
import {defaultRules} from './fin.js';
import {uid} from './util.js';

const KEY = 'paper';
let A = null;
export const MARKETS = ['india', 'crypto', 'demo'];
/** NSE practice trading is off on an education site: SEBI treats paper trading on listed shares as unlawful there. */
export const tradable = m => !(m === 'india' && education());
function load() {
  const s = store.get(KEY, null);
  if (s && s.india && s.crypto && s.demo) return s;
  const cap = settings();
  return {india: P.createAccount('india', store.get('capital', {}).india || P.START.india), crypto: P.createAccount('crypto', store.get('capital', {}).crypto || P.START.crypto), demo: P.createAccount('demo', P.START.demo), v: 1, _c: cap.onboarded};
}
let remote = null, C = null;   // cloud mode: the server connection, and its copies of {india, crypto}
export function accounts() { if (!A) A = load(); return C ? {...A, ...C} : A; }
export const isCloud = m => !!(remote && C && m in C);
export function useCloud(r, docs) { remote = r; C = {...docs}; emit('paper:changed', null); }
export function leaveCloud() { remote = null; C = null; emit('paper:changed', null); }
export function setCloudDoc(market, doc) { if (!C || !doc || !(market in C)) return; C = {...C, [market]: doc}; emit('paper:changed', market); }
async function cloudCall(market, op, args) {
  if (op !== 'sync' && !tradable(market)) return {acc: account(market), error: 'education', events: []};
  let r;
  try { r = await remote.call(market, op, args); } catch (e) { return {acc: account(market), error: 'network', events: []}; }
  if (r.acc) setCloudDoc(market, r.acc);
  return {...r, acc: r.acc || account(market), events: r.events || []};
}
export const account = m => accounts()[m];
on(KEY, v => { if (v && v.india) { A = v; emit('paper:changed', null); } });   // another tab changed it

export function statusOf(market, now = new Date()) {
  if (market === 'india') return nseStatus(now, newestStockDay() || null);
  if (market === 'crypto') return cryptoStatus(now);
  return {market: 'demo', open: true, phase: 'open', key: utcParts(now).key, min: utcParts(now).min, now};
}
export const dayKey = (market, now = new Date()) => market === 'india' ? istParts(now).key : utcParts(now).key;
export function liq(market, sym) {
  if (market !== 'india') return {};
  const r = D.bySym[sym]; if (!r || !r.vol || !r.price) return {};
  const st = statusOf('india'), bars = st.open ? Math.max(1, Math.floor((st.min - 555) / 5)) : 75;
  return {avg5mValue: r.vol * r.price / bars};
}
export function marksFor(acc) { return P.marks(acc, s => quote(s)); }
export function ctxFor(market, sym, extra = {}) {
  const now = Date.now(), acc = account(market);
  return {now, status: statusOf(market, new Date(now)), liq: liq(market, sym), marks: marksFor(acc), ...extra};
}
/** Run fn(acc) -> {acc, ...} under the cross-tab lock, against the newest saved copy. */
export async function act(market, fn) {
  if (!tradable(market)) return {acc: account(market), error: 'education', events: []};
  if (isCloud(market)) return {acc: account(market), error: 'cloud', events: []};   // the server's account: use cloudCall
  return withLock('paper', async () => {
    const fresh = store.get(KEY, null); if (fresh && fresh.india) A = fresh; else accounts();
    const before = A[market];
    const r = await fn(before);
    if (r && r.acc && r.acc !== before) {
      A = {...A, [market]: r.acc};
      if (!store.set(KEY, A)) { A = {...A, [market]: before}; return {...r, error: 'storage'}; }
      emit('paper:changed', market);
    }
    return r;
  });
}
// 1.x kept the practice rules as tm-rules-india / tm-rules-crypto (same names): carry them over once.
(function importV1Rules() {
  try {
    if (store.get('rules', null) !== null) return;
    const keep = ['budget', 'max_loss_per_trade_usd', 'max_daily_loss_usd', 'max_trades_per_day', 'min_reward_risk', 'max_order_usd', 'max_position_pct', 'cash_buffer_pct', 'no_entries_before', 'no_entries_after', 'flat_by'];
    const out = {};
    for (const m of ['india', 'crypto']) {
      const v = JSON.parse(localStorage.getItem('tm-rules-' + m) || 'null'); if (!v || typeof v !== 'object') continue;
      const r = {};
      for (const k of keep) if ((typeof v[k] === 'number' && v[k] > 0 && Number.isFinite(v[k])) || (typeof v[k] === 'string' && /^\d\d:\d\d$/.test(v[k]))) r[k] = v[k];
      if (Object.keys(r).length) out[m] = r;
    }
    if (Object.keys(out).length) store.set('rules', out);
  } catch (e) { /* storage blocked: defaults apply */ }
})();
export const rulesFor = market => ({...defaultRules(market, account(market)?.start), ...(store.get('rules', {})[market] || {})});
export function setRules(market, patch) { const all = store.get('rules', {}); all[market] = {...(all[market] || {}), ...patch}; store.set('rules', all); }
export function todayFor(acc) {   // trades opened today and today's realised loss, for the risk checks
  const k = dayKey(acc.market);
  const opened = acc.trades.filter(tr => dayKey(acc.market, new Date(tr.openedAt)) === k);
  const loss = acc.trades.filter(tr => tr.status === 'closed' && dayKey(acc.market, new Date(tr.closedAt)) === k).reduce((a, tr) => a + Math.max(0, -tr.net), 0);
  return {trades: opened.length, loss};
}

// ---------------------------------------------------------------- actions used by the pages
export const newKey = () => uid('k_');
export function previewOrder(market, req) { const acc = account(market); return P.preview(acc, req, quote(req.sym), ctxFor(market, req.sym, {confirmDup: req.confirmDup})); }
export async function placeOrder(market, req) {
  if (isCloud(market)) return cloudCall(market, 'place', {req});
  return act(market, acc => {
    const r = P.place(acc, req, quote(req.sym), ctxFor(market, req.sym, {confirmDup: req.confirmDup}));
    if (r.acc !== acc) (r.acc.checked = r.acc.checked || {})[req.sym] = r.acc.checked?.[req.sym] || Date.now();
    return r;
  });
}
export const cancelOrder = (market, id) => isCloud(market) ? cloudCall(market, 'cancel', {id}) : act(market, acc => P.cancel(acc, id, ctxFor(market)));
export const modifyOrder = (market, id, patch) => isCloud(market) ? cloudCall(market, 'modify', {id, patch}) : act(market, acc => P.modify(acc, id, patch, ctxFor(market)));
export const closePosition = (market, sym, qty, key) => isCloud(market) ? cloudCall(market, 'close', {sym, qty, key}) : act(market, acc => P.closePosition(acc, sym, qty, quote(sym), ctxFor(market, sym), key));
export const protect = (market, sym, sl, tp) => isCloud(market) ? cloudCall(market, 'protect', {sym, sl, tp}) : act(market, acc => { const q = quote(sym); return P.protect(acc, sym, {sl, tp}, q ? q.price : acc.positions[sym]?.avg, ctxFor(market, sym)); });
export const resetAccount = (market, start) => isCloud(market) ? cloudCall(market, 'reset', {start}) : act(market, acc => ({acc: P.reset(acc, start)}));
export const setNote = (market, id, notes, tags) => isCloud(market) ? cloudCall(market, 'note', {id, notes, tags}) : act(market, acc => P.setNote(acc, id, notes, tags));
/** Cloud mode: ask the server to check this account against its own prices now (a live tick here
    suggested an order may fill). At most once every 10 seconds per market. */
const lastSync = {};
export async function cloudSync(market) {
  if (!isCloud(market) || Date.now() - (lastSync[market] || 0) < 10000) return null;
  lastSync[market] = Date.now();
  const r = await cloudCall(market, 'sync', {});
  if (r?.events?.length) emit('paper:events', {market, events: r.events});
  return r;
}

// ---------------------------------------------------------------- the engine loop
let busy = false;
async function tickQuote(sym) {
  for (const m of MARKETS) {
    const acc = account(m);
    if (!acc.positions[sym] && !acc.orders.some(o => o.sym === sym && (o.status === 'open' || o.status === 'partial'))) continue;
    if (m === 'india') continue;          // NSE is settled from 5-minute bars when each snapshot lands (see settleIndia)
    const q = quote(sym); if (!q) continue;
    if (isCloud(m)) { if (P.onQuote(acc, sym, q, ctxFor(m, sym)).changed) cloudSync(m); continue; }   // the server fills, at its price
    const r = await act(m, a => { const x = P.onQuote(a, sym, q, ctxFor(m, sym)); if (x.changed) (x.acc.checked = x.acc.checked || {})[sym] = Date.now(); return x; });
    if (r?.events?.length) emit('paper:events', {market: m, events: r.events});
  }
}
async function clock() {
  if (busy) return; busy = true;
  try {
    for (const m of MARKETS) {
      if (isCloud(m)) continue;   // the server expires and snapshots its own accounts
      const r = await act(m, a => P.expire(a, ctxFor(m)));
      if (r?.events?.length) emit('paper:events', {market: m, events: r.events});
      await act(m, a => {   // equity snapshot for the curve and today's starting value
        const c = JSON.parse(JSON.stringify(a)); const before = JSON.stringify([c.curve.length, c.dayStart]);
        P.snapshot(c, marksFor(a), Date.now(), dayKey(m));
        return {acc: JSON.stringify([c.curve.length, c.dayStart]) === before ? a : c};
      });
    }
    await settleIndia();
  } finally { busy = false; }
}
/** NSE: replay the 5-minute bars each new snapshot brings, so a stop or target touched between
    two snapshots is not missed. Only complete bars (ending before the snapshot was built) count. */
async function settleIndia() {
  if (isCloud('india') || !tradable('india')) return;   // the server's price worker replays the bars
  const acc = account('india');
  const syms = [...new Set([...Object.keys(acc.positions), ...acc.orders.filter(o => o.status === 'open' || o.status === 'partial').map(o => o.sym)])];
  if (!syms.length || !D.engine) return;
  const built = D.engine.built_at * 1000;
  for (const sym of syms) {
    let B; try { B = await getBars(sym); } catch (e) { continue; }
    const since = acc.checked?.[sym] || 0;
    const bars = [];
    for (const d of B.days) d.t.forEach((m, i) => { const at = istMs(d.d, m); if (at >= since && at + 300000 <= built) bars.push({at, min: m, b: d.b[i]}); });
    if (!bars.length) continue;
    const st = statusOf('india');
    const r = await act('india', a => {
      const x = P.catchUp(a, sym, bars, {now: Date.now(), status: st, liq: liq('india', sym), marks: marksFor(a)});
      const out = x.changed ? x.acc : JSON.parse(JSON.stringify(a));
      (out.checked = out.checked || {})[sym] = bars[bars.length - 1].at + 300000;
      return {...x, acc: out};
    });
    if (r?.events?.length) emit('paper:events', {market: 'india', events: r.events, settled: true});
  }
}
const istMs = (key, min) => { const [y, mo, d] = key.split('-').map(Number); return Date.UTC(y, mo - 1, d) + min * 60000 - 330 * 60000; };
/** Crypto: when the page opens after a gap, settle open orders from Binance's recorded candles. */
async function settleCryptoGap() {
  if (isCloud('crypto')) return;
  const acc = account('crypto');
  const syms = [...new Set(acc.orders.filter(o => o.status === 'open' || o.status === 'partial').map(o => o.sym))];
  for (const sym of syms) {
    const since = acc.checked?.[sym] || Date.now();
    if (Date.now() - since < 6 * 60000) continue;
    let B; try { B = await binanceDays(sym, Math.min(30, Math.ceil((Date.now() - since) / 864e5) + 1)); } catch (e) { continue; }
    const bars = [];
    for (const d of B.days) d.t.forEach((m, i) => { const [y, mo, dd] = d.d.split('-').map(Number); const at = Date.UTC(y, mo - 1, dd) + m * 60000; if (at >= since) bars.push({at, min: m, b: d.b[i]}); });
    const r = await act('crypto', a => { const x = P.catchUp(a, sym, bars, {now: Date.now(), status: statusOf('crypto'), marks: marksFor(a)}); const out = x.changed ? x.acc : JSON.parse(JSON.stringify(a)); (out.checked = out.checked || {})[sym] = Date.now(); return {...x, acc: out}; });
    if (r?.events?.length) emit('paper:events', {market: 'crypto', events: r.events, settled: true});
  }
}
export function paperBoot() {
  accounts();
  onQuote(sym => { tickQuote(sym); });
  on('data', () => { clock(); });
  setInterval(clock, 20000);
  setTimeout(() => { clock(); settleCryptoGap(); }, 1500);
  void findSym;
}
export const P_ = P;
