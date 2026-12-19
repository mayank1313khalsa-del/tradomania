// Runs the eleven analysis steps off the main thread and reports each one the moment it
// finishes, with how long it took. The page animates these real events; nothing here is staged.
//  run    {ctx}  all eleven steps from fresh data
//  resim  {ctx}  steps 7 to 11 again on the same data, with the user's new stop, target or rules
//  continue / pace: in guided pace the worker waits after each step until the page says go,
//                   so a step really starts when the page shows it starting.
import * as A from '../core/analysis.js';

const post = (type, data) => self.postMessage({type, ...data});
let run = 0, gate = null, paced = false, cache = null;
const waitContinue = id => new Promise(res => { gate = {id, res}; });
const release = () => { if (gate) { const g = gate; gate = null; g.res(); } };

self.onmessage = async ({data: msg}) => {
  if (msg.type === 'continue') { if (gate && gate.id === msg.id) release(); return; }
  if (msg.type === 'pace') { paced = !!msg.paced; if (!paced) release(); return; }
  if (msg.type === 'cancel') { run++; release(); return; }
  if (msg.type !== 'run' && msg.type !== 'resim') return;
  release();                       // an older run waiting at a gate wakes up, sees it was superseded, and stops
  const id = ++run, ctx = msg.ctx;
  paced = !!ctx.paced;
  const live = () => id === run;
  const T = {};
  const step = async (name, fn) => {
    if (!live()) throw new Error('superseded');
    post('step', {id, name, status: 'running', t: Date.now()});
    const t0 = performance.now();
    let r;
    try { r = await fn(); }
    catch (e) { T[name] = performance.now() - t0; post('step', {id, name, status: 'failed', ms: T[name], error: String(e.message || e), t: Date.now()}); throw e; }
    T[name] = performance.now() - t0;
    if (!live()) throw new Error('superseded');
    post('step', {id, name, status: r?.status || 'done', ms: T[name], data: r, t: Date.now()});
    if (paced && name !== 'summary') { await waitContinue(id); if (!live()) throw new Error('superseded'); }
    return r;
  };
  try {
    let out;
    if (msg.type === 'run') {
      out = {};
      out.data = await step('data', async () => {
        let bars = null, err = null;
        if (ctx.market === 'crypto') {
          try { bars = await binanceDays(ctx.sym, 30, p => post('progress', {id, name: 'data', done: p.request, total: p.total, live: p.bars})); }
          catch (e) { err = String(e.message || e); }
        }
        if (!bars) {
          const r = await fetch(ctx.base + 'data/bars/' + encodeURIComponent(ctx.sym.replace(/&/g, '_')) + '.json?v=' + ctx.builtAt);
          if (!r.ok) throw new Error('No price history for ' + ctx.sym + ' (HTTP ' + r.status + ')');
          bars = await r.json();
          // the engine saves Binance USDT bars for crypto (3.0), or Yahoo USD bars when Binance failed it; keep its own label
          const own = String(bars.src || ''), fromBinance = /binance/i.test(own);
          bars.src = ctx.market === 'crypto'
            ? (fromBinance ? `Binance spot ${ctx.sym}USDT 5-minute bars, saved by the engine run of ${ctx.builtIst || 'the latest snapshot'} (a live request from this browser failed: ${err})`
              : `Yahoo Finance ${ctx.sym}-USD 5-minute bars via the engine (Binance was unavailable: ${err})`)
            : `Yahoo Finance ${ctx.sym}.NS 5-minute bars, saved by the engine run of ${ctx.builtIst || 'the latest snapshot'}`;
          bars.cur = ctx.market === 'crypto' ? (fromBinance ? 'USDT' : 'USD') : 'INR';
          post('progress', {id, name: 'data', done: 1, total: 1, live: bars.days.reduce((a, d) => a + d.b.length, 0)});
        }
        bars.retrievedAt = Date.now();
        out.bars = bars;
        const v = A.verifyData(bars, ctx);
        v.retrievedAt = bars.retrievedAt; v.builtAt = ctx.builtAt;
        return v;
      });
      out.days = A.cleanDays(out.bars);
      post('bars', {id, today: out.days[out.days.length - 1] || null, cur: out.bars.cur, tz: ctx.market === 'crypto' ? 'UTC' : 'IST'});
      if (!out.data.enough) {
        for (const s of A.STEPS.slice(1)) post('step', {id, name: s, status: 'skipped'});
        out.entry = {mode: 'none'}; out.summary = A.summarize(out, ctx);
        cache = {out, ctx}; post('done', {id, result: finalize(out, ctx, T)}); return;
      }
      out.chart = await step('chart', () => A.chartAnalysis(out.days, ctx));
      out.volume = await step('volume', () => A.volumeAnalysis(out.days, ctx));
      out.news = await step('news', () => A.newsCheck(ctx.news, ctx));
      out.trend = await step('trend', () => A.trendCheck(ctx.analyst, out.chart, ctx));
      out.entry = await step('entry', () => A.entryCheck(out.days, out.chart, ctx));
    } else {
      if (!cache || !cache.out.chart) throw new Error('Run the analysis first.');
      out = {...cache.out};
      for (const k of ['exit', 'history', 'mc', 'risk', 'summary']) delete out[k];
    }
    out.exit = await step('exit', () => A.exitPlan(out.days, out.chart, out.entry, ctx));
    out.costR = A.costRFor(ctx.market, out.exit, ctx.rules, ctx.cash);
    out.history = await step('history', () => A.historyCompare(out.days, out.exit, out.entry, ctx, out.costR));
    out.mc = await step('montecarlo', () => A.monteCarlo(out.days, out.exit, ctx, out.costR, (d, n) => post('progress', {id, name: 'montecarlo', done: d, total: n, live: d}), out.history.rule));
    out.risk = await step('risk', () => A.sizeAndRisk(out.exit, out.entry, ctx));
    out.summary = await step('summary', () => A.summarize(out, ctx));
    cache = {out, ctx};
    post('done', {id, result: finalize(out, ctx, T), resim: msg.type === 'resim'});
  } catch (e) {
    if (String(e.message) !== 'superseded') post('error', {id, error: String(e.message || e)});
  }
};
function finalize(out, ctx, T) {
  return {sym: ctx.sym, market: ctx.market, at: Date.now(), timings: T, totalMs: Object.values(T).reduce((a, b) => a + b, 0),
    data: out.data, chart: out.chart, volume: out.volume, news: out.news, trend: out.trend, entry: out.entry, exit: out.exit, history: out.history,
    mc: out.mc, risk: out.risk, summary: out.summary, costR: out.costR, today: out.days?.[out.days.length - 1] || null, cur: out.bars?.cur, src: out.bars?.src,
    settings: ctx.settings, rules: ctx.rules};
}

