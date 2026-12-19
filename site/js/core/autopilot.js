// AutoPilot: a personal practice book that follows the engine's approved plans by itself, paper only.
//
// What it is, honestly:
//  - Two separate paper accounts (NSE in ₹, crypto in USDT), apart from the manual practice accounts.
//  - Its only source of trade ideas is the engine (scripts/engine.py), and only plans that passed every
//    3.0 gate there: data checks, walk-forward evidence after costs, friction, the simulation, the
//    severe-news veto. While the engine approves nothing, AutoPilot stays in cash.
//  - Every proposal goes through the independent risk engine (risk.js) first, again at the moment of
//    the order. Nothing here can place an order any other way.
//  - Review mode (the default): AutoPilot proposes, you approve or skip each one, within 10 minutes.
//    Auto mode: it places approved, vetted plans by itself.
//  - It runs only while a Tradomania tab is open. When every tab is closed nothing watches it; when
//    one opens again, stops and targets are settled from recorded bars, the same way as manual paper
//    trades. The engine's public paper book is the part that runs in the background (GitHub Actions).
//  - No broker, no keys, no real money: the orders are paper.js orders with simulated fills.
//
// The state machine below is pure (tests run it); the controller at the end wires it to the page.
import * as P from './paper.js';
import {vet, bookState, LIMITS} from './risk.js';
import {defaultRules} from './fin.js';
import {round, uid} from './util.js';

export const VERSION = 'autopilot-3.0.0';
export const START = {india: 100000, crypto: 1000};
export const MARKETS = ['india', 'crypto'];
const LOG_MAX = 300, SEEN_MAX = 400;

export function create(now = Date.now(), capital = START) {
  return {v: 1, version: VERSION, status: 'off', mode: 'review', created: now, updated: now,
    books: {india: P.createAccount('india', capital.india || START.india, now), crypto: P.createAccount('crypto', capital.crypto || START.crypto, now)},
    proposals: [], log: [], seen: {}, emergency: null, reports: [], drift: null, pauseReason: null};
}
const clone = x => JSON.parse(JSON.stringify(x));
function note(p, now, kind, text, extra = {}) { p.log.push({at: now, kind, text, ...extra}); if (p.log.length > LOG_MAX) p.log.splice(0, p.log.length - LOG_MAX); }

// ---------------------------------------------------------------- commands
/** start | pause | resume | stop | emergency | clear | mode:auto | mode:review. Returns {pilot, ok, error}. */
export function command(p0, cmd, now = Date.now(), opts = {}) {
  const p = clone(p0);
  const was = p.status;
  if (cmd === 'mode:auto' || cmd === 'mode:review') { p.mode = cmd.slice(5); note(p, now, 'mode', cmd.slice(5)); }
  else if (cmd === 'start' || cmd === 'resume') {
    if (was === 'emergency') return {pilot: p0, ok: false, error: 'emergencyNeedsReview'};
    p.status = 'running'; p.pauseReason = null; note(p, now, 'status', 'running', {from: was});
  } else if (cmd === 'pause') {
    if (was !== 'running') return {pilot: p0, ok: false, error: 'notRunning'};
    p.status = 'paused'; p.pauseReason = opts.reason || 'user'; note(p, now, 'status', 'paused', {reason: p.pauseReason});
  } else if (cmd === 'stop') {
    if (was === 'emergency') return {pilot: p0, ok: false, error: 'emergencyNeedsReview'};
    p.status = 'stopped'; note(p, now, 'status', 'stopped');
    for (const x of p.proposals) if (x.status === 'pending') { x.status = 'expired'; x.why = 'stopped'; }
  } else if (cmd === 'emergency') {
    p.status = 'emergency'; p.emergency = {at: now, reason: opts.reason || 'user', pending: MARKETS.flatMap(m => Object.keys(p.books[m].positions).map(s => m + ':' + s))};
    for (const x of p.proposals) if (x.status === 'pending') { x.status = 'expired'; x.why = 'emergency'; }
    note(p, now, 'status', 'emergency', {reason: p.emergency.reason});
  } else if (cmd === 'clear') {
    if (was !== 'emergency') return {pilot: p0, ok: false, error: 'notEmergency'};
    if (!opts.ack) return {pilot: p0, ok: false, error: 'needsAck'};
    if (p.emergency && p.emergency.pending.length) return {pilot: p0, ok: false, error: 'stillClosing'};
    p.status = 'paused'; p.pauseReason = 'afterEmergency'; note(p, now, 'status', 'paused', {reason: 'afterEmergency'});
  } else return {pilot: p0, ok: false, error: 'unknown'};
  p.updated = now;
  return {pilot: p, ok: true};
}

