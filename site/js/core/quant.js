// Tradomania's one calculation spec for money (docs/engine/CALC_SPEC.md), in JavaScript.
// scripts/quant.py is the same spec in Python; webtests/suites/quant.js checks that both give the
// same numbers on generated cases. Change both together and bump VERSION.
//
//   execution   the price a simulated order gets: half-spread, slippage, size impact, ticks, gaps
//   tradeNet    one trade from plan to exit: fills, costs, gross and net, in money and in R
//   planEconomics  net gain at the target, net loss at the stop, net reward to risk, break-even share
//   distStats   the shape of a set of net R outcomes: mean, median, loss chance, expected shortfall
//   stationaryBootstrapMean  uncertainty of a mean from independent sessions
import {fillCosts} from './fin.js';
import {round, quantile, rng32} from './util.js';

export const VERSION = 'calc-3.0.0';
export const EXEC = {
  india: {halfSpreadBps: 3, baseSlipBps: 2, impactPerTurnoverBps: 10, defaultImpactBps: 5, maxImpactBps: 60},
  crypto: {minHalfSpreadBps: 1, baseSlipBps: 1, maxImpactBps: 60},
  demo: {halfSpreadBps: 3, baseSlipBps: 0}
};
// NSE cash-market tick sizes by price band (NSE circular 33/2025, from 15 Apr 2025)
export const NSE_TICKS = [[250, 0.01], [1000, 0.05], [5000, 0.10], [10000, 0.50], [20000, 1.00], [Infinity, 5.00]];
export const GATES = {maxCostR: 0.25, minTicks: 3, minOosTrades: 8, minPooledTrades: 60, pooledAlpha: 0.10};

export const nseTick = p => { for (const [top, t] of NSE_TICKS) if (p < top) return t; return 5; };
export function tickFor(market, price, tick = null) {
  if (tick > 0) return +tick;
  if (market === 'india') return nseTick(price);
  if (!(price > 0)) return 1e-8;
  return 10 ** (Math.floor(Math.log10(price)) - 4);
}
export function toTick(px, tick, mode = 'near') {
  if (!(tick > 0)) return px;
  let n = px / tick;
  n = mode === 'down' ? Math.floor(n + 1e-9) : mode === 'up' ? Math.ceil(n - 1e-9) : Math.floor(n + 0.5 + 1e-9);
  const dec = Math.max(0, -Math.floor(Math.log10(tick) + 1e-12)) + 2;
  return +(n * tick).toFixed(dec);
}

// ---------------------------------------------------------------- execution
export function execBps(market, side, qty, ref, liq = {}, tick = null) {
  if (market === 'india') {
    const e = EXEC.india, five = (liq && liq.avg5mValue) || 0, value = qty * ref;
    const impact = five > 0 ? Math.min(e.maxImpactBps, e.impactPerTurnoverBps * value / five) : e.defaultImpactBps;
    return e.halfSpreadBps + e.baseSlipBps + impact;
  }
  if (market === 'crypto') {
    const e = EXEC.crypto, t = tickFor('crypto', ref, tick);
    const half = ref > 0 ? Math.max(e.minHalfSpreadBps, 0.5 * t / ref * 1e4) : e.minHalfSpreadBps;
    return half + e.baseSlipBps;
  }
  return EXEC.demo.halfSpreadBps + EXEC.demo.baseSlipBps;
}
export function marketFill(market, side, qty, ref, liq, tick) {
  const bps = execBps(market, side, qty, ref, liq, tick);
  return side === 'buy' ? ref * (1 + bps / 1e4) : ref * (1 - bps / 1e4);
}
/** Where a long position's exit fills. kind 'stop' (stop-market: the stop or a lower open, then a
    market sell), 'target' (limit: the target or a higher open), 'time' (market sell at the close). */
