// The eleven analysis steps as pure functions over real data. The worker runs them in order
// and reports each one as it finishes; the page turns the numbers into words.
import {median, mean, std, round} from './util.js';
import {poolRatios, candidates, replay, replayNet, sessionTable, pastSessions, summarizeSessions, outOfSample, verdict} from './sim.js';
import {tickFor, planEconomics, VERSION as CALC_VERSION} from './quant.js';
import {sizePosition, riskChecks, roundTripCosts, fillCosts} from './fin.js';

export const STEPS = ['data', 'chart', 'volume', 'news', 'trend', 'entry', 'exit', 'history', 'montecarlo', 'risk', 'summary'];
export const PROFILE = {india: {start: 555, full: 75, orMin: 15, end: 930, tz: 'IST'}, crypto: {start: 0, full: 288, orMin: 15, end: 1440, tz: 'UTC'}};
const toMin = s => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); };

// ---------------------------------------------------------------- 1 data verification
export function verifyData(B, ctx) {
  const P = PROFILE[ctx.market], days = (B.days || []).filter(d => d.b && d.b.length);
  const out = {source: B.src || (ctx.market === 'crypto' ? 'Yahoo Finance (engine snapshot)' : 'Yahoo Finance via the engine (data/bars)'), cur: B.cur || (ctx.market === 'crypto' ? 'USD' : 'INR'),
    sessions: days.length, full: 0, bars: 0, invalid: 0, gaps: 0, outliers: 0, hasVolume: days.some(d => Array.isArray(d.v) && d.v.length === d.b.length), first: days[0]?.d, last: days[days.length - 1]?.d};
  const rets = [];
  for (const d of days) {
    out.bars += d.b.length;
    if (d.b.length >= P.full - 1) out.full++;
    for (let i = 0; i < d.b.length; i++) {
      const [o, h, l, c] = d.b[i];
      if (!(o > 0 && h > 0 && l > 0 && c > 0) || l > Math.min(o, c) + 1e-9 || h < Math.max(o, c) - 1e-9) out.invalid++;
      if (i) { if (d.t[i] - d.t[i - 1] > 5) out.gaps += (d.t[i] - d.t[i - 1]) / 5 - 1; const pc = d.b[i - 1][3]; if (pc > 0 && c > 0) rets.push(Math.log(c / pc)); }
    }
  }
  const sd = std(rets);
  out.outliers = rets.filter(r => Math.abs(r) > Math.max(8 * sd, 0.05)).length;
  const last = days[days.length - 1];
  if (last) {
    const lastMin = last.t[last.t.length - 1] + 5;
    out.lastBarEnd = barTime(last.d, lastMin, ctx.market);
    out.lastClose = last.b[last.b.length - 1][3];
    out.ageMin = (ctx.now - out.lastBarEnd) / 60000;
  }
  if (ctx.refPrice > 0 && out.lastClose > 0) out.refDiffPct = (ctx.refPrice / out.lastClose - 1) * 100;
  out.liveOpen = ctx.status?.open;
  out.stale = !!(ctx.status?.open && out.ageMin > (ctx.market === 'crypto' ? 15 : 25));
  const enough = out.full >= 15;
  out.status = !days.length || !enough ? 'failed' : (out.invalid || out.outliers || out.stale || Math.abs(out.refDiffPct || 0) > 1.5 || !out.hasVolume) ? 'warning' : 'done';
  out.enough = enough;
  return out;
}
export function barTime(dayKey, min, market) {
  const [y, m, d] = dayKey.split('-').map(Number);
  return Date.UTC(y, m - 1, d) + min * 60000 - (market === 'india' ? 330 * 60000 : 0);
}
export function cleanDays(B) {   // drop bars that failed the integrity checks; never repair them
  return (B.days || []).map(d => {
    const keep = d.b.map(([o, h, l, c]) => o > 0 && h > 0 && l > 0 && c > 0 && l <= Math.min(o, c) + 1e-9 && h >= Math.max(o, c) - 1e-9);
    return {d: d.d, t: d.t.filter((_, i) => keep[i]), b: d.b.filter((_, i) => keep[i]), v: d.v ? d.v.filter((_, i) => keep[i]) : null};
  }).filter(d => d.b.length);
}

