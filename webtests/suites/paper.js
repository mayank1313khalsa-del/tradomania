// Personal paper trading (site/js/core/paper.js): random sessions of everything a user can do,
// with the account checked after every step. One step is one generated case.
//
// After every step: the engine's own audit (cash reconciles with fills, holds match reserved
// cash, sell orders never exceed the position, positions match fills), plus checks from outside
// the engine: a refused action leaves the account untouched, fills happen only at prices the
// quote allowed, no fill on a stale or missing price, limits and stops that were touched did
// fill, DAY orders expire, intraday positions are squared off after 3:20 PM IST, and closed
// trades add up.
import * as P from '../../site/js/core/paper.js';
import {nseStatus, istDate, istParts} from '../../site/js/core/clock.js';
import {Suite, rng} from '../lib.js';

const SYMS = {india: ['RELIANCE', 'TCS', 'IDEA'], crypto: ['BTC', 'ETH', 'DOGE'], demo: ['DEMO1', 'DEMO2']};
const START_PX = {RELIANCE: 1246, TCS: 3400, IDEA: 7.9, BTC: 45000, ETH: 2400, DOGE: 0.142, DEMO1: 500, DEMO2: 80};
const DAYS = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'];
const live = o => o.status === 'open' || o.status === 'partial';

export function run({accounts = 1500, seed = 7} = {}) {
  const S = new Suite('Paper trading: random sessions, checked after every step', seed), r = rng(seed);
  for (let k = 0; k < accounts; k++) session(S, r, ['india', 'crypto', 'demo'][k % 3]);
  return S;
}

