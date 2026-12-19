// The independent risk engine for AutoPilot (paper only). It sits between a proposal and the paper
// book and can only say no: a proposal opens a practice position only when every hard check passes.
// It is separate from the strategy that proposed the trade and from the engine that approved it, and
// nothing in AutoPilot can place an order without going through vet() first.
//
// What it refuses, always:
//  - anything while AutoPilot is paused, stopped or in an emergency stop, or outside market hours
//  - a plan the engine did not approve (every 3.0 gate: data, evidence, costs, simulation, news veto)
//  - a stale quote, a stale engine run, a price already run away from the entry (chasing), data that
//    failed its checks or came from a backup provider
//  - a loss at the stop, after costs, above your max loss per trade
//  - more than your daily loss (realised today plus the risk already open plus this trade),
//    or a week that has already lost twice the daily limit, or a book down 5% from its peak
//  - more open positions than allowed, a second position in the same stock or sector,
//    adding to a position (averaging down), and a new entry after a run of losses (loss chasing)
//  - a size larger than the one your fixed rules give (no doubling after losses: martingale); the
//    size is cut further until the loss at the stop after all costs fits your max loss
// It never moves a stop away, never widens a limit, and has no switch to turn it off.
import {sizePosition} from './fin.js';
import {floorTo} from './util.js';
import {quoteProblem} from './paper.js';
import {planEconomics, tickFor, GATES} from './quant.js';

export const VERSION = 'risk-3.0.0';
export const LIMITS = {maxOpen: 2, weeklyLossMult: 2, maxDrawdownPct: 5, lossStreak: 3, chaseR: 0.3, sectorMax: 1,
  engineMaxAgeMin: {india: 20, crypto: 15}, proposalTtlMin: 10};
const toMin = s => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); };

/** Realised result of closed trades by day, open risk, streaks and drawdown, from a paper account. */
export function bookState(book, {dayKeyOf, weekKeyOf, now, marks = {}}) {
  const today = dayKeyOf(now), week = weekKeyOf(now);
  const closed = book.trades.filter(t => t.status === 'closed');
  let lossToday = 0, lossWeek = 0, tradesToday = 0;
  for (const t of book.trades) if (dayKeyOf(t.openedAt) === today) tradesToday++;
  for (const t of closed) {
    const d = dayKeyOf(t.closedAt);
    if (d === today && t.net < 0) lossToday += -t.net;
    if (weekKeyOf(t.closedAt) === week) lossWeek -= t.net;   // the week's net result: gains offset losses
  }
  let streak = 0;
  for (let i = closed.length - 1; i >= 0; i--) { if (closed[i].net < 0) streak++; else break; }
  const lastLossDay = streak ? dayKeyOf(closed[closed.length - 1].closedAt) : null;
  let openRisk = 0;
  for (const s in book.positions) {
    const p = book.positions[s], stop = book.orders.find(o => o.sym === s && o.side === 'sell' && o.type === 'stop' && (o.status === 'open' || o.status === 'partial'));
    openRisk += stop ? Math.max(0, p.qty * (p.avg - stop.trigger)) : p.qty * p.avg;   // no stop: the whole position is at risk
  }
  let eq = book.cash + (book.reserved || 0);
  for (const s in book.positions) eq += book.positions[s].qty * (marks[s] ?? book.positions[s].avg);
  let peak = book.start;
  for (const [, v] of book.curve || []) if (v > peak) peak = v;
  if (eq > peak) peak = eq;
  return {lossToday, lossWeek: Math.max(0, lossWeek), tradesToday, streak, lastLossDay, today, openRisk, equity: eq, peak,
    ddPct: peak > 0 ? (peak - eq) / peak * 100 : 0, open: Object.keys(book.positions).length};
}

/** Vet one proposal against the AutoPilot book. cand: {sym, market, entry, stop, target, sector, engineOk,
    state, qc, builtAt, evNet, reasons}; ctx: {now, pilotStatus, status:{open,min}, quote, rules, liq, book, bs (bookState),
    sectors: {sym: sector}, limits}. Returns {pass, checks, qty, lossNet, econ}. */