export function exitFill(market, kind, qty, level, barOpen = null, close = null, liq, tick) {
  if (kind === 'stop') { const ref = barOpen != null ? Math.min(level, barOpen) : level; return [marketFill(market, 'sell', qty, ref, liq, tick), ref < level]; }
  if (kind === 'target') return [barOpen != null ? Math.max(level, barOpen) : level, false];
  return [marketFill(market, 'sell', qty, close, liq, tick), false];
}
export const costOf = (market, side, qty, price, product = 'intraday') => market === 'india' || market === 'crypto' ? fillCosts({market, product, side, qty, price}).total : 0;
export function tradeNet(market, qty, entryRef, stop, kind, level = null, barOpen = null, close = null, liq, tick, product = 'intraday') {
  const riskMoney = qty * (entryRef - stop);
  const eFill = marketFill(market, 'buy', qty, entryRef, liq, tick);
  const [xFill, gapped] = exitFill(market, kind, qty, level != null ? level : stop, barOpen, close, liq, tick);
  const gross = (xFill - eFill) * qty;
  const costs = costOf(market, 'buy', qty, eFill, product) + costOf(market, 'sell', qty, xFill, product);
  const net = gross - costs;
  return {entryFill: eFill, exitFill: xFill, gapped, gross, costs, net, rGross: riskMoney > 0 ? gross / riskMoney : NaN, rNet: riskMoney > 0 ? net / riskMoney : NaN};
}
export function planEconomics(market, qty, entry, stop, target, liq, tick, product = 'intraday') {
  const win = tradeNet(market, qty, entry, stop, 'target', target, null, null, liq, tick, product);
  const loss = tradeNet(market, qty, entry, stop, 'stop', stop, null, null, liq, tick, product);
  const flat = tradeNet(market, qty, entry, stop, 'time', null, null, entry, liq, tick, product);
  const W = win.net, L = -loss.net, riskMoney = qty * (entry - stop);
  return {winNet: W, lossNet: L, rrNet: L > 0 ? W / L : NaN, breakeven: W > 0 && L > 0 ? L / (W + L) : (W <= 0 ? 1 : 0),
    costR: riskMoney > 0 ? -flat.net / riskMoney : Infinity, capital: qty * win.entryFill};
}

// ---------------------------------------------------------------- distributions
export function distStats(xs, tail = 0.05) {
  const s = xs.filter(x => x === x).sort((a, b) => a - b), n = s.length;
  if (!n) return {n: 0};
  let sum = 0; for (const x of s) sum += x;
  const mean = sum / n;
  let v = 0; for (const x of s) v += (x - mean) ** 2;
  const variance = n > 1 ? v / (n - 1) : 0, k = Math.max(1, Math.ceil(tail * n));
  let es = 0; for (let i = 0; i < k; i++) es += s[i];
  let losses = 0; for (const x of s) if (x < 0) losses++;
  return {n, mean, median: quantile(s, 0.5), sd: Math.sqrt(variance), mcSe: Math.sqrt(variance / n), pLoss: losses / n, es: es / k,
    q05: quantile(s, 0.05), q25: quantile(s, 0.25), q75: quantile(s, 0.75), q95: quantile(s, 0.95), min: s[0], max: s[n - 1]};
}

/** Confidence interval for the mean trade result when trades come in sessions (stationary bootstrap
    by session, mean block `block`). groups: one array of results per session, in time order. */
export function stationaryBootstrapMean(groups, {nBoot = 2000, alpha = 0.10, block = 3, seed = 19} = {}) {
  const flat = groups.flat(), nTr = flat.length, m = groups.length;
  if (!nTr) return {n: 0, sessions: m};
  const rnd = rng32(seed), p = 1 / block, means = [];
  const sums = groups.map(g => g.reduce((a, b) => a + b, 0));
  for (let b = 0; b < nBoot; b++) {
    let tot = 0, cnt = 0, i = Math.floor(rnd() * m);
    for (let j = 0; j < m; j++) { tot += sums[i]; cnt += groups[i].length; i = rnd() < p ? Math.floor(rnd() * m) : (i + 1) % m; }
    if (cnt) means.push(tot / cnt);
  }
  means.sort((a, b) => a - b);
  return {n: nTr, sessions: m, mean: flat.reduce((a, b) => a + b, 0) / nTr, lo: quantile(means, alpha / 2), hi: quantile(means, 1 - alpha / 2),
    lowerOneSided: quantile(means, alpha), boot: means.length};
}
export const r4 = v => round(v, 4);