// ---------------------------------------------------------------- the engine's approved plans
/** Plans the engine approved (every gate passed) from engine.json, as AutoPilot candidates. */
export function candidatesFrom(engine) {
  if (!engine || !engine.picks) return [];
  const out = [], fallback = new Set(engine.desks?.data?.qc?.providers?.fallback || []);
  for (const kind of ['stock', 'crypto']) for (const pk of engine.picks[kind] || []) {
    const d = pk.decision || {};
    if (!pk.plan) continue;
    out.push({id: pk.forecast_id || `${kind}:${pk.sym}:${engine.built_at}`, sym: pk.sym, name: pk.name, market: kind === 'stock' ? 'india' : 'crypto', sector: pk.sector,
      entry: pk.plan.entry, stop: pk.plan.stop, target: pk.plan.target, tR: pk.plan.tR, evNet: pk.tm?.ev_net ?? pk.tm?.best?.ev ?? null, tf: pk.tm?.tf ?? null, sf: pk.tm?.sf ?? null,
      costR: pk.plan.cost_r ?? null, variant: pk.plan.stop_rule, qc: pk.qc, fallback: fallback.has(pk.sym), state: pk.state,
      // approved = a fresh trigger whose every engine gate passed (data, trigger, chase, friction, simulation, symbol and market
      // evidence, news). The engine's own book limits (stage "risk" with reasons, or "broker") are about its book, not yours.
      engineOk: pk.state === 'fresh' && Array.isArray(pk.gates) && pk.gates.length > 0 && pk.gates.every(g => g.ok) && d.stage !== 'gates',
      reasons: d.reasons || [], builtAt: (engine.built_at || 0) * 1000, forecast: pk.forecast_id || null, tick: pk.tm?.tick ?? null});
  }
  return out;
}

// ---------------------------------------------------------------- one tick
/** env: {now, engine, quoteOf(sym), statusOf(market), rulesOf(market), liqOf(market, sym), dayKeyOf(market, ms), weekKeyOf(market, ms), marksOf(book)}.
    Expires old proposals, turns new approved plans into proposals (review) or vetted paper orders (auto),
    writes post-trade reports, and pauses itself if results drift far below what was expected. */
