// Personal paper trading. A pure state machine: every function takes an account and returns
// a new one plus events, so the same code runs in the browser (guest mode), in tests, and
// mirrors the rules of the server functions in supabase/. Long only: you can sell what you hold.
//
// Execution model (simulated, and the page says so):
//  - crypto: buys fill at the live best ask, sells at the best bid (Binance book ticker).
//    A market order bigger than the top of the book walks the book with extra impact.
//    A limit order fills up to the quantity shown at the top of the book on each update,
//    so a large one can fill in parts.
//  - NSE: no free bid/ask feed, so a buy pays the delayed last price plus a half-spread and a
//    size-based slippage; a sell receives the same below it.
//  - Stops are orders, not promises: when the price gaps through a stop it fills at the next
//    price, which can be worse than the stop.
//  - No price, a stale price, a closed market or not enough cash: the order is refused with
//    the reason. A price is never made up.
import {fillCosts} from './fin.js';
import {round, floorTo, uid} from './util.js';

export const LIMITS = {staleIndiaMs: 20 * 60000, staleCryptoMs: 30000, staleDemoMs: 15000, dupWindowMs: 4000, maxOrdersPerMin: 30,
  cryptoMinNotional: 5, indiaHalfSpreadBps: 3, indiaBaseSlipBps: 2, maxImpactBps: 60, curveMax: 2500};
export const CURRENCY = {india: 'INR', crypto: 'USDT', demo: 'DEMO'};
export const START = {india: 100000, crypto: 1000, demo: 100000};

export function createAccount(market, start = START[market], now = Date.now()) {
  return {v: 1, id: uid('acc_'), market, cur: CURRENCY[market], start: +start, cash: +start, reserved: 0,
    positions: {}, orders: [], fills: [], trades: [], keys: {}, curve: [[now, +start]], dayStart: {}, resets: [], seq: 0, created: now, updated: now};
}
const clone = a => JSON.parse(JSON.stringify(a));
const qtyDp = acc => acc.market === 'crypto' ? 6 : 0;
const normQty = (acc, q) => acc.market === 'crypto' ? floorTo(+q, 6) : Math.floor(+q + 1e-9);
const isInt = (acc, q) => acc.market === 'crypto' ? Math.abs(floorTo(q, 6) - q) < 1e-9 : Number.isInteger(+q);
const pos = (acc, sym) => acc.positions[sym] || null;
const openOrders = (acc, sym) => acc.orders.filter(o => (o.status === 'open' || o.status === 'partial') && (!sym || o.sym === sym));

// ---------------------------------------------------------------- quotes and prices
/** Is this quote usable for an order now? Returns a reason when it is not. */
export function quoteProblem(acc, q, now) {
  if (!q || !(q.price > 0)) return 'noQuote';
  const age = now - q.ts;
  if (acc.market === 'crypto') {
    if (!String(q.src || '').startsWith('binance')) return 'cryptoNotLive';  // never trade a USDT book on a USD snapshot
    if (age > LIMITS.staleCryptoMs) return 'stale';
  } else if (acc.market === 'india') { if (age > LIMITS.staleIndiaMs) return 'stale'; }
  else if (age > LIMITS.staleDemoMs) return 'stale';
  return null;
}
/** The price a market order would get, with the parts that made it. */
export function execPrice(acc, side, qty, q, liq = {}) {
  const buy = side === 'buy';
  if (acc.market === 'india') {
    const value = qty * q.price, five = liq.avg5mValue || 0;
    const impact = five > 0 ? Math.min(LIMITS.maxImpactBps, 10 * value / five) : 5;
    const bps = LIMITS.indiaHalfSpreadBps + LIMITS.indiaBaseSlipBps + impact;
    return {px: round(q.price * (1 + (buy ? 1 : -1) * bps / 1e4), 2), ref: q.price, refKind: 'last', bps: round(bps, 2), walked: false};
  }
  const top = buy ? q.ask : q.bid, topQty = buy ? q.askQty : q.bidQty;
  const ref = top > 0 ? top : q.price;
  let px = ref, walked = false;
  if (topQty > 0 && qty > topQty) {   // walk the book: the part beyond the top level pays more
    const extra = qty - topQty, mult = Math.min(LIMITS.maxImpactBps, 2 * extra / topQty + 1) / 1e4;
    const worse = ref * (1 + (buy ? 1 : -1) * mult);
    px = (topQty * ref + extra * worse) / qty; walked = true;
  }
  const d = ref >= 1 ? 4 : 8;
  return {px: round(px, d), ref, refKind: top > 0 ? (buy ? 'ask' : 'bid') : 'last', bps: round(Math.abs(px / q.price - 1) * 1e4, 2), walked};
}