// ---------------------------------------------------------------- 2 chart
export function chartAnalysis(days, ctx) {
  const P = PROFILE[ctx.market], today = days[days.length - 1], past = days.slice(0, -1);
  const orBars = today.b.filter((_, i) => today.t[i] < P.start + P.orMin);
  const orComplete = today.t.some(m => m >= P.start + P.orMin);
  const OR = orBars.length && orComplete ? {hi: Math.max(...orBars.map(b => b[1])), lo: Math.min(...orBars.map(b => b[2]))} : null;
  const last = today.b[today.b.length - 1][3], open = today.b[0][0];
  const hi = Math.max(...today.b.map(b => b[1])), lo = Math.min(...today.b.map(b => b[2]));
  const prev = past[past.length - 1];
  const prevHi = prev ? Math.max(...prev.b.map(b => b[1])) : null, prevLo = prev ? Math.min(...prev.b.map(b => b[2])) : null;
  const last5 = past.slice(-5);
  const hi5 = last5.length ? Math.max(...last5.flatMap(d => d.b.map(b => b[1]))) : null, lo5 = last5.length ? Math.min(...last5.flatMap(d => d.b.map(b => b[2]))) : null;
  const fullPast = past.filter(d => d.b.length >= P.full - 1);
  const ranges = fullPast.map(d => (Math.max(...d.b.map(b => b[1])) / Math.min(...d.b.map(b => b[2])) - 1) * 100);
  const ups = today.b.filter(b => b[3] >= b[0]).length;
  const where = !OR ? 'noRange' : last > OR.hi ? 'above' : last < OR.lo ? 'below' : 'inside';
  return {day: today.d, bars: today.b.length, open, hi, lo, last, chgFromOpen: (last / open - 1) * 100, OR, where, prevHi, prevLo, hi5, lo5,
    rangePct: (hi / lo - 1) * 100, avgRangePct: ranges.length ? mean(ranges) : null, ups, downs: today.b.length - ups, status: 'done'};
}

// ---------------------------------------------------------------- 3 volume and liquidity
export function volumeAnalysis(days, ctx) {
  const P = PROFILE[ctx.market], today = days[days.length - 1], past = days.slice(0, -1).filter(d => d.b.length >= P.full - 1);
  const hasV = days.some(d => d.v && d.v.length);
  if (!hasV) return {status: 'warning', hasVolume: false, todayVol: ctx.row?.vol || null};
  const val = d => d.b.reduce((a, b, i) => a + b[3] * (d.v[i] || 0), 0);
  const dayVals = past.map(val), dayVols = past.map(d => d.v.reduce((a, b) => a + b, 0));
  const upto = today.t[today.t.length - 1];
  const sameTime = past.slice(-20).map(d => d.v.reduce((a, v, i) => a + (d.t[i] <= upto ? v : 0), 0)).filter(x => x > 0);
  const todayVol = today.v.reduce((a, b) => a + b, 0);
  const usual = sameTime.length ? median(sameTime) : null;
  const avgValue = dayVals.length ? mean(dayVals) : null;
  const fiveMin = avgValue ? avgValue / P.full : null;
  const tier = !avgValue ? 'unknown' : ctx.market === 'india' ? (avgValue >= 1e9 ? 'high' : avgValue >= 1e8 ? 'medium' : 'low') : (avgValue >= 5e7 ? 'high' : avgValue >= 5e6 ? 'medium' : 'low');
  return {status: tier === 'low' ? 'warning' : 'done', hasVolume: true, avgDailyVol: dayVols.length ? mean(dayVols) : null, avgDailyValue: avgValue, avg5mValue: fiveMin,
    todayVol, usualByNow: usual, ratio: usual ? todayVol / usual : null, tier, sessions: dayVals.length};
}

