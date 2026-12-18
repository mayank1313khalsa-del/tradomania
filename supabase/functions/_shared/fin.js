// Money maths: costs, position sizing, risk checks and performance statistics.
// Pure functions. The sizing and the checks follow trader-budget/size.py and the engine's
// risk desk, so a size here matches the engine's for the same plan and rules.
import {floorTo, round, mean, std, isNum} from './util.js';

// Estimated charges of a typical Indian discount broker, checked 18 Dec 2026 against public
// price lists (brokerage, STT, stamp duty, exchange and SEBI fees, GST, DP). Your broker may differ.
export const INDIA_COSTS = {
  checked: '2026-12-18',
  intraday: {brokeragePct: 0.0003, brokerageCap: 20, sttBuyPct: 0, sttSellPct: 0.00025, stampBuyPct: 0.00003, dpSell: 0},
  delivery: {brokeragePct: 0, brokerageCap: 0, sttBuyPct: 0.001, sttSellPct: 0.001, stampBuyPct: 0.00015, dpSell: 13},
  exchangePct: 0.0000297, sebiPct: 0.000001, gstPct: 0.18
};
export const CRYPTO_COSTS = {checked: '2026-12-18', takerPct: 0.001, makerPct: 0.001}; // standard spot fee tier
export const DEMO_COSTS = {feePct: 0};

/** Charges for one fill. side 'buy'|'sell'. dpOnce: charge the depository fee on this sell (once per order). */
export function fillCosts({market, product = 'intraday', side, qty, price, maker = false, dpOnce = true}) {
  const value = Math.abs(qty * price);
  const z = {brokerage: 0, stt: 0, exchange: 0, sebi: 0, stamp: 0, gst: 0, dp: 0, fee: 0, total: 0};
  if (!(value > 0)) return z;
  if (market === 'india') {
    const p = INDIA_COSTS[product === 'delivery' ? 'delivery' : 'intraday'];
    z.brokerage = p.brokerageCap ? Math.min(p.brokerageCap, value * p.brokeragePct) : value * p.brokeragePct;
    z.stt = value * (side === 'buy' ? p.sttBuyPct : p.sttSellPct);
    z.exchange = value * INDIA_COSTS.exchangePct;
    z.sebi = value * INDIA_COSTS.sebiPct;
    z.stamp = side === 'buy' ? value * p.stampBuyPct : 0;
    z.dp = side === 'sell' && dpOnce ? p.dpSell : 0;
    z.gst = (z.brokerage + z.exchange + z.sebi + z.dp) * INDIA_COSTS.gstPct;
  } else if (market === 'crypto') {
    z.fee = value * (maker ? CRYPTO_COSTS.makerPct : CRYPTO_COSTS.takerPct);
  }
  z.total = z.brokerage + z.stt + z.exchange + z.sebi + z.stamp + z.gst + z.dp + z.fee;
  for (const k in z) z[k] = round(z[k], 4);
  return z;
}
export const roundTripCosts = (market, product, qty, entry, exit) =>
  round(fillCosts({market, product, side: 'buy', qty, price: entry}).total + fillCosts({market, product, side: 'sell', qty, price: exit}).total, 4);

/** Costs in R: what a round trip costs, as a share of the money at risk. */
export function costInR(market, product, qty, entry, stop, exit = entry) {
  const risk = (entry - stop) * qty;
  return risk > 0 ? roundTripCosts(market, product, qty, entry, exit) / risk : NaN;
}