export function vet(cand, ctx) {
  const L = {...LIMITS, ...(ctx.limits || {})}, R = ctx.rules, book = ctx.book, bs = ctx.bs, q = ctx.quote, market = cand.market;
  const checks = [], add = (id, ok, hard = true, p = {}) => checks.push({id, ok: !!ok, hard, p});
  add('paper', book && book.market === market && R.paper !== false && !cand.live, true, {});
  add('pilot', ctx.pilotStatus === 'running', true, {status: ctx.pilotStatus});
  add('engine', cand.engineOk === true, true, {reasons: cand.reasons || []});
  const ageMin = (ctx.now - cand.builtAt) / 60000;
  add('engineFresh', cand.builtAt > 0 && ageMin <= L.engineMaxAgeMin[market], true, {age: ageMin, max: L.engineMaxAgeMin[market]});
  add('dataQc', cand.qc !== 'quarantine' && !cand.fallback, true, {qc: cand.qc, fallback: !!cand.fallback});   // a backup provider's prices: no automated entry
  add('open', ctx.status && ctx.status.open, true, {});
  const winA = toMin(R.no_entries_before), winB = toMin(R.no_entries_after), m = ctx.status?.min;
  add('window', m != null && m >= winA && m <= winB, true, {at: m, a: winA, b: winB});
  const qp = book ? quoteProblem(book, q, ctx.now) : 'noBook';
  add('quote', !qp, true, {why: qp});
  const px = q && q.price > 0 ? (market === 'crypto' && q.ask > 0 ? q.ask : q.price) : null;
  const risk = cand.entry - cand.stop;
  add('stopBelow', risk > 0 && px != null && cand.stop < px, true, {stop: cand.stop, px});
  add('chase', px != null && risk > 0 && (px - cand.entry) / risk <= L.chaseR, true, {moved: px != null && risk > 0 ? (px - cand.entry) / risk : null, max: L.chaseR});
  // size from the fixed rules only, at the price the order would pay, then made smaller (never larger)
  // until the loss at the stop including spread, slippage and charges fits the max loss: never scaled
  // by past results, so there is no doubling up after a loss
  const ref = px ?? cand.entry, fractional = market === 'crypto';
  const sz = sizePosition({entry: ref, stop: cand.stop, rules: R, cash: book ? book.cash : 0, fractional});
  const tick = tickFor(market, ref, cand.tick), maxLoss = +R.max_loss_per_trade_usd;
  let qty = sz.qty, econ = null;
  for (let k = 0; k < 60 && qty > 0 && ref > cand.stop; k++) {
    econ = planEconomics(market, qty, ref, cand.stop, cand.target, ctx.liq || {}, tick);
    if (econ.lossNet <= maxLoss + 1e-9) break;
    const smaller = fractional ? floorTo(qty * maxLoss / econ.lossNet, 6) : Math.floor(qty * maxLoss / econ.lossNet);
    qty = smaller < qty ? smaller : (fractional ? floorTo(qty - 1e-6, 6) : qty - 1);
    econ = null;
  }
  if (!(qty > 0)) { qty = 0; econ = null; }
  add('size', qty > 0, true, {qty, rule: sz.qty, by: sz.decidedBy});
  add('noMartingale', qty <= sz.qty + 1e-9 && (cand.qty == null || cand.qty <= sz.qty + 1e-9), true, {asked: cand.qty, rule: sz.qty});
  const lossNet = econ ? econ.lossNet : Infinity;
  add('maxLoss', lossNet <= +R.max_loss_per_trade_usd + 1e-6, true, {loss: lossNet, max: +R.max_loss_per_trade_usd});
  add('friction', econ && econ.costR <= GATES.maxCostR + 1e-12, true, {costR: econ ? econ.costR : null, max: GATES.maxCostR});
  add('rewardRisk', econ && econ.rrNet >= (+R.min_reward_risk || 0) - 1e-9, true, {rr: econ ? econ.rrNet : null, min: +R.min_reward_risk || 0});
  add('netEdge', cand.evNet > 0, true, {ev: cand.evNet});
  add('tradesToday', bs.tradesToday < +R.max_trades_per_day, true, {n: bs.tradesToday, max: +R.max_trades_per_day});
  add('dailyLoss', bs.lossToday + bs.openRisk + (Number.isFinite(lossNet) ? lossNet : 0) <= +R.max_daily_loss_usd + 1e-6, true,
    {sofar: bs.lossToday, open: bs.openRisk, loss: lossNet, max: +R.max_daily_loss_usd});
  add('weeklyLoss', bs.lossWeek < L.weeklyLossMult * +R.max_daily_loss_usd, true, {week: bs.lossWeek, max: L.weeklyLossMult * +R.max_daily_loss_usd});
  add('drawdown', bs.ddPct < L.maxDrawdownPct, true, {dd: bs.ddPct, max: L.maxDrawdownPct});
  add('maxOpen', bs.open < L.maxOpen, true, {n: bs.open, max: L.maxOpen});
  const held = book ? book.positions[cand.sym] : null, pending = book ? book.orders.some(o => o.sym === cand.sym && o.side === 'buy' && (o.status === 'open' || o.status === 'partial')) : false;
  add('noAdding', !held && !pending, true, {});
  const sec = cand.sector, sameSector = sec && sec !== 'Crypto' && book ? Object.keys(book.positions).filter(s => (ctx.sectors || {})[s] === sec).length : 0;
  add('sector', sameSector < L.sectorMax, true, {sector: sec, n: sameSector});
  add('lossStreak', !(bs.streak >= L.lossStreak && bs.lastLossDay === bs.today), true, {n: bs.streak, max: L.lossStreak});
  const pass = checks.every(c => c.ok || !c.hard);
  return {pass, checks, qty, ruleQty: sz.qty, lossNet, econ, ref, version: VERSION};
}