// ---------------------------------------------------------------- 4 news (only what the engine actually collected)
export function newsCheck(items, ctx) {
  const list = (items || []).filter(n => n && n.title);
  if (!list.length) return {status: 'warning', count: 0, collected: !!ctx.newsCollected};
  const tone = list.reduce((a, n) => a + (n.sent || 0), 0);
  const newest = list.map(n => Date.parse(n.time)).filter(Number.isFinite).sort((a, b) => b - a)[0] || null;
  return {status: tone < -1 ? 'warning' : 'done', count: list.length, pos: list.filter(n => n.sent > 0).length, neg: list.filter(n => n.sent < 0).length,
    tone, newest, newestAgeH: newest ? (ctx.now - newest) / 36e5 : null, sources: [...new Set(list.map(n => n.source).filter(Boolean))].slice(0, 5), items: list.slice(0, 6)};
}

// ---------------------------------------------------------------- 5 trend
export function trendCheck(an, chart, ctx) {
  if (!an) return {status: 'warning', missing: true, chgFromOpen: chart.chgFromOpen};
  const p = chart.last, flags = [];
  if (an.rsi > 78) flags.push('overbought'); if (an.rsi < 30) flags.push('oversold');
  if (an.trend === 0) flags.push('downtrend');
  const volLimit = ctx.market === 'crypto' ? 6 : 4;
  if (an.atr_pct > volLimit) flags.push('volatile');
  return {status: flags.includes('downtrend') || flags.includes('overbought') || flags.includes('volatile') ? 'warning' : 'done', ...an,
    above20: an.sma20 ? p > an.sma20 : null, above50: an.sma50 ? p > an.sma50 : null, above200: an.sma200 ? p > an.sma200 : null, flags, chgFromOpen: chart.chgFromOpen};
}

// ---------------------------------------------------------------- 6 entry (opening-range breakout, the engine's rule)
export function entryCheck(days, chart, ctx) {
  const P = PROFILE[ctx.market], rules = ctx.rules, today = days[days.length - 1];
  const winA = toMin(rules.no_entries_before), winB = toMin(rules.no_entries_after);
  const observed = ctx.livePrice > 0 ? ctx.livePrice : chart.last;
  const nseOpen = ctx.market === 'india' && ctx.status?.open;
  if (nseOpen && today.d !== ctx.status.key)   // market open, but today's bars are not in the latest snapshot yet
    return {status: 'warning', mode: 'noToday', entry: null, observed, winA, winB, OR: null, snapshotDay: today.d};
  const live = ctx.market === 'crypto' || nseOpen;
  if (!live) {   // plan for the next session's first entry window, at the latest close (as the engine does)
    return {status: 'done', mode: 'next', entry: chart.last, entryMin: winA, observed, winA, winB, OR: null, reason: 'closed'};
  }
  if (!chart.OR) return {status: 'warning', mode: 'wait', waitingFor: 'range', entry: null, observed, winA, winB, OR: null};
  let ei = -1;
  for (let i = 0; i < today.b.length; i++) { const end = today.t[i] + 5; if (today.t[i] < P.start + P.orMin || end > winB) continue; if (end >= winA && today.b[i][3] > chart.OR.hi) { ei = i; break; } }
  const nowMin = Math.floor(ctx.status?.min ?? (today.t[today.t.length - 1] + 5));
  if (ei >= 0) {
    const trigMin = today.t[ei] + 5, trigPx = today.b[ei][3];
    const out = {status: 'done', mode: 'triggered', entry: trigPx, entryMin: trigMin, barIndex: ei, observed, winA, winB, OR: chart.OR, movedPct: (observed / trigPx - 1) * 100, trigMin, trigPx, agoMin: nowMin - trigMin};
    if (nowMin - trigMin > 15) {   // the breakout is old: a practice entry now would be at today's price, from now
      if (nowMin > winB) return {...out, status: 'warning', mode: 'expired', entry: null};
      Object.assign(out, {rebased: true, entry: observed, entryMin: Math.ceil(nowMin / 5) * 5});
    }
    return out;
  }
  if (nowMin > winB) return {status: 'warning', mode: 'expired', entry: null, observed, winA, winB, OR: chart.OR};
  return {status: 'warning', mode: 'waiting', entry: null, need: chart.OR.hi, distPct: (chart.OR.hi / observed - 1) * 100, observed, winA, winB, OR: chart.OR};
}