/** Position size: the smallest of four limits (trader-budget). Whole shares; 6 decimals for crypto. */
export function sizePosition({entry, stop, rules, cash = Infinity, fractional = false}) {
  // prices with a few decimals subtract exactly (0.53 - 0.48 is 0.05, not 0.050000000000000044), as trader-budget's cents do
  const dd = Math.max(decimals(entry), decimals(stop)), risk = dd <= 10 ? +(entry - stop).toFixed(dd) : entry - stop;
  const budget = +rules.budget;
  // the buffer always stays in cash: what is spendable is the smaller of the budget and the cash, less
  // the buffer, rounded to the paisa / cent the way trader-budget/size.py rounds it
  const buffer = pyRound2(budget * (+rules.cash_buffer_pct || 0) / 100);
  const avail = Math.max(0, pyRound2(Math.min(budget, cash) - buffer));
  const limits = [
    {key: 'maxLoss', units: risk > 0 ? (+rules.max_loss_per_trade_usd) / risk : 0},
    {key: 'positionCap', units: pyRound2(budget * (+rules.max_position_pct || 100) / 100) / entry},
    {key: 'maxOrder', units: (+rules.max_order_usd || Infinity) / entry},
    {key: 'cash', units: avail / entry}
  ];
  const cap = Math.min(...limits.map(l => l.units));
  const qty = !(risk > 0) || !(entry > 0) ? 0 : Math.max(0, fractional ? floorTo(cap, 6) : Math.floor(cap + 1e-9));
  const decided = limits.reduce((a, b) => b.units < a.units ? b : a);
  return {qty, risk, limits: limits.map(l => ({...l, units: fractional ? floorTo(l.units, 6) : Math.floor(l.units + 1e-9)})), decidedBy: decided.key,
          cost: qty * entry, lossAtStop: qty * Math.max(risk, 0)};
}

const decimals = x => { const t = String(x); if (/e/i.test(t)) return 99; const i = t.indexOf('.'); return i < 0 ? 0 : t.length - i - 1; };
/** Python's round(x, 2): the exact value of the double, ties to even. A double is exactly halfway
    between two cents only when x*8 is an odd whole number (x = k + 0.125, 0.375, ...). */
export function pyRound2(x) {
  if (!Number.isFinite(x)) return x;
  const e = x * 8;
  if (Number.isInteger(e) && Math.abs(e) % 2 === 1) { const c = Math.floor(x * 100); return (c % 2 === 0 ? c : c + 1) / 100; }
  return +x.toFixed(2);
}

/** Every check the risk desk runs on a long trade plan. Hard checks block; soft checks warn. */
export function riskChecks({market, entry, stop, target, qty, rules, entryMin, today = {}, cash = Infinity, product = 'intraday', sym = ''}) {
  const risk = entry - stop, rr = risk > 0 ? (target - entry) / risk : NaN;
  const loss = qty * Math.max(risk, 0), cost = qty * entry;
  const winA = toMin(rules.no_entries_before), winB = toMin(rules.no_entries_after);
  const costs = roundTripCosts(market, product, qty, entry, stop);
  const out = [
    {id: 'stopBelow', ok: risk > 0, hard: true, p: {stop, entry}},
    {id: 'targetAbove', ok: target > entry, hard: true, p: {target, entry}},
    {id: 'size', ok: qty > 0, hard: true, p: {qty}},
    {id: 'maxLoss', ok: loss <= +rules.max_loss_per_trade_usd + 1e-6, hard: true, p: {loss, max: +rules.max_loss_per_trade_usd}},
    {id: 'minOrder', ok: cost >= (+rules.min_order_usd || 0), hard: true, p: {cost, min: +rules.min_order_usd || 0}},
    {id: 'rewardRisk', ok: rr >= (+rules.min_reward_risk || 0) - 1e-9, hard: true, p: {rr, min: +rules.min_reward_risk || 0}},
    {id: 'window', ok: entryMin == null || (entryMin >= winA && entryMin <= winB), hard: true, p: {at: entryMin, a: winA, b: winB}},
    {id: 'blocked', ok: !(rules.blocked || []).map(s => String(s).toUpperCase()).includes(String(sym).toUpperCase()), hard: true, p: {sym}},
    {id: 'tradesToday', ok: (today.trades || 0) < +rules.max_trades_per_day, hard: true, p: {n: today.trades || 0, max: +rules.max_trades_per_day}},
    {id: 'dailyLoss', ok: (today.loss || 0) + loss <= +rules.max_daily_loss_usd + 1e-6, hard: true, p: {sofar: today.loss || 0, loss, max: +rules.max_daily_loss_usd}},
    {id: 'cash', ok: cost <= cash + 1e-6, hard: true, p: {cost, cash}},
    {id: 'lossWithCosts', ok: loss + costs <= +rules.max_loss_per_trade_usd * 1.1 + 1e-6, hard: false, p: {loss: loss + costs, max: +rules.max_loss_per_trade_usd}},
    {id: 'paper', ok: rules.paper !== false, hard: true, p: {}}
  ];
  return {pass: out.every(c => c.ok || !c.hard), checks: out, rr, loss, cost, costs};
}
function toMin(s) { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); }