export function tick(p0, env) {
  const p = clone(p0), now = env.now, events = [];
  for (const x of p.proposals) if (x.status === 'pending' && now >= x.expires) { x.status = 'expired'; x.why = 'timeout'; events.push({type: 'expired', id: x.id}); }
  if (p.proposals.length > 60) p.proposals = p.proposals.slice(-60);
  if (p.status === 'running') {
    for (const c of candidatesFrom(env.engine)) {
      if (p.seen[c.id]) continue;
      p.seen[c.id] = now;
      if (!c.engineOk) continue;   // the engine's own rejections are shown on the engine page; AutoPilot never sees them as ideas
      if (p.mode === 'auto') { const r = placeVetted(p, c, env, 'auto'); events.push(r); }
      else {
        const v = vetFor(p, c, env);
        const prop = {id: uid('prop_'), at: now, expires: now + LIMITS.proposalTtlMin * 60000, cand: c, status: 'pending', checks: v.checks, pass: v.pass, qty: v.qty, lossNet: v.lossNet};
        p.proposals.push(prop);
        note(p, now, 'proposal', c.sym, {market: c.market, pass: v.pass});
        events.push({type: 'proposal', id: prop.id, sym: c.sym, pass: v.pass});
      }
    }
    const keys = Object.keys(p.seen);
    if (keys.length > SEEN_MAX) for (const k of keys.sort((a, b) => p.seen[a] - p.seen[b]).slice(0, keys.length - SEEN_MAX)) delete p.seen[k];
  }
  reportsFor(p, now);
  const d = driftOf(p);
  p.drift = d;
  if (d.flag && p.status === 'running') { p.status = 'paused'; p.pauseReason = 'drift'; note(p, now, 'status', 'paused', {reason: 'drift', d}); events.push({type: 'drift', d}); }
  p.updated = now;
  return {pilot: p, events};
}
function vetFor(p, c, env) {
  const book = p.books[c.market];
  const sectors = {}; for (const t of book.trades) if (t.plan && t.plan.sector) sectors[t.sym] = t.plan.sector;
  const bs = bookState(book, {dayKeyOf: ms => env.dayKeyOf(c.market, ms), weekKeyOf: ms => env.weekKeyOf(c.market, ms), now: env.now, marks: env.marksOf ? env.marksOf(book) : {}});
  return vet(c, {now: env.now, pilotStatus: p.status, status: env.statusOf(c.market), quote: env.quoteOf(c.sym), rules: env.rulesOf(c.market), liq: env.liqOf(c.market, c.sym),
    book, bs, sectors});
}
/** Vet again and, if every hard check passes, place the paper order with its stop and target. Mutates p. */
export function placeVetted(p, c, env, how) {
  const now = env.now, v = vetFor(p, c, env);
  if (!v.pass) {
    const failed = v.checks.filter(x => !x.ok && x.hard).map(x => x.id);
    note(p, now, 'blocked', c.sym, {market: c.market, failed, how});
    return {type: 'blocked', sym: c.sym, failed, checks: v.checks};
  }
  const book = p.books[c.market], q = env.quoteOf(c.sym);
  const req = {sym: c.sym, name: c.name, side: 'buy', type: 'market', qty: v.qty, sl: c.stop, tp: c.target, product: c.market === 'india' ? 'intraday' : 'spot',
    key: 'ap:' + c.id, strategy: 'autopilot', note: 'AutoPilot (' + how + ')',
    plan: {source: 'engine', forecast: c.forecast, entry: c.entry, stop: c.stop, target: c.target, evNet: c.evNet, tf: c.tf, sf: c.sf, costR: c.costR, variant: c.variant,
      sector: c.sector, lossNet: v.lossNet, risk: VERSION, checks: v.checks.length, how}};
  const r = P.place(book, req, q, {now, status: env.statusOf(c.market), liq: env.liqOf(c.market, c.sym), marks: env.marksOf ? env.marksOf(book) : {}});
  if (r.error) { note(p, now, 'refused', c.sym, {market: c.market, error: r.error}); return {type: 'refused', sym: c.sym, error: r.error}; }
  p.books[c.market] = r.acc;
  note(p, now, 'placed', c.sym, {market: c.market, qty: v.qty, how});
  return {type: 'placed', sym: c.sym, qty: v.qty, events: r.events};
}
/** Review mode: the person approves a pending proposal; it is vetted again now. */
export function approve(p0, id, env) {
  const p = clone(p0), x = p.proposals.find(y => y.id === id);
  if (!x || x.status !== 'pending') return {pilot: p0, result: {type: 'gone'}};
  if (env.now >= x.expires) { x.status = 'expired'; x.why = 'timeout'; return {pilot: p, result: {type: 'expired'}}; }
  const r = placeVetted(p, x.cand, env, 'review');
  x.status = r.type === 'placed' ? 'placed' : 'blocked'; x.result = r.type; x.failed = r.failed || null;
  p.updated = env.now;
  return {pilot: p, result: r};
}
export function skip(p0, id, now) {
  const p = clone(p0), x = p.proposals.find(y => y.id === id);
  if (!x || x.status !== 'pending') return {pilot: p0};
  x.status = 'skipped'; note(p, now, 'skipped', x.cand.sym, {market: x.cand.market}); p.updated = now;
  return {pilot: p};
}
/** Replace one market's book after the controller ran exits on it (stops, targets, square-off, emergency closes). */
export function withBook(p0, market, acc, now) {
  if (acc === p0.books[market]) return p0;
  const p = {...p0, books: {...p0.books, [market]: acc}, updated: now};
  if (p.emergency) {
    const pend = p.emergency.pending.filter(k => { const [m, s] = k.split(':'); return !!p.books[m].positions[s]; });
    if (pend.length !== p.emergency.pending.length) p.emergency = {...p.emergency, pending: pend};
  }
  return p;
}