/** Completed sessions before the one being planned. Live: all but today. Closed (planning the next session): all. */
export const pastOf = (days, mode) => mode === 'next' ? days : days.slice(0, -1);

// ---------------------------------------------------------------- 7 exit plan
export function exitPlan(days, chart, ent, ctx) {
  const P = PROFILE[ctx.market], s = ctx.settings;
  const entry = ent.entry ?? (ent.mode === 'waiting' ? ent.need : ent.observed || chart.last);   // a waiting plan is priced at the trigger level
  // planning for the next session: its opening range does not exist yet, so OR-based stops are not possible
  const orUnknown = ent.mode === 'next', OR = orUnknown ? null : chart.OR;
  let rule = s.stopRule || 'auto';
  if (+s.stopPrice > 0 && +s.stopPrice < entry) rule = 'custom';
  else if (rule === 'custom') rule = 'auto';
  if (rule === 'auto') rule = OR && (OR.hi + OR.lo) / 2 < entry ? 'or_mid' : 'pct';
  if ((rule === 'or_mid' || rule === 'or_low') && !(OR && (rule === 'or_mid' ? (OR.hi + OR.lo) / 2 : OR.lo) < entry)) rule = 'pct';
  const stopPct = +s.stopPct || 1;
  const stop = rule === 'custom' ? +s.stopPrice : rule === 'or_mid' ? (OR.hi + OR.lo) / 2 : rule === 'or_low' ? OR.lo : entry * (1 - stopPct / 100);
  const risk = entry - stop;
  const tR = +s.targetPrice > entry ? (+s.targetPrice - entry) / risk : (+s.tR || 2), target = entry + tR * risk;
  // what a normal 5-minute wiggle looks like at this time of day
  const past = pastOf(days, ent.mode).filter(d => d.b.length >= P.full - 1);
  const em = ent.entryMin ?? (Math.ceil((ctx.status?.min ?? P.start) / 5) * 5);
  const wig = past.flatMap(d => d.b.filter((_, i) => Math.abs(d.t[i] - em) <= 30).map(b => (b[1] - b[2]) / b[3]));
  const typical = wig.length ? median(wig) * entry : null;
  const flags = [];
  if (typical && risk < typical) flags.push('tight');
  if (risk / entry > (ctx.market === 'crypto' ? 0.05 : 0.03)) flags.push('wide');
  const until = toMin(ctx.rules.flat_by) || P.end;
  return {status: flags.includes('tight') ? 'warning' : 'done', rule, stopPct, entry, stop, target, tR, risk, riskPct: risk / entry * 100, typicalWiggle: typical, flags, until, entryMin: em, mode: ent.mode, orUnknown: orUnknown && rule === 'pct' && (s.stopRule || 'auto') !== 'pct'};
}

// ---------------------------------------------------------------- 8 history: the same rule on past sessions
export function historyCompare(days, plan, ent, ctx, costR) {
  const P = PROFILE[ctx.market], past = pastOf(days, ent.mode);
  const pctLike = plan.rule === 'pct' || plan.rule === 'custom';
  const rule = {mode: pctLike && ent.mode !== 'triggered' && ent.mode !== 'waiting' ? 'time' : 'orb', stopKind: pctLike ? 'pct' : plan.rule, stopPct: plan.rule === 'custom' ? plan.riskPct : plan.stopPct, tR: plan.tR,
    start: P.start, orMin: P.orMin, until: plan.until, winA: toMin(ctx.rules.no_entries_before), winB: toMin(ctx.rules.no_entries_after), atMin: plan.entryMin};
  const rows = pastSessions(past, P.full, rule);
  const all = summarizeSessions(rows, costR);
  const cut = Math.floor(rows.length * 2 / 3);
  const older = summarizeSessions(rows.slice(0, cut), costR), recent = summarizeSessions(rows.slice(cut), costR);
  return {status: all.fired < 8 ? 'warning' : (all.avgRNet ?? 0) < 0 ? 'warning' : 'done', rule, rows, all, older, recent};
}

