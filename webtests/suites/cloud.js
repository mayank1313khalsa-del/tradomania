// Cloud paper trading (supabase/functions/_shared): the Edge Functions' request flow and price worker,
// run against an in-memory stand-in for the database. One request or worker run is one case.
//
// Checked: every saved account passes the engine's own audit; a saved version goes up by exactly one
// per change; the answer is the saved copy; fills happen only at the server's prices (prices or fills
// a browser sends are ignored); a repeated order key places nothing; a write that loses a race is run
// again on the newer copy and loses nothing; the rate limit holds; bad requests are refused; the
// worker fills what recorded bars touched, never from bars before an order existed, settles a bar
// that touched both the stop and the target as the stop, and changes nothing when run twice; and the
// server gives the same results as the browser's engine for the same request and prices.
import * as P from '../../site/js/core/paper.js';
import {istDate} from '../../site/js/core/clock.js';
import {handle, settle, cleanReq, symbolsFor, workCount, startFor, statusAt} from '../../supabase/functions/_shared/handler.js';
import {serveRequest, runWorker} from '../../supabase/functions/_shared/service.js';
import {Suite, rng, readText} from '../lib.js';

const SYMS = {india: ['RELIANCE', 'TCS', 'IDEA'], crypto: ['BTC', 'ETH', 'DOGE']};
const START_PX = {RELIANCE: 1246, TCS: 3400, IDEA: 7.9, BTC: 45000, ETH: 2400, DOGE: 0.142};
const DAYS = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'];
const live = o => o.status === 'open' || o.status === 'partial';
const clone = x => JSON.parse(JSON.stringify(x));
const J = x => JSON.stringify(x);

/** The database, in memory. Copies in and out, as a real one would. */
function memDb(clock) {
  const rows = new Map(), audit = [], quotes = new Map(), key = (u, m) => u + '|' + m;
  const db = {
    rows, audit, quotes, interfere: null,
    async recentRequests(u, since) { return audit.filter(a => a.userId === u && !a.byWorker && a.at >= since).length; },
    async getAccount(u, m) { const x = rows.get(key(u, m)); return x ? {doc: clone(x.doc), version: x.version} : null; },
    async insertAccount(u, m, doc, work) { if (rows.has(key(u, m))) return false; rows.set(key(u, m), {doc: clone(doc), version: 1, work}); return true; },
    async updateAccount(u, m, doc, version, work) {
      if (db.interfere) { const f = db.interfere; db.interfere = null; f(rows.get(key(u, m))); }   // another device writes first
      const x = rows.get(key(u, m));
      if (!x || x.version !== version) return false;
      rows.set(key(u, m), {doc: clone(doc), version: version + 1, work}); return true;
    },
    async audit(row) { audit.push({...clone(row), at: clock()}); },
    async accountsWithWork(m, limit) {
      return [...rows.entries()].filter(([k, x]) => k.endsWith('|' + m) && x.work > 0).slice(0, limit).map(([k, x]) => ({userId: k.split('|')[0], doc: clone(x.doc), version: x.version}));
    },
    async saveQuotes(list) { for (const q of list) quotes.set(q.market + '|' + q.sym, q); },
    get: (u, m) => rows.get(key(u, m)),
  };
  return db;
}

export const seen = {fills: 0, races: 0, replays: 0, refused: 0, barFills: 0, stops: 0};
export async function run({sessions = 240, steps = [10, 24], seed = 37} = {}) {
  const S = new Suite('Cloud accounts: server requests and the price worker', seed), r = rng(seed);
  for (const k in seen) seen[k] = 0;
  await sharedCopies(S);
  for (let k = 0; k < sessions; k++) await session(S, r, k % 2 ? 'crypto' : 'india', steps);
  await guards(S, r);
  await worker(S, r, Math.max(40, sessions));
  // the cases above must actually reach what they check
  const want = {fills: sessions * 2, races: sessions / 10, replays: sessions / 10, refused: sessions / 5, barFills: sessions / 2, stops: sessions / 5};
  for (const k in want) S.check(seen[k] >= want[k], `coverage: ${k} reached (${seen[k]} of at least ${want[k]})`);
  return S;
}

// The functions run copies of the browser's engine; a stale copy would quietly differ.
async function sharedCopies(S) {
  for (const f of ['paper.js', 'fin.js', 'util.js', 'clock.js']) {
    S.case();
    const a = await readText('site/js/core/' + f), b = await readText('supabase/functions/_shared/' + f);
    S.check(a === b, `supabase/functions/_shared/${f} is a copy of site/js/core/${f} (run supabase/sync-shared.sh)`);
  }
}