// ---------------------------------------------------------------- after the trade
/** One report per closed AutoPilot trade: the plan, what happened, the costs, and how it compared. */
export function reportsFor(p, now) {
  const have = new Set(p.reports.map(r => r.trade));
  for (const m of MARKETS) for (const t of p.books[m].trades) {
    if (t.status !== 'closed' || t.strategy !== 'autopilot' || have.has(t.id)) continue;
    const pl = t.plan || {}, last = t.exits[t.exits.length - 1] || {}, o = p.books[m].orders.find(x => x.id === last.order) || {};
    const why = last.why === 'stop' ? 'stop' : o.parent && o.type === 'limit' ? 'target' : /square-off/i.test(o.note || '') ? 'squareOff'
      : String(o.key || '').startsWith('ap:emg:') ? 'emergency' : 'manual';
    const slipBps = pl.entry ? (t.entryAvg / pl.entry - 1) * 1e4 : null;
    p.reports.push({trade: t.id, sym: t.sym, market: m, at: now, opened: t.openedAt, closed: t.closedAt, plan: {entry: pl.entry, stop: pl.stop, target: pl.target, evNet: pl.evNet, tf: pl.tf, variant: pl.variant},
      entryFill: t.entryAvg, exitFill: t.exitAvg, exit: why, slipBps: slipBps != null ? round(slipBps, 1) : null, gross: t.gross, costs: t.costs, net: t.net, R: t.R,
      vsExpected: t.R != null && pl.evNet != null ? round(t.R - pl.evNet, 3) : null, emergency: !!(p.emergency && t.closedAt >= p.emergency.at)});
  }
  if (p.reports.length > 200) p.reports = p.reports.slice(-200);
}
/** Drift: over the last 10 closed AutoPilot trades, results far below what the engine expected. */
export function driftOf(p, n = 10, gap = -0.5) {
  const rs = p.reports.filter(r => r.R != null && r.plan.evNet != null).slice(-n);
  if (rs.length < n) return {n: rs.length, need: n, flag: false};
  const real = rs.reduce((a, r) => a + r.R, 0) / rs.length, exp = rs.reduce((a, r) => a + r.plan.evNet, 0) / rs.length;
  return {n: rs.length, real: round(real, 3), exp: round(exp, 3), gap: round(real - exp, 3), flag: real < 0 && real - exp < gap};
}
export function summary(p, marksOf = () => ({})) {
  const out = {};
  for (const m of MARKETS) {
    const b = p.books[m], closed = b.trades.filter(t => t.status === 'closed'), mk = marksOf(b);
    const eq = P.equity(b, mk), net = closed.reduce((a, t) => a + t.net, 0);
    out[m] = {start: b.start, equity: eq, ret: (eq / b.start - 1) * 100, open: Object.keys(b.positions).length, closed: closed.length, net: round(net, 2),
      wins: closed.filter(t => t.net > 0).length, costs: round(closed.reduce((a, t) => a + (t.costs || 0), 0), 2)};
  }
  return out;
}