// ---------------------------------------------------------------- validation and preview
/** req: {sym, side, type:'market'|'limit', qty, limit, sl, tp, product, tif, key}
    ctx: {now, status:{open, phase}, liq, confirmDup} */
export function preview(acc, req, q, ctx) {
  const errors = [], warnings = [], now = ctx.now;
  const side = req.side === 'sell' ? 'sell' : 'buy', type = req.type === 'limit' ? 'limit' : 'market';
  const qty = +req.qty, product = acc.market === 'india' ? (req.product === 'delivery' ? 'delivery' : 'intraday') : 'spot';
  if (!(qty > 0)) errors.push('qty');
  else if (!isInt(acc, qty)) errors.push(acc.market === 'crypto' ? 'qtyDecimals' : 'qtyWhole');
  if (type === 'limit' && !(+req.limit > 0)) errors.push('limit');
  const qp = quoteProblem(acc, q, now);
  const open = ctx.status ? ctx.status.open : true;
  let willQueue = false;
  if (type === 'market') {
    if (!open) errors.push('closedMarket');
    else if (qp) errors.push(qp);
  } else {
    if (qp === 'noQuote' || qp === 'cryptoNotLive') errors.push(qp);
    else if (!open) { willQueue = true; warnings.push('queued'); }
    else if (qp === 'stale') warnings.push('staleLimit');
  }
  const p = pos(acc, req.sym);
  if (side === 'sell') {
    const held = p ? p.qty : 0;
    const committed = openOrders(acc, req.sym).filter(o => o.side === 'sell' && !o.parent).reduce((a, o) => a + (o.qty - o.filled), 0);
    if (qty > held - committed + 1e-9) errors.push(held > 0 ? 'sellMoreThanHeld' : 'noPosition');
    if (req.sl || req.tp) warnings.push('bracketIgnoredOnSell');
  }
  // duplicate protection: the same key is the same order; the same order seconds later needs a yes
  if (req.key && acc.keys[req.key]) errors.push('duplicateKey');
  const recent = acc.orders.filter(o => now - o.created < LIMITS.dupWindowMs && o.sym === req.sym && o.side === side && o.type === type && Math.abs(o.qty - qty) < 1e-9 && (o.limit || 0) === (+req.limit || 0));
  if (recent.length && !ctx.confirmDup) errors.push('duplicateRecent');
  if (acc.orders.filter(o => now - o.created < 60000).length >= LIMITS.maxOrdersPerMin) errors.push('rateLimit');
  // estimated price, value, costs
  let est = null;
  if (q && q.price > 0 && qty > 0) {
    const ex = execPrice(acc, side, qty, q, ctx.liq);
    const px = type === 'limit' ? (side === 'buy' ? Math.min(+req.limit, ex.px) : Math.max(+req.limit, ex.px)) : ex.px;
    const worst = type === 'limit' ? +req.limit : px;
    const value = qty * worst;
    const costs = fillCosts({market: acc.market, product, side, qty, price: worst});
    const total = side === 'buy' ? value + costs.total : value - costs.total;
    est = {px, worst, ref: ex.ref, refKind: ex.refKind, bps: ex.bps, walked: ex.walked, value: round(value, 4), costs, total: round(total, 4),
           cashAfter: round(side === 'buy' ? acc.cash - total : acc.cash + total, 4)};
    if (side === 'buy' && total > acc.cash + 1e-9) errors.push('cash');
    if (acc.market === 'crypto' && value < LIMITS.cryptoMinNotional) errors.push('minNotional');
    if (side === 'buy' && (req.sl || req.tp)) {
      const sl = +req.sl || null, tp = +req.tp || null;
      if (sl && sl >= worst) errors.push('slAbove');
      if (tp && tp <= worst) errors.push('tpBelow');
      if (sl) { est.lossAtStop = round(qty * (worst - sl) + costs.total + fillCosts({market: acc.market, product, side: 'sell', qty, price: sl}).total, 4); }
      if (tp) { est.gainAtTarget = round(qty * (tp - worst) - costs.total - fillCosts({market: acc.market, product, side: 'sell', qty, price: tp}).total, 4); }
      if (sl && tp) est.rr = round((tp - worst) / (worst - sl), 2);
    }
    if (side === 'buy' && !req.sl) warnings.push('noStop');
  }
  return {ok: !errors.length, errors, warnings, est, willQueue, side, type, qty, product};
}