function market0(r, market) {
  const now = market === 'india' ? +istDate(r.pick(DAYS), r.int(560, 900)) : Date.UTC(2026, 11, 18) + r.int(0, 86399) * 1000;
  const px = {};
  for (const s of SYMS[market]) px[s] = START_PX[s] * r.uniform(0.9, 1.1);
  return {now, px};
}
const tick = v => v >= 1 ? Math.round(v * 100) / 100 : Math.round(v * 1e6) / 1e6;
function serverQuote(market, s, px, now, r) {
  const p = tick(px[s]);
  if (market === 'crypto') { const h = r.uniform(0.00002, 0.0006); return {price: p, bid: tick(px[s] * (1 - h)), ask: tick(px[s] * (1 + h)), bidQty: 1e9, askQty: 1e9, ts: now, src: 'binance-rest', cur: 'USDT'}; }
  return {price: p, ts: now - r.int(0, 120000), src: 'engine-yahoo', cur: 'INR', delayed: true};
}

async function session(S, r, market, [lo, hi]) {
  let {now, px} = market0(r, market);
  const db = memDb(() => now), user = 'u' + r.int(1, 1e9), syms = SYMS[market];
  const served = {};   // the quotes the server used in the last request
  const prices = async (m, list, t) => { const quotes = {}; for (const s of list) if (px[s]) quotes[s] = serverQuote(m, s, px, t, r); Object.assign(served, quotes); return {quotes, liq: {}, dataDay: null}; };
  const call = (op, args) => serveRequest({db, userId: user, body: {market, op, args}, prices, now: () => now, maxPerMinute: 1e9});

  // open, twice: the second changes nothing
  S.case();
  const start = market === 'crypto' ? r.pick([100, 1000, 25000]) : r.pick([10000, 100000, 1000000]);
  let res = await call('open', {start});
  S.check(res.status === 200 && db.get(user, market)?.version === 1 && db.get(user, market).doc.start === start, 'open creates the account', res.body);
  res = await call('open', {start: start * 2});
  S.check(res.status === 200 && db.get(user, market).version === 1 && db.get(user, market).doc.start === start, 'a second open changes nothing');

  let lastPlace = null, keyN = 0, marker = 0;
  const n = r.int(lo, hi);
  for (let i = 0; i < n; i++) {
    now += market === 'india' ? r.int(5, 900) * 1000 : r.int(1, 120) * 1000;
    for (const s of syms) px[s] *= Math.exp(r.normal() * 0.003);
    const before = clone(db.get(user, market)), acc = before.doc, pos = Object.keys(acc.positions), open = acc.orders.filter(live);
    let raced = false;
    const op = r.pick(['place', 'place', 'place', 'cancel', 'modify', 'close', 'protect', 'note', 'sync', 'sync', 'replay', 'race', 'reset']);
    let args, injected = null;
    S.case();
    for (const k in served) delete served[k];
    if (op === 'place' || op === 'race' || (op === 'replay' && !lastPlace)) {
      const s = r.pick(syms), p = px[s], side = r() < 0.75 || !pos.length ? 'buy' : 'sell', sym = side === 'sell' ? r.pick(pos) : s;
      const unit = market === 'india' ? 1 : 1e-6, budget = acc.start * r.uniform(0.01, 0.3);
      const qty = market === 'india' ? Math.max(1, Math.floor(budget / p)) : Math.max(unit, Math.floor(budget / p * 1e6) / 1e6);
      const type = r() < 0.5 ? 'limit' : 'market', limit = tick(px[sym] * (side === 'buy' ? r.uniform(0.98, 1.01) : r.uniform(0.99, 1.02)));
      injected = r.pick([0.01, 1e9, tick(px[sym] * 0.5)]);
      args = {req: {sym, side, type, qty: side === 'sell' ? Math.min(qty, acc.positions[sym]?.qty || qty) : qty, limit: type === 'limit' ? limit : null,
        sl: side === 'buy' && r() < 0.5 ? tick(px[sym] * 0.97) : null, tp: side === 'buy' && r() < 0.5 ? tick(px[sym] * 1.04) : null,
        product: r() < 0.8 ? 'intraday' : 'delivery', tif: r.pick(['day', 'gtc']), key: 'k' + (++keyN), confirmDup: true,
        // what a tampered browser might add: none of it may matter
        price: injected, avgPx: injected, px: injected, fill: {px: injected}, cash: 1e12, status: 'filled', filled: qty},
        quotes: {[sym]: {price: injected, ts: now, src: 'binance-ws'}}, cash: 1e12};
      if (op === 'race') db.interfere = row => { row.doc.raceMarker = ++marker; row.version += 1; raced = true; };
      res = await call('place', args);
      lastPlace = args;
    } else if (op === 'replay') {
      res = await call('place', lastPlace);
    } else if (op === 'cancel') res = await call('cancel', {id: open.length && r() < 0.9 ? r.pick(open).id : 'nope'});
    else if (op === 'modify') {
      const o = open.length ? r.pick(open) : null;
      res = await call('modify', {id: o ? o.id : 'nope', patch: o?.type === 'limit' ? {limit: tick(o.limit * r.uniform(0.99, 1.01)), price: injected} : o?.type === 'stop' ? {trigger: tick(o.trigger * r.uniform(0.98, 1.0))} : {qty: (o?.qty || 1) + 1}});
    } else if (op === 'close') {
      const s = pos.length ? r.pick(pos) : 'BTC', q = acc.positions[s]?.qty;
      res = await call('close', {sym: s, qty: q ? (market === 'india' ? Math.max(1, Math.floor(q * r.uniform(0.2, 1))) : +(q * r.uniform(0.2, 1)).toFixed(6)) : 1, key: 'c' + (++keyN), price: 0.01});
    } else if (op === 'protect') {
      const s = pos.length ? r.pick(pos) : 'TCS';
      res = await call('protect', {sym: s, sl: px[s] ? tick(px[s] * r.uniform(0.95, 0.995)) : 1, tp: r() < 0.6 && px[s] ? tick(px[s] * r.uniform(1.01, 1.06)) : ''});
    } else if (op === 'note') {
      const tr = acc.trades.length ? r.pick(acc.trades) : null;
      res = await call('note', {id: tr ? tr.id : 'nope', notes: 'x'.repeat(r.int(0, 3000)), tags: ['a', 'b', 7, {x: 1}]});
    } else if (op === 'sync') res = await call('sync', {});
    else if (op === 'reset') { args = {start: r.pick([start, 5, 1e12, 'abc'])}; res = await call('reset', args); }

    db.interfere = null;
    const after = db.get(user, market), b = res.body;
    S.check(res.status === 200, `${op}: answered`, res);
    const changed = J(after.doc) !== J(before.doc);
    const bump = raced ? 2 : changed ? 1 : 0;
    S.check(after.version === before.version + bump, `${op}: version moves by one per change`, {before: before.version, after: after.version, changed, raced});
    S.check(J(b.acc) === J(after.doc) && b.version === after.version, `${op}: the answer is the saved copy`);
    const errs = P.audit(after.doc);
    S.check(!errs.length, `${op}: saved account passes the audit`, errs);
    if (raced) { seen.races++; S.check(after.doc.raceMarker === marker, 'race: the other write is kept (no lost update)'); }
    if (b.error) seen.refused++;
    if (op === 'replay' && lastPlace && before.doc.keys?.[lastPlace.req.key]) { seen.replays++; S.check(!changed && b.idempotent, 'replay: a repeated order key places nothing', b); }
    if (op === 'reset') S.check(after.doc.start === startFor(market, args.start), 'reset: start kept inside the allowed range', {start: after.doc.start, asked: args.start});
    // fills only at the server's prices
    const newFills = after.doc.fills.slice(before.doc.fills.length);
    for (const f of newFills) {
      seen.fills++;
      const q = served[f.sym];
      S.check(!!q, `${op}: a fill had a server quote`, f);
      if (q) S.check(f.px >= q.price * 0.9 && f.px <= q.price * 1.1 && f.px !== injected, `${op}: fill price comes from the server quote`, {px: f.px, quote: q.price, injected});
    }
  }
}