// ---------------------------------------------------------------- the browser controller
// Kept below the pure part so the tests can import this file without a page. Everything that touches
// prices, storage or timers happens here.
let ctl = null;
export function controller() { return ctl; }
export async function boot(deps) {
  // deps: {store, withLock, emit, on, D, quote, getBars, statusFor, istParts, utcParts, rulesFor, liqFor, newestStockDay}
  if (ctl) return ctl;
  const {store, withLock, emit, on} = deps;
  const KEY = 'autopilot';
  let p = store.get(KEY, null);
  if (!p || p.v !== 1 || !p.books) p = null;
  const dayKeyOf = (m, ms) => (m === 'india' ? deps.istParts(new Date(ms)) : deps.utcParts(new Date(ms))).key;
  const weekKeyOf = (m, ms) => { const k = dayKeyOf(m, ms), [y, mo, d] = k.split('-').map(Number), t = Date.UTC(y, mo - 1, d), wd = (new Date(t).getUTCDay() + 6) % 7; return new Date(t - wd * 864e5).toISOString().slice(0, 10); };
  const rulesOf = m => ({...defaultRules(m, (p || create()).books[m].start), ...(store.get('autopilot-rules', {})[m] || {}), paper: true});
  const marksOf = b => P.marks(b, s => deps.quote(s));
  const statusOf = m => deps.statusFor(m, new Date(), m === 'india' ? deps.newestStockDay() || null : null);
  const env = () => ({now: Date.now(), engine: deps.D.engine, quoteOf: s => deps.quote(s), statusOf, rulesOf, liqOf: (m, s) => deps.liqFor(m, s), dayKeyOf, weekKeyOf, marksOf});
  async function save(fn) {
    return withLock('autopilot', async () => {
      const fresh = store.get(KEY, null); if (fresh && fresh.v === 1) p = fresh;
      const r = await fn(p);
      if (r && r.pilot && r.pilot !== p) { p = r.pilot; if (!store.set(KEY, p)) return {...r, error: 'storage'}; emit('autopilot', p); }
      return r;
    });
  }
  async function exits() {   // stops, targets, the 3:20 PM square-off and emergency closes, on the AutoPilot books
    if (!p) return;
    for (const m of MARKETS) {
      const book = p.books[m];
      const syms = [...new Set([...Object.keys(book.positions), ...book.orders.filter(o => o.status === 'open' || o.status === 'partial').map(o => o.sym)])];
      for (const sym of syms) {
        await save(async cur => {
          let acc = cur.books[m];
          const ctx = {now: Date.now(), status: statusOf(m), liq: deps.liqFor(m, sym), marks: marksOf(acc)};
          if (m === 'india') {   // settle from completed 5-minute bars, as the manual practice account does
            let B = null; try { B = await deps.getBars(sym); } catch (e) { B = null; }
            if (B && deps.D.engine) {
              const built = deps.D.engine.built_at * 1000, since = (acc.checked || {})[sym] || acc.positions[sym]?.openedAt || Date.now();
              const bars = [];
              for (const d of B.days) d.t.forEach((mm, i) => { const [y, mo, dd] = d.d.split('-').map(Number); const at = Date.UTC(y, mo - 1, dd) + mm * 60000 - 330 * 60000; if (at >= since && at + 300000 <= built) bars.push({at, min: mm, b: d.b[i]}); });
              if (bars.length) { const x = P.catchUp(acc, sym, bars, ctx); acc = x.changed ? x.acc : clone(acc); (acc.checked = acc.checked || {})[sym] = bars[bars.length - 1].at + 300000; }
            }
          } else { const q = deps.quote(sym); if (q) { const x = P.onQuote(acc, sym, q, ctx); if (x.changed) acc = x.acc; } }
          if (cur.status === 'emergency' && acc.positions[sym]) { const x = P.closePosition(acc, sym, acc.positions[sym].qty, deps.quote(sym), {...ctx, confirmDup: true}, 'ap:emg:' + sym + ':' + cur.emergency.at); if (!x.error) acc = x.acc; }
          return {pilot: withBook(cur, m, acc, Date.now())};
        });
      }
      await save(async cur => { const a = P.expire(cur.books[m], {now: Date.now(), status: statusOf(m), marks: marksOf(cur.books[m])}); return {pilot: withBook(cur, m, a.acc, Date.now())}; });
    }
  }
  async function step() {
    if (!p) return;
    await exits();
    await save(async cur => tick(cur, env()));
  }
  ctl = {
    get: () => p,
    exists: () => !!p,
    async enable(capital) { return save(async () => ({pilot: create(Date.now(), capital)})); },
    async cmd(c, opts) { const r = await save(async cur => command(cur, c, Date.now(), opts)); if (c === 'emergency') await exits(); return r; },
    async approve(id) { return save(async cur => { const r = approve(cur, id, env()); return {pilot: r.pilot, result: r.result}; }); },
    async skip(id) { return save(async cur => skip(cur, id, Date.now())); },
    async remove() { return withLock('autopilot', async () => { store.del(KEY); p = null; emit('autopilot', null); return {ok: true}; }); },
    step, env, rulesOf, statusOf, marksOf
  };
  on(KEY, v => { if (v && v.v === 1) p = v; });
  setInterval(() => { step().catch(e => console.warn('AutoPilot step failed', e)); }, 20000);
  addEventListener('t2:data', () => { step().catch(() => {}); });
  setTimeout(() => { step().catch(() => {}); }, 2500);
  return ctl;
}