// ---------------------------------------------------------------- placing and filling
export function place(acc0, req, q, ctx) {
  const pv = preview(acc0, req, q, ctx);
  if (req.key && acc0.keys[req.key]) return {acc: acc0, order: acc0.orders.find(o => o.id === acc0.keys[req.key]), events: [{type: 'duplicate'}], preview: pv, idempotent: true};
  if (!pv.ok) return {acc: acc0, error: pv.errors[0], errors: pv.errors, preview: pv, events: []};
  const acc = clone(acc0), now = ctx.now, events = [];
  const o = {id: uid('ord_'), key: req.key || null, sym: req.sym, name: req.name || req.sym, side: pv.side, type: pv.type, qty: pv.qty, filled: 0, avgPx: 0,
    limit: pv.type === 'limit' ? +req.limit : null, trigger: null, sl: pv.side === 'buy' && +req.sl > 0 ? +req.sl : null, tp: pv.side === 'buy' && +req.tp > 0 ? +req.tp : null,
    product: pv.product, tif: acc.market === 'crypto' || acc.market === 'demo' ? (req.tif === 'day' ? 'day' : 'gtc') : 'day',
    status: 'open', reason: null, created: now, updated: now, expires: expiryFor(acc, ctx, req.tif), parent: null, oco: null, costs: 0, note: req.note || '', strategy: req.strategy || 'manual', plan: req.plan || null};
  if (o.key) acc.keys[o.key] = o.id;
  if (o.side === 'buy' && o.type === 'limit') { const hold = holdFor(acc, o); acc.cash -= hold; acc.reserved += hold; o.held = hold; }
  acc.orders.push(o);
  if (o.side === 'sell') trimLegs(acc, o.sym);
  events.push({type: 'placed', order: o.id, willQueue: pv.willQueue});
  if (ctx.status?.open !== false) tryFill(acc, o, q, ctx, events);
  if (o.type === 'market' && o.status === 'open') { o.status = 'rejected'; o.reason = 'unfilled'; }
  finish(acc, ctx, events, q);
  return {acc, order: o, events, preview: pv};
}
function holdFor(acc, o) {   // cash set aside for an open buy limit: the limit value plus its costs
  const rest = o.qty - o.filled;
  return round(rest * o.limit + fillCosts({market: acc.market, product: o.product, side: 'buy', qty: rest, price: o.limit}).total, 4);
}
function expiryFor(acc, ctx, tif) {
  if (acc.market === 'india') {   // a DAY order lives until 3:30 PM IST of its session (the next one if placed after hours)
    const st = ctx.status || {}; const key = st.open || st.phase === 'before' || st.phase === 'preopen' ? st.key : (st.nextOpen ? isoIST(st.nextOpen) : st.key);
    return key ? istMs(key, 930) : ctx.now + 864e5;
  }
  return tif === 'day' ? ctx.now + 864e5 : null;
}
const isoIST = d => new Date(+d + 330 * 60000).toISOString().slice(0, 10);
const istMs = (key, min) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) + min * 60000 - 330 * 60000; };