// Bad requests and the rate limit.
async function guards(S, r) {
  let now = Date.UTC(2026, 11, 18, 10);
  const db = memDb(() => now), prices = async () => ({quotes: {}, liq: {}, dataDay: null});
  const ask = (body, extra = {}) => serveRequest({db, userId: 'g', body, prices, now: () => now, maxPerMinute: 5, ...extra});
  const expect = async (body, status, what, extra) => { S.case(); const x = await ask(body, extra); S.check(x.status === status, what, x); return x; };
  await expect({market: 'crypto', op: 'place', args: {}}, 401, 'no user: refused', {userId: null});
  await expect({market: 'demo', op: 'open', args: {}}, 400, 'demo market: not on the server');
  await expect({market: 'crypto', op: 'settle', args: {}}, 400, 'the worker\'s settle is not callable from a browser');
  await expect({market: 'crypto', op: 'place', args: {}}, 404, 'no account yet: refused');
  await expect({market: 'crypto', op: 'open', args: {start: 1000, pad: 'x'.repeat(9000)}}, 413, 'oversized request: refused');
  await expect({market: 'crypto', op: 'open', args: [1, 2]}, 200, 'array args: treated as empty');
  await expect({market: 'crypto', op: 'note', args: 'text'}, 200, 'text args: treated as empty');
  // 5 audited requests a minute: open + note + 3 more, then 429; sync is never counted or limited
  for (let i = 0; i < 3; i++) await expect({market: 'crypto', op: 'cancel', args: {id: 'x'}}, 200, 'under the limit: answered');
  await expect({market: 'crypto', op: 'cancel', args: {id: 'x'}}, 429, 'over the limit: refused');
  await expect({market: 'crypto', op: 'sync', args: {}}, 200, 'sync is not rate limited');
  now += 61000;
  await expect({market: 'crypto', op: 'cancel', args: {id: 'x'}}, 200, 'a minute later: answered again');
  // a write that keeps losing its race ends in a plain "busy", not a lost update
  S.case();
  let bumps = 0;
  const stubborn = {...db, async updateAccount(u, m, doc, v, w) { bumps++; const x = db.get(u, m); x.version += 1; return false; }};
  const x = await serveRequest({db: stubborn, userId: 'g', body: {market: 'crypto', op: 'reset', args: {start: 500}}, prices, now: () => now, maxPerMinute: 99});
  S.check(x.status === 409 && bumps === 4 && db.get('g', 'crypto').doc.start !== 500, 'four lost races: busy, nothing half-written', {x, bumps});
  // cleanReq keeps only engine fields
  for (let i = 0; i < 200; i++) {
    S.case();
    const junk = {sym: r.pick(['btc', 'TCS<script>', 'M&M', '', 7]), side: r.pick(['buy', 'sell', 'short', null]), type: r.pick(['market', 'limit', 'stop', {}]),
      qty: r.pick([1, '2', 'x', -1, null, {}]), limit: r.pick([10, '10.5', 'NaN', null]), product: r.pick(['delivery', 'margin', null]), price: 1, avgPx: 2, plan: r.pick([null, {state: 'met', entry: '5', evil: 'x'}, 'x'])};
    const c = cleanReq(junk);
    S.check(J(Object.keys(c).sort()) === J(['confirmDup', 'key', 'limit', 'name', 'note', 'plan', 'product', 'qty', 'side', 'strategy', 'sym', 'tif', 'type'].sort()) || c.key === undefined, 'cleanReq: engine fields only', c);
    S.check(['buy', 'sell'].includes(c.side) && ['market', 'limit'].includes(c.type) && /^[A-Z0-9&\-_.^]*$/.test(c.sym) && (c.qty === null || Number.isFinite(c.qty)), 'cleanReq: values cleaned', c);
    S.check(!('price' in c) && !('avgPx' in c) && (c.plan === null || !('evil' in c.plan)), 'cleanReq: no prices or unknown plan fields', c);
  }
}