function session(S, r, market) {
  let now = market === 'india' ? +istDate(r.pick(DAYS), r.int(540, 935)) : Date.UTC(2026, 11, 18) + r.int(0, 86399) * 1000;
  const start = market === 'crypto' ? r.pick([100, 1000, 25000]) : r.pick([10000, 100000, 1000000]);
  let acc = P.createAccount(market, start, now), keyN = 0;
  const syms = SYMS[market], px = {};
  for (const s of syms) px[s] = START_PX[s] * r.uniform(0.9, 1.1);
  const tick = v => v >= 1 ? Math.round(v * 100) / 100 : Math.round(v * 1e6) / 1e6;
  const status = () => market === 'india' ? nseStatus(new Date(now)) : {open: true, phase: 'open'};
  const ctx = () => ({now, status: status(), liq: market === 'india' && r() < 0.8 ? {avg5mValue: r.logu(2e4, 2e9)} : {}, confirmDup: r() < 0.6});
  const quote = (s, how = 'fresh') => {
    const p = tick(px[s]);
    const age = how === 'stale' ? (market === 'india' ? 25 * 60000 : 60000) : r.int(0, market === 'india' ? 120000 : 2500);
    if (market === 'crypto') {
      const h = r.uniform(0.00002, 0.0006), unit = 1000 / Math.max(px[s], 0.01);
      return {price: p, bid: tick(px[s] * (1 - h)), ask: tick(px[s] * (1 + h)), bidQty: +(unit * r.logu(0.01, 20)).toFixed(6), askQty: +(unit * r.logu(0.01, 20)).toFixed(6),
        ts: now - age, src: how === 'usd' ? 'yahoo' : 'binance-ws'};
    }
    return {price: p, ts: now - age, src: market === 'india' ? 'yahoo' : 'demo'};
  };
  const move = (s, scale) => { px[s] *= Math.exp(r.normal() * scale + (r() < 0.04 ? r.pick([-0.03, 0.03]) : 0)); };
  const qtyOf = v => market === 'india' ? Math.floor(v) : Math.floor(v * 1e6) / 1e6;
  const key = () => (r() < 0.7 ? 'k' + (++keyN) : undefined);

  // ---------------------------------------------------------------- the steps
  const Q = {}, BAR = {};
  const steps = {
    tick() {
      now += market === 'india' ? r.int(5, 1200) * 1000 : r.int(1, 90) * 1000;
      for (const s of syms) move(s, market === 'india' ? 0.002 : 0.0015);
      const c = ctx(); let a = P.expire(acc, c).acc;
      for (const s of syms) { Q[s] = quote(s); a = P.onQuote(a, s, Q[s], c).acc; }
      return {acc: a, ctx: c, kind: 'tick'};
    },
    jump() {   // a long gap: DAY orders must expire
      now += market === 'india' ? r.int(8, 40) * 3600000 : r.int(2, 30) * 3600000;
      for (const s of syms) move(s, 0.01);
      const c = ctx();
      return {acc: P.expire(acc, c).acc, ctx: c, kind: 'jump'};
    },
    marketBuy() {
      const s = r.pick(syms), q = Q[s] = quote(s), c = ctx();
      let qty = qtyOf(acc.cash * r.uniform(0.01, 0.7) / q.price);
      if (r() < 0.04) qty = market === 'india' ? 1.5 : 0.0000001;   // not a valid quantity
      const req = {sym: s, side: 'buy', type: 'market', qty, key: key()};
      if (r() < 0.6) req.sl = tick(q.price * (1 - r.uniform(-0.003, 0.03)));
      if (r() < 0.5) req.tp = tick(q.price * (1 + r.uniform(-0.003, 0.05)));
      return {...P.place(acc, req, q, c), ctx: c, kind: 'marketBuy'};
    },
    limitBuy() {
      const s = r.pick(syms), q = Q[s] = quote(s), c = ctx();
      const limit = tick(q.price * (1 + r.uniform(-0.02, 0.004)));
      const req = {sym: s, side: 'buy', type: 'limit', qty: qtyOf(acc.cash * r.uniform(0.01, 0.6) / limit), limit, key: key(), tif: r() < 0.5 ? 'day' : 'gtc'};
      if (r() < 0.4) req.sl = tick(limit * (1 - r.uniform(0.002, 0.03)));
      if (r() < 0.3) req.tp = tick(limit * (1 + r.uniform(0.002, 0.05)));
      return {...P.place(acc, req, q, c), ctx: c, kind: 'limitBuy'};
    },
    sellSome() {
      const held = Object.keys(acc.positions); if (!held.length) return null;
      const s = r.pick(held), p = acc.positions[s], q = Q[s] = quote(s), c = ctx();
      const qty = r() < 0.4 ? p.qty : Math.max(market === 'india' ? 1 : 0.000001, qtyOf(p.qty * r.uniform(0.05, 0.95)));
      return {...P.closePosition(acc, s, Math.min(qty, p.qty), q, c, key()), ctx: c, kind: 'sellSome'};
    },
    limitSell() {
      const held = Object.keys(acc.positions); if (!held.length) return null;
      const s = r.pick(held), p = acc.positions[s], q = Q[s] = quote(s), c = ctx();
      const qty = r() < 0.15 ? p.qty * 2 : Math.max(market === 'india' ? 1 : 0.000001, qtyOf(p.qty * r.uniform(0.1, 1)));
      return {...P.place(acc, {sym: s, side: 'sell', type: 'limit', qty, limit: tick(q.price * (1 + r.uniform(-0.004, 0.02))), key: key()}, q, c), ctx: c, kind: 'limitSell'};
    },
    cancelOne() {
      const open = acc.orders.filter(live); if (!open.length) return null;
      const c = ctx(); return {...P.cancel(acc, r.pick(open).id, c), ctx: c, kind: 'cancel'};
    },
    modifyOne() {
      const open = acc.orders.filter(live); if (!open.length) return null;
      const o = r.pick(open), c = ctx(), q = quote(o.sym);
      let patch;
      if (o.type === 'stop') patch = {trigger: tick(o.trigger * (1 + r.uniform(-0.02, 0.01))), mark: q.bid || q.price};
      else if (o.type === 'limit' && r() < 0.5) patch = {limit: tick(o.limit * (1 + r.uniform(-0.01, 0.01)))};
      else patch = {qty: market === 'india' ? o.filled + r.int(1, Math.max(1, Math.ceil(o.qty * 1.5))) : +(o.filled + o.qty * r.uniform(0.2, 1.5)).toFixed(6)};
      return {...P.modify(acc, o.id, patch, c), ctx: c, kind: 'modify'};
    },
    protectOne() {
      const held = Object.keys(acc.positions); if (!held.length) return null;
      const s = r.pick(held), q = quote(s), mark = q.bid || q.price, c = ctx();
      const sl = r() < 0.85 ? tick(mark * (1 - r.uniform(-0.002, 0.03))) : '', tp = r() < 0.7 ? tick(mark * (1 + r.uniform(-0.002, 0.05))) : '';
      return {...P.protect(acc, s, {sl, tp}, mark, c), ctx: c, kind: 'protect'};
    },
    replayKey() {   // the same order sent twice with the same key is one order
      const s = r.pick(syms), q = Q[s] = quote(s), c = {...ctx(), confirmDup: true};
      const req = {sym: s, side: 'buy', type: 'market', qty: qtyOf(acc.cash * 0.05 / q.price), key: 'replay' + (++keyN)};
      const a = P.place(acc, req, q, c);
      if (a.error) return {...a, ctx: c, kind: 'replayKey'};
      const b = P.place(a.acc, req, q, c);
      S.check(b.idempotent === true && b.acc === a.acc && b.order && b.order.id === a.order.id, 'a repeated key places nothing new', {market, req});
      return {acc: a.acc, ctx: c, kind: 'replayKey'};
    },
    staleTry() {   // no order and no fill on a stale or wrong-source price
      const s = r.pick(syms), how = market === 'crypto' && r() < 0.5 ? 'usd' : 'stale', q = quote(s, how), c = ctx();
      const res = P.place(acc, {sym: s, side: 'buy', type: 'market', qty: qtyOf(acc.cash * 0.1 / q.price) || 1}, q, c);
      if (c.status.open) S.check(!!res.error && res.acc === acc, 'market order on a ' + how + ' price is refused', {market, err: res.error});
      const t = P.onQuote(acc, s, q, c);
      S.check(t.acc.fills.length === acc.fills.length, 'no fill from a ' + how + ' price', {market});
      return {acc, ctx: c, kind: 'staleTry', noop: true};
    },
    catchUpOp() {   // the page was closed: settle from recorded 5-minute bars
      if (market === 'demo') return null;
      const s = r.pick(syms), c0 = status();
      if (market === 'india' && !(c0.open && c0.min + 35 < 920)) return null;
      const bars = []; let p = px[s];
      const first = Math.ceil(now / 300000) * 300000;
      for (let i = 0; i < 6; i++) {
        const at = first + i * 300000, o = p; p *= Math.exp(r.normal() * 0.004 + (r() < 0.05 ? r.pick([-0.03, 0.03]) : 0));
        const h = Math.max(o, p) * (1 + Math.abs(r.normal()) * 0.002), l = Math.min(o, p) * (1 - Math.abs(r.normal()) * 0.002);
        const b = [tick(o), tick(h), tick(l), tick(p)];
        b[1] = Math.max(...b); b[2] = Math.min(...b);
        BAR[s + '@end@' + (at + 300000)] = b; BAR[s + '@start@' + at] = b;
        bars.push({at, b, min: istParts(new Date(at)).min});
      }
      px[s] = p; now = first + 6 * 300000 + 1000;
      const c = ctx();
      return {...P.catchUp(acc, s, bars, c), ctx: c, kind: 'catchUp'};
    },
    resetOp() { return {acc: P.reset(acc, start, now), ctx: ctx(), kind: 'reset'}; }
  };
  const table = [['tick', 30], ['marketBuy', 14], ['limitBuy', 9], ['sellSome', 9], ['limitSell', 4], ['cancelOne', 5], ['modifyOne', 5],
    ['protectOne', 6], ['replayKey', 3], ['staleTry', 3], ['catchUpOp', 4], ['jump', 2], ['resetOp', 0.4]];
  const total = table.reduce((a, [, w]) => a + w, 0);
  const pickStep = () => { let x = r() * total; for (const [k, w] of table) { x -= w; if (x <= 0) return k; } return 'tick'; };

  const n = r.int(8, 20);
  for (let i = 0; i < n; i++) {
    const name = pickStep(), before = acc;
    const res = steps[name]();
    if (!res) continue;
    S.case();
    verify(S, market, before, res, Q, BAR);
    acc = res.acc;
  }
}