/** Try to fill an open order against a quote. Mutates acc (callers pass a clone). */
function tryFill(acc, o, q, ctx, events, opts = {}) {
  if (!q || !(q.price > 0) || (o.status !== 'open' && o.status !== 'partial')) return;
  if (!opts.bar && quoteProblem(acc, q, ctx.now)) return;    // never fill on a price we would refuse
  const rest = round(o.qty - o.filled, qtyDp(acc));
  if (!(rest > 0)) return;
  const buy = o.side === 'buy';
  let px = null, qty = rest, why = o.type;
  if (opts.bar) {   // catching up from a recorded bar [o,h,l,c]
    const [bo, bh, bl] = opts.bar;
    if (o.type === 'stop') { if (bl <= o.trigger) px = Math.min(o.trigger, bo); }        // gap through the stop fills at the open
    else if (o.type === 'limit') { if (buy ? bl <= o.limit : bh >= o.limit) px = buy ? Math.min(o.limit, bo) : Math.max(o.limit, bo); }
    else px = bo;
  } else {
    const ex = execPrice(acc, o.side, rest, q, ctx.liq);
    if (o.type === 'market') px = ex.px;
    else if (o.type === 'limit') {
      const touch = buy ? (q.ask || q.price) : (q.bid || q.price);
      if (buy ? touch <= o.limit : touch >= o.limit) {
        px = buy ? Math.min(o.limit, touch) : Math.max(o.limit, touch);
        const top = buy ? q.askQty : q.bidQty;
        if (acc.market !== 'india' && top > 0 && top < rest) qty = normQty(acc, top);   // partial fill at the top of the book
      }
    } else if (o.type === 'stop') {
      const touch = q.bid || q.price;
      if (touch <= o.trigger) { px = execPrice(acc, 'sell', rest, q, ctx.liq).px; why = 'stop'; }
    }
  }
  if (px == null || !(qty > 0)) return;
  // cash check at the moment of the fill
  const firstSellFill = !buy && o.filled === 0;
  const costs = fillCosts({market: acc.market, product: o.product, side: o.side, qty, price: px, dpOnce: firstSellFill});
  if (buy) {
    const need = qty * px + costs.total;
    const fromHold = o.held ? Math.min(o.held, need) : 0;
    if (need - fromHold > acc.cash + 1e-6) { o.status = o.filled ? 'partial' : 'rejected'; o.reason = 'cashAtFill'; events.push({type: 'rejected', order: o.id, reason: 'cashAtFill'}); return; }
    if (o.held) { o.held -= fromHold; acc.reserved -= fromHold; acc.cash += fromHold; }
    acc.cash -= need;
  } else {
    const p = pos(acc, o.sym); if (!p || p.qty < qty - 1e-9) { o.status = 'cancelled'; o.reason = 'noPosition'; return; }
    acc.cash += qty * px - costs.total;
  }
  const f = {id: uid('fil_'), order: o.id, sym: o.sym, side: o.side, qty, px, at: ctx.now, product: o.product, costs, why,
    quoteAt: opts.bar ? opts.barAt : q.ts, src: opts.bar ? 'catch-up: recorded 5-minute bar' : q.src, bid: q.bid ?? null, ask: q.ask ?? null, ref: q.price};
  acc.fills.push(f);
  o.avgPx = round((o.avgPx * o.filled + px * qty) / (o.filled + qty), 8);
  o.filled = round(o.filled + qty, qtyDp(acc)); o.costs = round(o.costs + costs.total, 4); o.updated = ctx.now;
  o.status = o.filled >= o.qty - 1e-9 ? 'filled' : 'partial';
  if (o.held && o.status === 'filled') { acc.cash += o.held; acc.reserved -= o.held; o.held = 0; }
  applyFill(acc, o, f, events, ctx);
}
function applyFill(acc, o, f, events, ctx) {
  const now = ctx.now;
  let p = pos(acc, f.sym);
  if (f.side === 'buy') {
    if (!p) {
      p = acc.positions[f.sym] = {sym: f.sym, name: o.name, qty: 0, avg: 0, product: f.product, openedAt: now, trade: null};
      const tr = {id: uid('trd_'), sym: f.sym, name: o.name, product: f.product, openedAt: now, closedAt: null, status: 'open', bought: 0, sold: 0, buyValue: 0, sellValue: 0, costs: 0,
        stop0: o.sl, target0: o.tp, entry0: f.px, exits: [], notes: '', tags: [], strategy: o.strategy, plan: o.plan};
      acc.trades.push(tr); p.trade = tr.id;
    }
    p.avg = round((p.avg * p.qty + f.px * f.qty) / (p.qty + f.qty), 8); p.qty = round(p.qty + f.qty, qtyDp(acc));
    const tr = acc.trades.find(x => x.id === p.trade); tr.bought += f.qty; tr.buyValue += f.qty * f.px; tr.costs += f.costs.total;
    events.push({type: 'fill', side: 'buy', sym: f.sym, qty: f.qty, px: f.px, partial: o.status === 'partial'});
    if (o.sl || o.tp) syncBracket(acc, o, f.sym, now);
  } else {
    const tr = acc.trades.find(x => x.id === p.trade);
    p.qty = round(p.qty - f.qty, qtyDp(acc));
    tr.sold += f.qty; tr.sellValue += f.qty * f.px; tr.costs += f.costs.total; tr.exits.push({qty: f.qty, px: f.px, at: now, why: f.why, order: o.id});
    events.push({type: 'fill', side: 'sell', sym: f.sym, qty: f.qty, px: f.px, why: f.why, partial: p.qty > 0});
    if (o.oco) for (const x of acc.orders) if (x.oco === o.oco && x.id !== o.id && (x.status === 'open' || x.status === 'partial')) {   // one cancels the other
      if (p.qty <= 1e-9) { x.status = 'cancelled'; x.reason = 'oco'; x.updated = now; } else x.qty = round(x.filled + Math.min(x.qty - x.filled, p.qty), qtyDp(acc));
    }
    if (p.qty <= 1e-9) {
      delete acc.positions[f.sym];
      for (const x of openOrders(acc, f.sym)) if (x.side === 'sell') { x.status = 'cancelled'; x.reason = 'positionClosed'; x.updated = now; }
      closeTrade(acc, tr, now);
      events.push({type: 'closed', sym: f.sym, trade: tr.id, net: tr.net});
    } else trimLegs(acc, f.sym);
  }
}
function closeTrade(acc, tr, now) {
  tr.status = 'closed'; tr.closedAt = now;
  tr.entryAvg = round(tr.buyValue / tr.bought, 8); tr.exitAvg = round(tr.sellValue / tr.sold, 8);
  tr.gross = round(tr.sellValue - tr.buyValue, 4); tr.costs = round(tr.costs, 4); tr.net = round(tr.gross - tr.costs, 4);
  tr.R = tr.stop0 && tr.entry0 > tr.stop0 ? round(tr.net / (tr.bought * (tr.entry0 - tr.stop0)), 3) : null;
}
/** Protective legs for a position: one stop and one target, linked so one cancels the other. */
function syncBracket(acc, parent, sym, now) {
  const p = pos(acc, sym); if (!p) return;
  const group = parent.id;
  for (const [type, price] of [['stop', parent.sl], ['limit', parent.tp]]) {
    if (!price) continue;
    let leg = acc.orders.find(x => x.parent === parent.id && x.type === type && (x.status === 'open' || x.status === 'partial'));
    if (!leg) {
      leg = {id: uid('ord_'), key: null, sym, name: parent.name, side: 'sell', type, qty: 0, filled: 0, avgPx: 0, limit: type === 'limit' ? price : null, trigger: type === 'stop' ? price : null,
        sl: null, tp: null, product: parent.product, tif: 'gtc', status: 'open', reason: null, created: now, updated: now, expires: parent.product === 'intraday' ? parent.expires : null,
        parent: parent.id, oco: group, costs: 0, note: type === 'stop' ? 'Stop-loss' : 'Target', strategy: parent.strategy};
      acc.orders.push(leg);
    }
    leg.qty = round(leg.filled + legRoom(acc, sym, leg), qtyDp(acc)); leg.updated = now;
  }
}
function legRoom(acc, sym, leg) {   // what a protective leg may sell: the position, less plain sell orders and other groups' legs
  const p = pos(acc, sym); if (!p) return 0;
  const plain = openOrders(acc, sym).filter(o => o.side === 'sell' && !o.parent).reduce((a, o) => a + (o.qty - o.filled), 0);
  const others = {};
  for (const o of openOrders(acc, sym)) if (o.side === 'sell' && o.parent && o.id !== leg.id && o.oco !== leg.oco) others[o.oco] = Math.max(others[o.oco] || 0, o.qty - o.filled);
  return Math.max(0, p.qty - plain - Object.values(others).reduce((a, b) => a + b, 0));
}
function trimLegs(acc, sym) { for (const o of openOrders(acc, sym)) if (o.side === 'sell' && o.parent) o.qty = round(o.filled + Math.min(o.qty - o.filled, legRoom(acc, sym, o)), qtyDp(acc)); }
/** After a plain sell order is cancelled or expires, protective legs grow back to cover the position. */
function regrowLegs(acc, sym) {
  const groups = {};
  for (const o of openOrders(acc, sym)) if (o.side === 'sell' && o.parent) (groups[o.oco] = groups[o.oco] || []).push(o);
  for (const g of Object.values(groups)) { const room = legRoom(acc, sym, g[0]); for (const o of g) o.qty = round(o.filled + room, qtyDp(acc)); }
}