// ---------------------------------------------------------------- 9 Monte Carlo
export function monteCarlo(days, plan, ctx, costR, onProgress, rule) {
  const P = PROFILE[ctx.market], today = days[days.length - 1];
  // the session being planned is never in its own model: today's live session is left out; when the
  // market is closed the plan is for the next session, so every completed session may be used
  const next = plan.mode === 'next', past = pastOf(days, plan.mode);
  const pool = past.filter(d => d.b.length >= P.full - 1);
  const entryDay = next ? (ctx.status?.nextKey || 'next session') : today.d;
  const lookahead = {poolFrom: pool[0]?.d, poolTo: pool[pool.length - 1]?.d, entryDay, next, ok: pool.every(d => next ? d.d <= today.d : d.d < today.d)};
  if (pool.length < 15) return {status: 'failed', reason: 'few', sessions: pool.length, lookahead};
  const by = poolRatios(pool, P.full);
  const minutes = []; for (let m = plan.entryMin; m + 5 <= plan.until; m += 5) minutes.push(m);
  if (minutes.length < 3) return {status: 'failed', reason: 'late', sessions: pool.length, lookahead};
  const cand = candidates(by, minutes);
  const n = +ctx.settings.n || 20000, seed = +ctx.settings.seed || 19, method = ctx.settings.method === 'iid' ? 'iid' : 'block';
  const fractional = ctx.market === 'crypto', product = 'intraday';
  const tick = tickFor(ctx.market, plan.entry, ctx.tick), liq = {avg5mValue: avg5mValue(past)};
  const qtyFor = stop => { const q = sizePosition({entry: plan.entry, stop, rules: ctx.rules, cash: ctx.cash ?? Infinity, fractional}).qty; return q > 0 ? q : (fractional ? 0.000001 : 1); };
  const qty = qtyFor(plan.stop);
  // sensitivity grid: other stops and targets on the same simulated paths, each sized and priced after costs
  const pcts = ctx.market === 'crypto' ? [0.5, 1, 1.5, 2, 3] : [0.5, 0.75, 1, 1.5, 2];
  const stops = [...(plan.rule === 'or_mid' || plan.rule === 'or_low' ? [{label: plan.rule === 'or_mid' ? 'OR mid' : 'OR low', stop: plan.stop}] : []), ...pcts.map(p => ({label: p + '%', stop: plan.entry * (1 - p / 100)}))];
  const grid = []; for (const s of stops) for (const tR of [1, 1.5, 2, 3]) { const risk = plan.entry - s.stop; grid.push({label: s.label, stop: s.stop, tR, target: plan.entry + tR * risk, qty: qtyFor(s.stop)}); }
  const t0 = performance.now();
  const table = method === 'block' ? sessionTable(pool, P.full, minutes) : null;
  const sim = replayNet({cand, table, method, market: ctx.market, qty, entry: plan.entry, stop: plan.stop, target: plan.target, liq, tick, product,
    n, nMax: Math.max(n, +ctx.settings.nMax || 100000), seed, grid, gridN: Math.min(10000, n), onProgress});
  const ms = performance.now() - t0;
  // the 2.0 Time Machine on the same plan, for comparison: bars drawn one by one, exits at exactly the stop or target, before costs
  const old = replay({cand, entry: plan.entry, stop: plan.stop, target: plan.target, n: 10000, seed, costR, fanCap: 0, sampleK: 0, checkpoints: 2});
  const econ = planEconomics(ctx.market, qty, plan.entry, plan.stop, plan.target, liq, tick, product);
  const oos = outOfSample(past, P.full, rule, {seed});
  const v = verdict(sim.tf, sim.sf, sim.tR, sim.costR);
  const minutesFan = sim.fan.idx.map(i => minutes[i] + 5);
  // ev (gross) is kept for pages that show "before costs" next to "after costs"
  return {status: sim.evNet < 0 ? 'warning' : 'done', ...sim, ev: sim.evGross, grid: sim.grid, verdict: v, sessions: pool.length, minutes: minutesFan, lookahead, oos, ms,
    poolRows: cand.reduce((a, c) => a + c.length / 4, 0), qty, tick, liq, econ, calc: CALC_VERSION,
    baseline: old ? {method: 'iid (2.0)', tf: old.tf, sf: old.sf, nei: old.nei, ev: old.ev, evMinusCost: old.ev - costR, n: old.n} : null};
}
/** Average traded value of a 5-minute bar over the last 20 sessions (point in time: past sessions only). */
export function avg5mValue(past) {
  let tot = 0, k = 0;
  for (const d of past.slice(-20)) if (d.v) for (let i = 0; i < d.b.length; i++) if (d.v[i]) { tot += d.v[i] * d.b[i][3]; k++; }
  return k ? tot / k : 0;
}