/** Default practice rules for a starting capital, in the shape of trader/config.json.
    Scaled from config.india.example.json (₹1,00,000 → ₹500 a trade, ₹1,500 a day). */
export function defaultRules(market, capital) {
  const c = +capital || (market === 'crypto' ? 1000 : 100000);
  const india = market !== 'crypto';
  return {
    budget: c, cash_buffer_pct: 10, max_position_pct: 75, max_order_usd: round(c * 0.8, 2), min_order_usd: india ? 100 : 5,
    max_loss_per_trade_usd: round(c * 0.005, 2), max_daily_loss_usd: round(c * 0.015, 2), max_trades_per_day: 3,
    min_reward_risk: 1.0, require_stop: true,
    no_entries_before: india ? '09:30' : '00:15', no_entries_after: india ? '15:00' : '23:00', flat_by: india ? '15:15' : '23:45',
    blocked: [], paper: true
  };
}

// ---------------------------------------------------------------- performance statistics
export function maxDrawdown(curve) {
  let peak = -Infinity, peakT = null, dd = 0, ddPct = 0, at = null, from = null;
  for (const [t, v] of curve) {
    if (v > peak) { peak = v; peakT = t; }
    const d = peak - v;
    if (d > dd) { dd = d; ddPct = peak > 0 ? d / peak * 100 : 0; at = t; from = peakT; }
  }
  return {abs: round(dd, 2), pct: round(ddPct, 3), from, at};
}
/** trades: [{net, gross, costs, R, day}] in closing order. curve: [[t, equity]]. */
export function tradeStats(trades, curve = [], start = null) {
  const n = trades.length;
  const wins = trades.filter(t => t.net > 0), losses = trades.filter(t => t.net < 0);
  const gw = wins.reduce((a, t) => a + t.net, 0), gl = -losses.reduce((a, t) => a + t.net, 0);
  const days = {};
  for (const t of trades) days[t.day] = (days[t.day] || 0) + t.net;
  const dayVals = Object.values(days);
  let eq = start, rets = [];
  if (start) for (const k of Object.keys(days).sort()) { rets.push(days[k] / eq); eq += days[k]; }
  const sd = std(rets);
  const Rs = trades.map(t => t.R).filter(isNum);
  return {
    n, wins: wins.length, losses: losses.length, flat: n - wins.length - losses.length,
    winRate: n ? wins.length / n * 100 : null,
    net: round(trades.reduce((a, t) => a + t.net, 0), 2), gross: round(trades.reduce((a, t) => a + (t.gross ?? t.net), 0), 2),
    costs: round(trades.reduce((a, t) => a + (t.costs || 0), 0), 2),
    avgWin: wins.length ? gw / wins.length : null, avgLoss: losses.length ? -gl / losses.length : null,
    profitFactor: gl > 0 ? gw / gl : wins.length ? Infinity : null,
    expectancy: n ? trades.reduce((a, t) => a + t.net, 0) / n : null,
    avgR: Rs.length ? mean(Rs) : null,
    days: dayVals.length, bestDay: dayVals.length ? Math.max(...dayVals) : null, worstDay: dayVals.length ? Math.min(...dayVals) : null,
    // annualised Sharpe of daily returns; only meaningful with enough days, so the page says so
    sharpe: rets.length >= 20 && sd > 0 ? mean(rets) / sd * Math.sqrt(252) : null, sharpeDays: rets.length,
    dd: maxDrawdown(curve.length ? curve : [])
  };
}