// ---------------------------------------------------------------- the clock and new prices
/** Process one new quote: limits, stops, targets, intraday square-off and expiry. */
export function onQuote(acc0, sym, q, ctx) {
  const mine = openOrders(acc0, sym);
  const p = pos(acc0, sym);
  if (!mine.length && !(p && needsSquareOff(acc0, p, ctx))) return {acc: acc0, events: [], changed: false};
  const acc = clone(acc0), events = [];
  if (ctx.status?.open !== false) for (const o of openOrders(acc, sym).sort((a, b) => (a.type === 'stop' ? -1 : 0) - (b.type === 'stop' ? -1 : 0))) tryFill(acc, o, q, ctx, events);
  const p2 = pos(acc, sym);
  if (p2 && needsSquareOff(acc, p2, ctx)) squareOff(acc, p2, q, ctx, events);
  const changed = events.length > 0;
  if (changed) finish(acc, ctx, events, q);
  return {acc: changed ? acc : acc0, events, changed};
}
function needsSquareOff(acc, p, ctx) { return acc.market === 'india' && p.product === 'intraday' && ctx.status?.open && ctx.status.min >= 920; }
function squareOff(acc, p, q, ctx, events) {
  if (quoteProblem(acc, q, ctx.now)) { if (!acc.squarePending?.[p.sym]) { (acc.squarePending = acc.squarePending || {})[p.sym] = ctx.now; events.push({type: 'squareOffPending', sym: p.sym}); } return; }
  for (const o of openOrders(acc, p.sym)) if (o.side === 'sell') { o.status = 'cancelled'; o.reason = 'squareOff'; o.updated = ctx.now; }
  const o = {id: uid('ord_'), key: null, sym: p.sym, name: p.name, side: 'sell', type: 'market', qty: p.qty, filled: 0, avgPx: 0, limit: null, trigger: null, sl: null, tp: null, product: 'intraday', tif: 'day',
    status: 'open', reason: null, created: ctx.now, updated: ctx.now, expires: null, parent: null, oco: null, costs: 0, note: 'Intraday square-off at 3:20 PM', strategy: 'auto'};
  acc.orders.push(o);
  tryFill(acc, o, q, {...ctx}, events);
  if (o.status !== 'filled') { o.status = 'rejected'; o.reason = 'squareOffNoPrice'; events.push({type: 'squareOffPending', sym: p.sym}); }
  else { events.push({type: 'squareOff', sym: p.sym}); if (acc.squarePending) delete acc.squarePending[p.sym]; }
}
/** Expire DAY orders whose session has ended. Run on every tick. */
export function expire(acc0, ctx) {
  const due = acc0.orders.filter(o => (o.status === 'open' || o.status === 'partial') && o.expires && ctx.now >= o.expires);
  if (!due.length) return {acc: acc0, events: [], changed: false};
  const acc = clone(acc0), events = [];
  for (const o of acc.orders) if ((o.status === 'open' || o.status === 'partial') && o.expires && ctx.now >= o.expires) {
    o.status = o.filled > 0 ? 'filled' : 'expired'; o.reason = 'expired'; o.updated = ctx.now;
    if (o.filled > 0) o.qty = o.filled;
    if (o.held) { acc.cash += o.held; acc.reserved -= o.held; o.held = 0; }
    events.push({type: 'expired', order: o.id, sym: o.sym});
  }
  for (const s of new Set(due.map(o => o.sym))) regrowLegs(acc, s);
  finish(acc, ctx, events);
  return {acc, events, changed: true};
}
/** Settle what would have happened while the page was closed, from recorded 5-minute bars.
    bars: [{at (ms bar start), b:[o,h,l,c]}] after `since`. Conservative: a bar that touches both
    the stop and the target counts as the stop (as the engine does). */