function verify(S, market, before, res, Q, BAR) {
  const acc = res.acc, tag = {market, step: res.kind};
  const errs = P.audit(acc);
  S.check(errs.length === 0, 'audit after ' + res.kind, {...tag, errs});
  if (res.error) S.check(acc === before, 'a refused ' + res.kind + ' leaves the account untouched', {...tag, err: res.error});
  if (res.kind === 'reset') { S.check(acc.cash === acc.start && !acc.orders.length && !Object.keys(acc.positions).length, 'reset gives a clean account', tag); return; }
  const tol = v => 1e-9 * Math.max(1, Math.abs(v));
  // every new fill happened at a price its quote or bar allowed
  for (const f of acc.fills.slice(before.fills.length)) {
    const o = acc.orders.find(x => x.id === f.order);
    S.check(!!o, 'a fill belongs to an order', tag);
    if (!o) continue;
    S.check(market === 'india' ? Number.isInteger(f.qty) : +f.qty.toFixed(6) === f.qty, 'fill quantity in whole shares or 6 decimals', {...tag, qty: f.qty});
    S.check(f.qty > 0 && f.px > 0, 'fill quantity and price are positive', {...tag, f});
    const buy = f.side === 'buy';
    if (String(f.src).startsWith('catch-up')) {
      const b = BAR[f.sym + (o.type === 'market' ? '@start@' : '@end@') + f.quoteAt];   // square-offs fill at the bar's open
      if (S.check(!!b, 'a catch-up fill has its bar', tag)) S.check(f.px >= b[2] - tol(b[2]) && f.px <= b[1] + tol(b[1]), 'a catch-up fill is inside its bar', {...tag, px: f.px, b, type: o.type});
      if (o.type === 'stop') S.check(f.px <= o.trigger + tol(o.trigger), 'a stop never fills above its trigger', {...tag, px: f.px, trigger: o.trigger});
      if (o.type === 'limit') S.check(buy ? f.px <= o.limit + tol(o.limit) : f.px >= o.limit - tol(o.limit), 'a catch-up limit fill respects the limit', {...tag, px: f.px, limit: o.limit});
      continue;
    }
    const q = Q[f.sym];
    if (!S.check(!!q && f.ref === q.price, 'a live fill used the latest quote', {...tag, ref: f.ref, q})) continue;
    S.check(res.ctx.now - q.ts <= (market === 'crypto' ? 30000 : market === 'india' ? 20 * 60000 : 15000), 'never a fill on a stale price', {...tag, age: res.ctx.now - q.ts});
    if (o.type === 'market') {
      const touch = market === 'crypto' ? (buy ? q.ask : q.bid) : q.price;
      S.check(buy ? f.px >= touch - tol(touch) : f.px <= touch + tol(touch), 'a market fill is never better than the ' + (buy ? 'ask' : 'bid'), {...tag, px: f.px, touch, side: f.side});
    } else if (o.type === 'limit') {
      S.check(buy ? f.px <= o.limit + tol(o.limit) : f.px >= o.limit - tol(o.limit), 'a limit fill respects the limit', {...tag, px: f.px, limit: o.limit, side: f.side});
      if (market === 'crypto') { const top = buy ? q.askQty : q.bidQty; S.check(f.qty <= top + 1e-9 || !(top > 0), 'a crypto limit fill takes no more than the top of the book', {...tag, qty: f.qty, top}); }
    } else if (o.type === 'stop') {
      const touch = q.bid || q.price;
      S.check(touch <= o.trigger + tol(o.trigger), 'a stop fills only once the price reaches it', {...tag, touch, trigger: o.trigger});
      S.check(f.px <= touch + tol(touch), 'a stop sells at the bid or worse', {...tag, px: f.px, touch});
    }
  }
  // orders that should have filled on this tick did
  if (res.kind === 'tick' && res.ctx.status.open) {
    for (const o of acc.orders) {
      if (!live(o)) continue;
      const was = before.orders.find(x => x.id === o.id);
      if (!was || o.filled !== was.filled) continue;   // new, or partly filled at the top of the book
      if (!(o.qty - o.filled > 1e-9)) continue;          // a leg with nothing to sell while a plain sell order holds the position
      const q = Q[o.sym];
      if (o.type === 'limit') {
        const touch = o.side === 'buy' ? (q.ask || q.price) : (q.bid || q.price);
        S.check(o.side === 'buy' ? touch > o.limit : touch < o.limit, 'a touched limit order fills', {...tag, side: o.side, touch, limit: o.limit, status: o.status});
      } else if (o.type === 'stop') {
        S.check((q.bid || q.price) > o.trigger, 'a touched stop fills', {...tag, touch: q.bid || q.price, trigger: o.trigger});
      }
    }
    if (market === 'india' && res.ctx.status.min >= 920)
      for (const s in acc.positions) if (acc.positions[s].product === 'intraday') S.check(false, 'intraday positions are squared off after 3:20 PM IST', {...tag, s});
  }
  if (res.kind === 'tick' || res.kind === 'jump')
    for (const o of acc.orders) if (live(o) && o.expires && res.ctx.now >= o.expires) S.check(false, 'a DAY order past its expiry is not left open', {...tag, o: o.id, type: o.type});
  for (const o of acc.orders) S.check(o.filled <= o.qty + 1e-9, 'no order fills more than its quantity', {...tag, o});
  for (const s in acc.positions) { const p = acc.positions[s]; S.check(market === 'india' ? Number.isInteger(p.qty) : true, 'whole shares on NSE', {...tag, qty: p.qty}); }
  for (const t of acc.trades.slice(-3)) if (t.status === 'closed') {
    S.check(Math.abs(t.sold - t.bought) < 1e-6, 'a closed trade sold what it bought', {...tag, t});
    S.check(Math.abs(t.net - (t.gross - t.costs)) < 1e-3, 'net = gross minus costs', {...tag, net: t.net, gross: t.gross, costs: t.costs});
  }
}