// ---------------------------------------------------------------- 10 size and risk
export function sizeAndRisk(plan, ent, ctx) {
  const fractional = ctx.market === 'crypto';
  const sz = sizePosition({entry: plan.entry, stop: plan.stop, rules: ctx.rules, cash: ctx.cash ?? Infinity, fractional});
  const product = ctx.market === 'india' ? 'intraday' : 'spot';
  const rc = riskChecks({market: ctx.market, entry: plan.entry, stop: plan.stop, target: plan.target, qty: sz.qty, rules: ctx.rules, entryMin: plan.entryMin, today: ctx.today || {}, cash: ctx.cash ?? Infinity, product, sym: ctx.sym});
  const costStop = roundTripCosts(ctx.market, product, sz.qty, plan.entry, plan.stop), costTarget = roundTripCosts(ctx.market, product, sz.qty, plan.entry, plan.target);
  const lossNet = sz.qty * plan.risk + costStop, gainNet = sz.qty * (plan.target - plan.entry) - costTarget;
  return {status: rc.pass ? (rc.checks.some(c => !c.ok) ? 'warning' : 'done') : 'failed', ...sz, product, checks: rc.checks, pass: rc.pass,
    costStop, costTarget, lossNet, gainNet, rrNet: lossNet > 0 ? gainNet / lossNet : null, buyCosts: fillCosts({market: ctx.market, product, side: 'buy', qty: sz.qty, price: plan.entry})};
}
/** Round-trip costs in R for one unit-size plan, used before the size is known. */
export function costRFor(market, plan, rules, cash) {
  const sz = sizePosition({entry: plan.entry, stop: plan.stop, rules, cash, fractional: market === 'crypto'});
  const q = sz.qty || 1;
  return roundTripCosts(market, market === 'india' ? 'intraday' : 'spot', q, plan.entry, plan.entry) / (q * plan.risk);
}