export function catchUp(acc0, sym, bars, ctx) {
  if (!openOrders(acc0, sym).length || !bars.length) return {acc: acc0, events: [], changed: false};
  const acc = clone(acc0), events = [];
  for (const bar of bars) {
    if (bar.at + 300000 > ctx.now) break;
    const c = {...ctx, now: bar.at + 300000};
    const list = openOrders(acc, sym).sort((a, b) => (a.type === 'stop' ? -1 : 1) - (b.type === 'stop' ? -1 : 1));
    for (const o of list) { if (o.type === 'market') continue; if (o.created > bar.at) continue; tryFill(acc, o, {price: bar.b[3], ts: bar.at + 300000, src: 'bar'}, c, events, {bar: bar.b, barAt: bar.at + 300000}); }
    const p = pos(acc, sym);
    if (p && acc.market === 'india' && p.product === 'intraday' && bar.min >= 920 && p.openedAt <= bar.at) {   // the 3:20 PM square-off happened while away
      for (const o of openOrders(acc, sym)) if (o.side === 'sell') { o.status = 'cancelled'; o.reason = 'squareOff'; o.updated = c.now; }
      const o = {id: uid('ord_'), key: null, sym, name: p.name, side: 'sell', type: 'market', qty: p.qty, filled: 0, avgPx: 0, limit: null, trigger: null, sl: null, tp: null, product: 'intraday', tif: 'day',
        status: 'open', reason: null, created: c.now, updated: c.now, expires: null, parent: null, oco: null, costs: 0, note: 'Intraday square-off at 3:20 PM (settled from recorded bars)', strategy: 'auto'};
      acc.orders.push(o);
      tryFill(acc, o, {price: bar.b[0], ts: bar.at, src: 'bar'}, c, events, {bar: bar.b, barAt: bar.at});
      events.push({type: 'squareOff', sym});
    }
  }
  if (events.length) finish(acc, ctx, events);
  return {acc: events.length ? acc : acc0, events, changed: events.length > 0};
}