// Binance klines inside the worker (the same request as core/data.js, without the page's state)
async function binanceDays(sym, days, onProgress) {
  const REST = 'https://data-api.binance.vision/api/v3/', end = Date.now(), out = [];
  let from = end - days * 864e5, n = 0; const total = Math.ceil(days * 288 / 1000);
  while (from < end) {
    const r = await fetch(`${REST}klines?symbol=${sym.toUpperCase()}USDT&interval=5m&limit=1000&startTime=${from}`);
    if (!r.ok) throw new Error('Binance HTTP ' + r.status);
    const k = await r.json(); if (!k.length) break;
    out.push(...k); n++; onProgress({request: n, total, bars: out.length});
    from = k[k.length - 1][0] + 300000; if (k.length < 1000) break;
  }
  const by = new Map();
  for (const c of out) {
    if (c[6] > end) continue;   // the candle still forming is left out
    const t = new Date(c[0]), key = t.toISOString().slice(0, 10), m = t.getUTCHours() * 60 + t.getUTCMinutes();
    if (!by.has(key)) by.set(key, {d: key, t: [], b: [], v: []});
    const d = by.get(key); d.t.push(m); d.b.push([+c[1], +c[2], +c[3], +c[4]]); d.v.push(+c[5]);
  }
  return {sym, tz: 'UTC', cur: 'USDT', src: `Binance spot ${sym.toUpperCase()}USDT 5-minute candles (data-api.binance.vision)`, days: [...by.values()]};
}