// ---------------------------------------------------------------- 11 summary and the research state
export function summarize(all, ctx) {
  const {data, chart, volume, news, trend, entry, exit, history, mc, risk} = all;
  const reasonsFor = [], reasonsAgainst = [], invalid = [];
  let state;
  if (!data.enough || data.status === 'failed') state = 'insufficient';
  else if (mc && mc.status === 'failed') state = 'insufficient';
  else if (entry.mode === 'noToday') state = 'insufficient';
  else if (ctx.market === 'india' && entry.mode === 'next') state = 'closed';
  else if (risk && !risk.pass) state = 'failed';
  else if (entry.mode === 'waiting' || entry.mode === 'wait') state = 'waiting';
  else if (entry.mode === 'expired') state = 'failed';
  else state = null;
  // evidence for and against
  if (entry.mode === 'triggered') reasonsFor.push({k: 'triggered', p: {at: entry.trigMin, px: entry.trigPx}});
  if (entry.rebased) reasonsAgainst.push({k: 'rebased', p: {ago: entry.agoMin, pct: entry.movedPct}});
  if (trend && !trend.missing && trend.trend >= 2) reasonsFor.push({k: 'trendUp', p: {n: trend.trend}});
  if (trend && !trend.missing && trend.trend <= 1) reasonsAgainst.push({k: 'trendWeak', p: {n: trend.trend}});
  if (volume?.ratio >= 1.5) reasonsFor.push({k: 'volumeHigh', p: {x: volume.ratio}});
  if (volume?.tier === 'low') reasonsAgainst.push({k: 'thin', p: {}});
  if (mc && mc.evNet > 0) reasonsFor.push({k: 'simPositive', p: {ev: mc.evNet}}); else if (mc) reasonsAgainst.push({k: 'simNegative', p: {ev: mc.evNet}});
  if (history?.all.fired >= 8) (history.all.avgRNet > 0 ? reasonsFor : reasonsAgainst).push({k: history.all.avgRNet > 0 ? 'histPositive' : 'histNegative', p: {n: history.all.fired, r: history.all.avgRNet}});
  if (history && history.all.fired < 8) reasonsAgainst.push({k: 'histFew', p: {n: history.all.fired}});
  if (mc?.oos?.tested >= 3 && mc.oos.gotTarget + 0.15 < mc.oos.expTarget) reasonsAgainst.push({k: 'oosWorse', p: {exp: mc.oos.expTarget, got: mc.oos.gotTarget}});
  if (news?.count && news.tone > 0) reasonsFor.push({k: 'newsPos', p: {n: news.count}});
  if (news?.count && news.tone < 0) reasonsAgainst.push({k: 'newsNeg', p: {n: news.count}});
  if (!news?.count) reasonsAgainst.push({k: 'newsNone', p: {}});
  for (const f of trend?.flags || []) reasonsAgainst.push({k: 'flag_' + f, p: {rsi: trend.rsi, atr: trend.atr_pct}});
  for (const f of exit?.flags || []) reasonsAgainst.push({k: 'exit_' + f, p: {}});
  if (data.status === 'warning') reasonsAgainst.push({k: 'dataWarn', p: {}});
  if (entry.mode === 'triggered' && !entry.rebased && entry.movedPct > 0.5) reasonsAgainst.push({k: 'moved', p: {pct: entry.movedPct}});
  invalid.push({k: 'stopBreak', p: {stop: exit?.stop}});
  if (ctx.market === 'india') invalid.push({k: 'flatBy', p: {t: ctx.rules.flat_by}});
  if (entry.OR && (entry.mode === 'triggered' || entry.mode === 'waiting')) invalid.push({k: 'backInRange', p: {lvl: entry.OR.hi}});
  if (news) invalid.push({k: 'newsShock', p: {}});
  const elevated = (mc && mc.evNet <= 0) || (history && history.all.fired >= 8 && history.all.avgRNet <= 0) || (trend?.flags || []).some(f => f === 'volatile' || f === 'overbought' || f === 'downtrend')
    || volume?.tier === 'low' || (exit?.flags || []).includes('tight') || (news?.tone ?? 0) < 0 || data.stale || (entry.movedPct > 0.5) || entry.rebased;
  if (!state) state = elevated ? 'elevated' : 'met';
  return {state, reasonsFor, reasonsAgainst, invalid, window: {from: entry.winA, to: entry.winB, flat: exit?.until, tz: PROFILE[ctx.market].tz}, status: state === 'met' ? 'done' : state === 'failed' || state === 'insufficient' ? 'failed' : 'warning'};
}
export const r2 = v => round(v, 2);