// ---------------------------------------------------------------- user actions on open orders and positions
export function cancel(acc0, orderId, ctx) {
  const o0 = acc0.orders.find(o => o.id === orderId);
  if (!o0 || !(o0.status === 'open' || o0.status === 'partial')) return {acc: acc0, error: 'notOpen', events: []};
  const acc = clone(acc0), o = acc.orders.find(x => x.id === orderId);
  o.status = o.filled > 0 ? 'filled' : 'cancelled'; o.reason = 'user'; o.updated = ctx.now; if (o.filled > 0) o.qty = o.filled;
  if (o.held) { acc.cash += o.held; acc.reserved -= o.held; o.held = 0; }
  if (o.side === 'sell' && !o.parent) regrowLegs(acc, o.sym);
  const events = [{type: 'cancelled', order: o.id}];
  finish(acc, ctx, events);
  return {acc, events};
}
/** Change an open order: quantity, limit price, or a protective leg's trigger. */
export function modify(acc0, orderId, patch, ctx) {
  const o0 = acc0.orders.find(o => o.id === orderId);
  if (!o0 || !(o0.status === 'open' || o0.status === 'partial')) return {acc: acc0, error: 'notOpen', events: []};
  const acc = clone(acc0), o = acc.orders.find(x => x.id === orderId);
  if (patch.qty != null) {
    const q = +patch.qty;
    if (!(q > o.filled) || !isInt(acc, q)) return {acc: acc0, error: 'qty', events: []};
    if (o.side === 'sell') {
      if (o.parent) return {acc: acc0, error: 'legQty', events: []};   // a stop or target leg always covers the position
      const p = pos(acc, o.sym);
      const others = openOrders(acc, o.sym).filter(x => x.side === 'sell' && !x.parent && x.id !== o.id).reduce((a, x) => a + (x.qty - x.filled), 0);
      if (!p || q - o.filled > p.qty - others + 1e-9) return {acc: acc0, error: 'sellMoreThanHeld', events: []};
    }
    o.qty = q;
    if (o.side === 'sell') regrowLegs(acc, o.sym);   // the legs make room for the new size, or grow back into it
  }
  if (patch.limit != null) { if (!(+patch.limit > 0) || o.type !== 'limit') return {acc: acc0, error: 'limit', events: []}; o.limit = +patch.limit; }
  if (patch.trigger != null) {
    const p = pos(acc, o.sym);
    if (!(+patch.trigger > 0) || o.type !== 'stop') return {acc: acc0, error: 'trigger', events: []};
    if (p && +patch.trigger >= (patch.mark || Infinity)) return {acc: acc0, error: 'slAbove', events: []};
    o.trigger = +patch.trigger;
  }
  if (o.side === 'buy' && o.type === 'limit') {   // re-hold cash for the new size and price
    acc.cash += o.held || 0; acc.reserved -= o.held || 0;
    const hold = holdFor(acc, o);
    if (hold > acc.cash + 1e-6) return {acc: acc0, error: 'cash', events: []};
    acc.cash -= hold; acc.reserved += hold; o.held = hold;
  }
  o.updated = ctx.now;
  const events = [{type: 'modified', order: o.id}];
  finish(acc, ctx, events);
  return {acc, events};
}
/** Sell all or part of a position at market. */
export function closePosition(acc, sym, qty, q, ctx, key) {
  const p = pos(acc, sym); if (!p) return {acc, error: 'noPosition', events: []};
  // free the quantity held by protective legs so the user can sell it now; they shrink after the fill
  const pre = clone(acc);
  for (const o of openOrders(pre, sym)) if (o.side === 'sell' && o.parent) o.qty = o.filled;
  const r = place(pre, {sym, name: p.name, side: 'sell', type: 'market', qty: qty ?? p.qty, product: p.product, key}, q, {...ctx, confirmDup: true});
  if (r.error) return {acc, error: r.error, errors: r.errors, events: []};
  const a = r.acc;
  // restore protective legs for what is left
  for (const o of openOrders(a, sym)) if (o.side === 'sell' && o.parent) o.qty = round(o.filled + legRoom(a, sym, o), qtyDp(a));
  for (const o of a.orders) if (o.parent && o.status === 'open' && o.qty - o.filled <= 1e-9 && !pos(a, sym)) { o.status = 'cancelled'; o.reason = 'positionClosed'; }
  return {acc: a, events: r.events, order: r.order};
}
/** Add or move the stop-loss and target on an open position. */
export function protect(acc0, sym, {sl, tp}, mark, ctx) {
  const p0 = pos(acc0, sym); if (!p0) return {acc: acc0, error: 'noPosition', events: []};
  if (sl != null && sl !== '' && !(+sl > 0 && +sl < mark)) return {acc: acc0, error: 'slAbove', events: []};
  if (tp != null && tp !== '' && !(+tp > mark)) return {acc: acc0, error: 'tpBelow', events: []};
  const acc = clone(acc0), p = pos(acc, sym), now = ctx.now;
  for (const o of openOrders(acc, sym)) if (o.side === 'sell' && o.parent) { o.status = 'cancelled'; o.reason = 'replaced'; o.updated = now; }
  const parent = {id: uid('grp_'), name: p.name, sl: +sl || null, tp: +tp || null, product: p.product, expires: null, strategy: 'manual'};
  syncBracket(acc, parent, sym, now);
  const tr = acc.trades.find(x => x.id === p.trade); if (tr && !tr.stop0 && parent.sl) tr.stop0 = parent.sl;
  const events = [{type: 'protected', sym}];
  finish(acc, ctx, events);
  return {acc, events};
}
export function reset(acc0, start, now = Date.now()) {
  const a = createAccount(acc0.market, start, now);
  a.id = acc0.id; a.resets = [...(acc0.resets || []), {at: now, from: acc0.start, equity: lastEquity(acc0), to: +start}];
  a.archive = (acc0.archive || []).concat(acc0.trades.filter(t => t.status === 'closed').map(t => ({...t, archivedAt: now}))).slice(-500);
  a.seq = (acc0.seq || 0) + 1;
  return a;
}
export function setNote(acc0, tradeId, notes, tags) {
  const acc = clone(acc0), tr = acc.trades.find(x => x.id === tradeId) || (acc.archive || []).find(x => x.id === tradeId);
  if (!tr) return {acc: acc0, error: 'noTrade'};
  if (notes != null) tr.notes = String(notes).slice(0, 2000);
  if (tags) tr.tags = tags.slice(0, 8);
  acc.updated = Date.now();
  return {acc};
}