// The price worker: recorded bars fill touched orders; a second run changes nothing; the server matches the browser engine.
async function worker(S, r, n) {
  for (let k = 0; k < n; k++) {
    const market = k % 2 ? 'crypto' : 'india';
    let {now, px} = market0(r, market);
    if (market === 'india') now = +istDate(r.pick(DAYS), r.int(570, 870));
    const db = memDb(() => now), user = 'w' + k, s = r.pick(SYMS[market]);
    const prices = async (m, list, t) => { const quotes = {}; for (const x of list) quotes[x] = serverQuote(m, x, px, t, r); return {quotes, liq: {}, dataDay: null}; };
    const call = (op, args) => serveRequest({db, userId: user, body: {market, op, args}, prices, now: () => now, maxPerMinute: 1e9});
    await call('open', {start: market === 'crypto' ? 10000 : 1000000});
    const p0 = px[s], unit = market === 'india' ? 1 : 0.001;
    const qty = market === 'india' ? Math.max(1, Math.floor(20000 / p0)) : Math.floor(2000 / p0 * 1e6) / 1e6;
    // a resting buy limit 1-3% below, bars that dip through it later; bars from before the order must not count
    const limit = tick(p0 * r.uniform(0.97, 0.99));
    S.case();
    let res = await call('place', {req: {sym: s, side: 'buy', type: 'limit', qty, limit, sl: tick(limit * 0.97), tp: tick(limit * 1.05), product: 'intraday', tif: 'gtc', key: 'w', confirmDup: true}});
    const created = now, ord = res.body.acc.orders.find(o => o.key === 'w');
    S.check(res.status === 200 && ord && live(ord), 'worker: the resting order was placed', res.body.error);
    if (!ord || !live(ord)) continue;
    // bars: two before the order (both dip through), then a run that stays above, then one that touches
    const barAt = t => Math.floor(t / 300000) * 300000;
    const mk = (at, o, h, l, c) => ({at, min: Math.round(((at + (market === 'india' ? 330 * 60000 : 0)) % 864e5) / 60000), b: [o, h, l, c].map(tick)});
    const t0 = barAt(created);
    const early = [mk(t0 - 600000, p0, p0, limit * 0.98, p0), mk(t0 - 300000, p0, p0, limit * 0.99, p0)];
    const above = [], touchAt = r.int(1, 4);
    for (let i = 1; i < touchAt; i++) above.push(mk(t0 + i * 300000, p0, p0 * 1.002, limit * 1.003, p0));
    const tOpen = r() < 0.2 ? limit * 0.995 : p0;   // sometimes it opens below the limit (gap)
    const touch = mk(t0 + touchAt * 300000, tOpen, Math.max(tOpen, p0), Math.min(tOpen, limit * 0.996) * 0.999, p0 * 0.999);
    now = touch.at + 300000 + 1000;
    // the "server price" now is back above the limit, so only the bar can fill it
    px[s] = p0;
    const bars = async () => ({[s]: [...early, ...above, touch]});
    S.case();
    let rep = await runWorker({db, prices, bars, now: () => now});
    let acc = db.get(user, market).doc, o = acc.orders.find(x => x.id === ord.id);
    S.check(o.status === 'filled', 'worker: a bar that touched the limit filled it', {o, touch});
    if (o.status === 'filled') seen.barFills++;
    if (o.status === 'filled') S.check(o.avgPx <= limit + 1e-9 && o.avgPx >= touch.b[2] - 1e-9, 'worker: filled at the limit or better, inside the bar', {px: o.avgPx, limit, bar: touch.b});
    S.check(!acc.fills.some(f => f.quoteAt <= created), 'worker: bars from before the order never fill it');
    S.check(!P.audit(acc).length, 'worker: account passes the audit', P.audit(acc));
    // run again with the same bars and prices: nothing changes
    S.case();
    const v = db.get(user, market).version;
    rep = await runWorker({db, prices, bars, now: () => now});
    S.check(db.get(user, market).version === v, 'worker: a second run with the same bars changes nothing', rep);
    // a bar that touches both the stop and the target settles as the stop
    if (o.status === 'filled' && acc.positions[s]) {
      S.case();
      const leg = acc.orders.filter(x => live(x) && x.parent);
      const sl = leg.find(x => x.type === 'stop'), tp = leg.find(x => x.type === 'limit');
      if (sl && tp) {
        const both = mk(touch.at + 600000, p0, tp.limit * 1.001, sl.trigger * 0.999, p0);
        now = both.at + 300000 + 1000;
        await runWorker({db, prices, bars: async () => ({[s]: [both]}), now: () => now});
        acc = db.get(user, market).doc;
        const sl2 = acc.orders.find(x => x.id === sl.id), tp2 = acc.orders.find(x => x.id === tp.id);
        seen.stops++;
        S.check(sl2.status === 'filled' && tp2.status !== 'filled' && !acc.positions[s], 'worker: a bar through both the stop and the target is settled as the stop', {sl: sl2.status, tp: tp2.status});
        S.check(!P.audit(acc).length, 'worker: account passes the audit after the stop', P.audit(acc));
      }
    }
    // the same request on the same prices gives the same account on the server as in the browser engine
    S.case();
    const base = db.get(user, market).doc, q = serverQuote(market, s, px, now, r), status = statusAt(market, now, null);
    const req = {sym: s, side: 'buy', type: 'market', qty: market === 'india' ? 1 : 0.01, product: 'intraday', tif: 'gtc', key: 'eq', confirmDup: true, strategy: 'manual', name: s, note: ''};
    const server = handle({market, op: 'place', args: {req}, acc: base, quotes: {[s]: q}, now});
    const browser = P.place(base, req, q, {now, status, liq: {}, marks: P.marks(base, x => (x === s ? q : null)), confirmDup: true});
    const view = a => a && J({cash: a.cash, reserved: a.reserved, pos: Object.fromEntries(Object.entries(a.positions).map(([k2, p]) => [k2, [p.qty, p.avg]])),
      orders: a.orders.map(x => [x.sym, x.side, x.type, x.qty, x.filled, x.avgPx, x.status]), fills: a.fills.map(f => [f.sym, f.qty, f.px])});
    S.check(view(server.acc) === view(browser.acc) && (server.error || null) === (browser.error || null), 'server and browser engine agree on the same request and price', {server: server.error, browser: browser.error});
    S.check(J(symbolsFor(base, 'sync').sort()) === J([...new Set([...Object.keys(base.positions), ...base.orders.filter(live).map(x => x.sym)])].sort()), 'worker: visits every symbol with a position or order');
    S.check(workCount(base) === base.orders.filter(live).length + (market === 'india' ? Object.values(base.positions).filter(p => p.product === 'intraday').length : 0), 'worker: counts its work');
  }
  // the 3:20 PM square-off on the server, and DAY orders expiring
  for (let k = 0; k < 60; k++) {
    S.case();
    const day = DAYS[k % DAYS.length], s = 'TCS', px = {TCS: 3400 * (1 + (k % 7) / 100)};
    let now = +istDate(day, 600);
    const db = memDb(() => now), prices = async (m, list, t) => ({quotes: Object.fromEntries(list.map(x => [x, {price: px[x], ts: t - 60000, src: 'engine-yahoo'}])), liq: {}, dataDay: null});
    const call = (op, args) => serveRequest({db, userId: 'sq', body: {market: 'india', op, args}, prices, now: () => now, maxPerMinute: 1e9});
    await call('open', {start: 100000});
    await call('place', {req: {sym: s, side: 'buy', type: 'market', qty: 5, product: 'intraday', key: 'a', confirmDup: true}});
    await call('place', {req: {sym: s, side: 'buy', type: 'limit', qty: 1, limit: tick(px.TCS * 0.9), product: 'delivery', tif: 'day', key: 'b', confirmDup: true}});
    now = +istDate(day, 919);
    await runWorker({db, prices, bars: async () => ({}), now: () => now});
    S.check(!!db.get('sq', 'india').doc.positions[s], 'square-off: not before 3:20 PM');
    now = +istDate(day, 921);
    await runWorker({db, prices, bars: async () => ({}), now: () => now});
    const acc = db.get('sq', 'india').doc;
    S.check(!acc.positions[s], 'square-off: the intraday position is closed after 3:20 PM', Object.keys(acc.positions));
    now = +istDate(day, 935) + 3600000;
    await runWorker({db, prices, bars: async () => ({}), now: () => now});
    const o = db.get('sq', 'india').doc.orders.find(x => x.key === 'b');
    S.check(o && o.status === 'expired', 'DAY order: expired after the session', o?.status);
    S.check(!P.audit(db.get('sq', 'india').doc).length, 'square-off: account passes the audit');
  }
  // settle() on an idle account only records its equity for the curve and the day's start
  for (let k = 0; k < 40; k++) {
    S.case();
    const a = P.createAccount(k % 2 ? 'crypto' : 'india', 1000 * (k + 1), Date.UTC(2026, 11, 18));
    const x = settle({market: a.market, acc: a, now: Date.UTC(2026, 11, 18, 6)});
    const same = (p, q) => J([p.cash, p.reserved, p.positions, p.orders, p.fills, p.trades]) === J([q.cash, q.reserved, q.positions, q.orders, q.fills, q.trades]);
    S.check(same(x.acc, a) && !x.events.length && Object.values(x.acc.dayStart).every(v => v === a.start), 'settle: an idle account only gets its equity snapshot', x.acc.dayStart);
  }
}