// ---------------------------------------------------------------- valuation
export function marks(acc, getQuote) { const m = {}; for (const s in acc.positions) { const q = getQuote(s); m[s] = q && q.price > 0 ? (q.bid > 0 ? q.bid : q.price) : acc.positions[s].avg; } return m; }
export function equity(acc, mk = {}) { let v = acc.cash + acc.reserved; for (const s in acc.positions) { const p = acc.positions[s]; v += p.qty * (mk[s] ?? p.avg); } return round(v, 4); }
export function unrealized(acc, mk = {}) { let v = 0; for (const s in acc.positions) { const p = acc.positions[s]; v += p.qty * ((mk[s] ?? p.avg) - p.avg); } return round(v, 4); }
export const lastEquity = acc => acc.curve.length ? acc.curve[acc.curve.length - 1][1] : acc.start;
function finish(acc, ctx, events, q) {
  acc.updated = ctx.now; acc.seq = (acc.seq || 0) + 1;
  const mk = ctx.marks ? {...ctx.marks} : {};
  if (q && q.price > 0) for (const s in acc.positions) if (mk[s] == null) mk[s] = acc.positions[s].avg;
  const eq = equity(acc, mk);
  acc.curve.push([ctx.now, eq]);
  if (acc.curve.length > LIMITS.curveMax) acc.curve.splice(1, acc.curve.length - LIMITS.curveMax);
  void events;
}
export function snapshot(acc, mk, now, dayKey) {  // record equity for the curve and the day's start
  const eq = equity(acc, mk);
  const a = acc;
  if (dayKey && a.dayStart[dayKey] == null) a.dayStart[dayKey] = eq;
  const last = a.curve[a.curve.length - 1];
  if (!last || now - last[0] > 5 * 60000 || Math.abs(last[1] - eq) / Math.max(1, last[1]) > 0.002) a.curve.push([now, eq]);
  if (a.curve.length > LIMITS.curveMax) a.curve.splice(1, a.curve.length - LIMITS.curveMax);
  return eq;
}
/** Invariants the tests check after every operation. */
export function audit(acc) {
  const errs = [];
  if (acc.cash < -1e-6) errs.push('negative cash ' + acc.cash);
  if (acc.reserved < -1e-6) errs.push('negative reserved ' + acc.reserved);
  const held = acc.orders.filter(o => o.held > 0 && (o.status === 'open' || o.status === 'partial')).reduce((a, o) => a + o.held, 0);
  if (Math.abs(held - acc.reserved) > 1e-4) errs.push(`reserved ${acc.reserved} != holds ${held}`);
  for (const s in acc.positions) {
    const p = acc.positions[s]; if (!(p.qty > 0)) errs.push('empty position ' + s);
    const legs = openOrders(acc, s).filter(o => o.side === 'sell');
    const byGroup = {}; for (const o of legs) { const g = o.oco || o.id; byGroup[g] = Math.max(byGroup[g] || 0, o.qty - o.filled); }
    const commit = Object.values(byGroup).reduce((a, b) => a + b, 0);
    if (commit > p.qty + 1e-6) errs.push(`sell orders ${commit} exceed position ${p.qty} in ${s}`);
  }
  // cash conservation: start + sells - buys - costs = cash + reserved
  const buys = acc.fills.filter(f => f.side === 'buy').reduce((a, f) => a + f.qty * f.px + f.costs.total, 0);
  const sells = acc.fills.filter(f => f.side === 'sell').reduce((a, f) => a + f.qty * f.px - f.costs.total, 0);
  if (Math.abs(acc.start + sells - buys - acc.cash - acc.reserved) > 1e-3 * Math.max(1, acc.start / 1e4)) errs.push(`cash does not reconcile: ${acc.start + sells - buys} vs ${acc.cash + acc.reserved}`);
  // positions reconcile with fills
  const net = {}; for (const f of acc.fills) net[f.sym] = (net[f.sym] || 0) + (f.side === 'buy' ? f.qty : -f.qty);
  for (const s in net) { const q = acc.positions[s]?.qty || 0; if (Math.abs(net[s] - q) > 1e-6) errs.push(`position ${s} ${q} != fills ${net[s]}`); }
  return errs;
}
