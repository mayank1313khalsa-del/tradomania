// The Time Machine, in the browser. Same method as scripts/strategies.py time_machine:
// rebuild the rest of the session many times from the stock's own past 5-minute bars, then check
// stop first / target first / neither, and price every exit after costs (docs/engine/CALC_SPEC.md).
//   replayNet  3.0: block bootstrap (runs of bars copied from one past session, so a quiet or a
//              wild afternoon stays quiet or wild), fills and costs from quant.js, net R, expected
//              shortfall, and more paths until the standard error is small enough.
//   replay     2.0: every bar drawn on its own from bars within 10 minutes of its time of day,
//              exits at exactly the stop or target, before costs. Kept as the comparison baseline.
// Also: an out-of-sample calibration check, a sensitivity grid, and every past session one by one.
import {rng32, quantile} from './util.js';
import {marketFill, costOf, distStats} from './quant.js';

/** Ratios [o,h,l,c] / previous close, by minute of day, from full sessions only. */
export function poolRatios(days, full) {
  const by = new Map();
  for (const d of days) {
    if (d.b.length < full - 1) continue;
    for (let i = 1; i < d.b.length; i++) {
      const pc = d.b[i - 1][3]; if (!(pc > 0)) continue;
      const b = d.b[i], k = d.t[i];
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(b[0] / pc, b[1] / pc, b[2] / pc, b[3] / pc);
    }
  }
  const out = new Map(); for (const [k, v] of by) out.set(k, Float64Array.from(v));
  return out;
}
/** For each future 5-minute step, the pooled rows within ±10 minutes of that time of day. */
export function candidates(by, minutes) {
  return minutes.map(m => {
    const parts = []; for (let k = m - 10; k <= m + 10; k += 5) if (by.has(k)) parts.push(by.get(k));
    const n = parts.reduce((a, p) => a + p.length, 0), out = new Float64Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }).filter(c => c.length);
}

/** For the block bootstrap: bar ratios [o,h,l,c] / previous close of every complete past session at
    each minute in `minutes` (NaN where that session has no bar there). */
export function sessionTable(days, full, minutes) {
  const col = new Map(minutes.map((m, j) => [m, j])), sess = days.filter(d => d.b.length >= full - 1);
  const S = sess.length, K = minutes.length, A = new Float64Array(S * K * 4).fill(NaN);
  sess.forEach((d, s) => {
    for (let i = 1; i < d.b.length; i++) {
      const pc = d.b[i - 1][3], j = col.get(d.t[i]);
      if (j == null || !(pc > 0) || d.t[i] - d.t[i - 1] !== 5) continue;
      const o = (s * K + j) * 4, b = d.b[i];
      A[o] = b[0] / pc; A[o + 1] = b[1] / pc; A[o + 2] = b[2] / pc; A[o + 3] = b[3] / pc;
    }
  });
  return {A, S, K};
}

/** Net-of-cost replays (CALC_SPEC sections 2, 3 and 9). method 'block' (default) or 'iid'.
    cand: per-step pools from candidates() (the iid draws, and the fallback where a session has no
    bar); table: sessionTable() for the same minutes. Paths are added in batches while the standard
    error of the mean net R is above seTarget, up to nMax. grid: optional [{label, stop, target, tR, qty}]
    priced after costs on the first gridN paths. */
export function replayNet({cand, table = null, method = 'block', meanBlock = 6, market, qty, entry, stop, target, liq = {}, tick = null, product = 'intraday',
  n = 20000, nMax = 100000, seTarget = 0.01, seed = 19, onProgress, fanCap = 4000, sampleK = 40, checkpoints = 40, grid = null, gridN = 10000}) {
  const K = cand.length, risk = entry - stop;
  if (!K || !(risk > 0) || !(qty > 0) || !(target > entry)) return null;
  const block = method === 'block' && table && table.S >= 5 && table.K === K;
  const rnd = rng32(seed), jumpP = 1 / meanBlock, A = block ? table.A : null, S = block ? table.S : 0;
  const eFill = marketFill(market, 'buy', qty, entry, liq, tick), eCost = costOf(market, 'buy', qty, eFill, product), riskMoney = qty * risk;
  const sellFill = ref => marketFill(market, 'sell', qty, ref, liq, tick);
  const netOf = x => ((x - eFill) * qty - eCost - costOf(market, 'sell', qty, x, product)) / riskMoney;
  const G = grid ? grid.map(g => { const ef = marketFill(market, 'buy', g.qty, entry, liq, tick); return {...g, ef, ec: costOf(market, 'buy', g.qty, ef, product), rm: g.qty * (entry - g.stop), sum: 0, sq: 0, tf: 0, sf: 0, n: 0}; }) : null;
  const ck = []; const nck = Math.min(K, checkpoints); for (let i = 0; i < nck; i++) ck.push(Math.round(i * (K - 1) / Math.max(1, nck - 1)));
  const fanN = Math.min(n, fanCap), fan = ck.map(() => new Float64Array(fanN)), sample = [];
  const RN = new Float64Array(nMax), RG = new Float64Array(nMax), MAE = new Float64Array(nMax);
  let tf = 0, sf = 0, nei = 0, gaps = 0, i = 0, mean = 0, m2 = 0, target_n = n;
  const gs = G ? new Int8Array(G.length) : null, gx = G ? new Float64Array(G.length) : null;
  const chunk = 5000;
  while (i < target_n) {
    let p = entry, s = block ? Math.floor(rnd() * S) : 0, kind = 2, xRef = 0, lastC = entry, gapped = false, lowest = entry;
    const keepPath = i < sampleK ? [] : null, record = i < fanN;
    const doGrid = G && i < gridN; if (doGrid) gs.fill(0);
    let ci = 0;
    for (let j = 0; j < K; j++) {
      let ro, rh, rl, rc;
      let o = -1;
      if (block) { if (j && rnd() < jumpP) s = Math.floor(rnd() * S); o = (s * K + j) * 4; if (A[o] !== A[o]) o = -1; }
      if (o >= 0) { ro = A[o]; rh = A[o + 1]; rl = A[o + 2]; rc = A[o + 3]; }
      else { const c = cand[j], r = Math.floor(rnd() * (c.length / 4)) * 4; ro = c[r]; rh = c[r + 1]; rl = c[r + 2]; rc = c[r + 3]; }
      const O = p * ro, C = p * rc, H = Math.max(p * rh, O, C), L = Math.min(p * rl, O, C);
      if (doGrid) for (let g = 0; g < G.length; g++) if (!gs[g]) { const x = G[g]; if (L <= x.stop) { gs[g] = -1; gx[g] = Math.min(x.stop, O); } else if (H >= x.target) { gs[g] = 1; gx[g] = Math.max(x.target, O); } }
      if (kind === 2 && xRef === 0) { if (L < lowest) lowest = L; if (L <= stop) { kind = 0; xRef = Math.min(stop, O); gapped = O < stop; } else if (H >= target) { kind = 1; xRef = Math.max(target, O); } }
      p = C; lastC = C;
      if (ci < ck.length && ck[ci] === j) { if (record) fan[ci][i] = p; if (keepPath) keepPath.push(p); ci++; }
      if (xRef && !doGrid && !record && !keepPath) break;   // nothing else to record for this path
    }
    const x = kind === 0 ? sellFill(xRef) : kind === 1 ? xRef : sellFill(lastC);
    const rn = netOf(x), rg = (x - eFill) * qty / riskMoney;
    RN[i] = rn; RG[i] = rg; MAE[i] = Math.max(0, (entry - Math.max(lowest, stop)) / risk);
    if (kind === 0) { sf++; if (gapped) gaps++; } else if (kind === 1) tf++; else nei++;
    if (doGrid) for (let g = 0; g < G.length; g++) {
      const z = G[g]; let xf;
      if (gs[g] === -1) { xf = marketFill(market, 'sell', z.qty, gx[g], liq, tick); z.sf++; } else if (gs[g] === 1) { xf = gx[g]; z.tf++; } else xf = marketFill(market, 'sell', z.qty, lastC, liq, tick);
      const v = ((xf - z.ef) * z.qty - z.ec - costOf(market, 'sell', z.qty, xf, product)) / z.rm; z.sum += v; z.n++;
    }
    if (keepPath) sample.push(keepPath);
    i++;
    const d = rn - mean; mean += d / i; m2 += d * (rn - mean);
    if (i % chunk === 0 || i === target_n) {
      if (onProgress) onProgress(i, target_n);
      if (i === target_n && i < nMax) {
        const se = Math.sqrt(m2 / (i - 1) / i);
        if (se > seTarget) target_n = Math.min(nMax, Math.max(i + chunk, Math.ceil((se / seTarget) ** 2 * i)));
      }
    }
  }
  const N = i, rnA = RN.subarray(0, N), rgA = RG.subarray(0, N), maeS = Float64Array.from(MAE.subarray(0, N)).sort();
  const st = distStats(Array.from(rnA));
  let gsum = 0; for (let k = 0; k < N; k++) gsum += rgA[k];
  let pos = 0; for (let k = 0; k < N; k++) if (rnA[k] > 0) pos++;
  const tenth = []; const bs = Math.floor(N / 10); if (bs >= 2) for (let b = 0; b < 10; b++) { let a = 0; for (let k = b * bs; k < (b + 1) * bs; k++) a += rnA[k]; tenth.push(a / bs); }
  const tm = tenth.length ? tenth.reduce((a, b) => a + b, 0) / tenth.length : 0;
  const tR = (target - entry) / risk, lo = -1.6, hi = Math.max(tR + 0.5, 1.5), bins = 24, counts = new Array(bins).fill(0);
  for (let k = 0; k < N; k++) { const v = rnA[k]; counts[Math.min(bins - 1, Math.max(0, Math.floor((Math.min(Math.max(v, lo), hi - 1e-9) - lo) / (hi - lo) * bins)))]++; }
  const pct = q => ck.map((_, k) => quantile(Float64Array.from(fan[k].subarray(0, fanN)).sort(), q));
  return {
    method: block ? 'block' : 'iid', meanBlock: block ? meanBlock : null, sessions: block ? S : null, n: N, seed, steps: K, tR,
    tf: tf / N, sf: sf / N, nei: nei / N, evNet: st.mean, evGross: gsum / N, median: st.median, pLoss: st.pLoss, pNetPos: pos / N, es: st.es,
    q05: st.q05, q25: st.q25, q75: st.q75, q95: st.q95, p10: quantile(Float64Array.from(rnA).sort(), 0.1), p90: quantile(Float64Array.from(rnA).sort(), 0.9),
    maeMedian: quantile(maeS, 0.5), mae90: quantile(maeS, 0.9), mcSe: st.mcSe, seTarget, converged: st.mcSe <= seTarget, batchSpread: tenth.length > 1 ? Math.sqrt(tenth.reduce((a, b) => a + (b - tm) ** 2, 0) / (tenth.length - 1)) : null,
    gapShare: gaps / N, costR: (eCost + costOf(market, 'sell', qty, sellFill(entry), product) + (eFill - sellFill(entry)) * qty) / riskMoney,
    hist: {counts, edges: Array.from({length: bins + 1}, (_, k) => lo + (hi - lo) * k / bins), total: N},
    fan: {idx: ck, p5: pct(.05), p25: pct(.25), p50: pct(.5), p75: pct(.75), p95: pct(.95), paths: sample},
    grid: G ? G.map(z => ({label: z.label, stop: z.stop, target: z.target, tR: z.tR, tf: z.tf / z.n, sf: z.sf / z.n, evNet: z.sum / z.n, n: z.n})) : null
  };
}

/** Monte Carlo replays. Returns outcome shares, R distribution, fan percentiles, sample paths,
    drawdown inside the trade and a sensitivity grid. onProgress(done, total) fires as it runs. */
export function replay({cand, entry, stop, target, n = 10000, seed = 19, costR = 0, grid = null, onProgress, fanCap = 4000, sampleK = 40, checkpoints = 40}) {
  const rnd = rng32(seed), steps = cand.length, risk = entry - stop, tR = (target - entry) / risk;
  if (!steps || !(risk > 0)) return null;
  const R = new Float64Array(n), mae = new Float64Array(n);
  let tf = 0, sf = 0, nei = 0, green = 0;
  const ck = []; for (let i = 0; i < Math.min(steps, checkpoints); i++) ck.push(Math.round(i * (steps - 1) / Math.max(1, Math.min(steps, checkpoints) - 1)));
  const fanN = Math.min(n, fanCap), fan = ck.map(() => new Float64Array(fanN)), sample = [];
  const G = grid ? grid.map(g => ({...g, sum: 0, tf: 0, sf: 0})) : null;
  const chunk = Math.max(1000, Math.floor(n / 20));
  for (let i = 0; i < n; i++) {
    let p = entry, out = 0, lowest = entry, ci = 0;
    const keepPath = i < sampleK ? [] : null;
    const gs = G ? G.map(() => 0) : null;   // 0 open, 1 target, -1 stop
    for (let j = 0; j < steps; j++) {
      const c = cand[j], r = Math.floor(rnd() * (c.length / 4)) * 4;
      const hi = p * c[r + 1], lo = p * c[r + 2];
      if (G) for (let g = 0; g < G.length; g++) if (!gs[g]) { if (lo <= G[g].stop) gs[g] = -1; else if (hi >= G[g].target) gs[g] = 1; }
      if (!out) { if (lo < lowest) lowest = lo; if (lo <= stop) out = -1; else if (hi >= target) out = 1; }
      p = p * c[r + 3];
      if (ci < ck.length && ck[ci] === j) { if (i < fanN) fan[ci][i] = p; if (keepPath) keepPath.push(p); ci++; }
      if (out && !G && i >= fanN && !keepPath) break;   // nothing else to record for this path
    }
    if (out === -1) { sf++; R[i] = -1; } else if (out === 1) { tf++; R[i] = tR; green++; } else { nei++; R[i] = (p - entry) / risk; if (p > entry) green++; }
    mae[i] = Math.max(0, (entry - Math.max(lowest, stop)) / risk);
    if (keepPath) sample.push(keepPath);
    if (G) for (let g = 0; g < G.length; g++) { const x = G[g]; if (gs[g] === 1) { x.tf++; x.sum += x.tR; } else if (gs[g] === -1) { x.sf++; x.sum -= 1; } else x.sum += (p - x.entry) / (x.entry - x.stop); }
    if (onProgress && (i + 1) % chunk === 0) onProgress(i + 1, n);
  }
  const ev = R.reduce((a, b) => a + b, 0) / n;
  const sorted = Float64Array.from(R).sort(), maeS = Float64Array.from(mae).sort();
  const lo = -1.5, hi = Math.max(tR + 0.5, 1.5), bins = 24, counts = new Array(bins).fill(0);
  for (const v of R) counts[Math.min(bins - 1, Math.max(0, Math.floor((Math.min(Math.max(v, lo), hi - 1e-9) - lo) / (hi - lo) * bins)))]++;
  const pct = q => ck.map((_, k) => { const a = Float64Array.from(fan[k].subarray(0, fanN)).sort(); return quantile(a, q); });
  return {
    n, seed, steps, tR, tf: tf / n, sf: sf / n, nei: nei / n, green: green / n, ev, evNet: ev - costR, costR,
    median: quantile(sorted, 0.5), p10: quantile(sorted, 0.1), p90: quantile(sorted, 0.9),
    maeMedian: quantile(maeS, 0.5), mae90: quantile(maeS, 0.9),
    hist: {counts, edges: Array.from({length: bins + 1}, (_, i) => lo + (hi - lo) * i / bins), total: n},
    fan: {idx: ck, p5: pct(.05), p25: pct(.25), p50: pct(.5), p75: pct(.75), p95: pct(.95), paths: sample},
    grid: G ? G.map(x => ({label: x.label, stop: x.stop, target: x.target, tR: x.tR, tf: x.tf / n, sf: x.sf / n, ev: x.sum / n, evNet: x.sum / n - (x.costR || 0)})) : null
  };
}

/** Verdict on the share of decided replays that hit the target first, against the share needed to
    break even. costR (round-trip costs in R) raises that bar; with costR 0 it matches the skill. */
export function verdict(tf, sf, tR, costR = 0) {
  const side = tf + sf;
  if (side <= 0) return {key: 'tooFew'};
  const share = tf / side * 100, be = 100 / (1 + tR), beNet = Math.min(100, 100 * (1 + costR) / (1 + tR)), a = share - beNet;
  if (Math.abs(a) < 5) return {key: tR === 1 && costR < 0.02 ? 'coinFlip' : 'breakEven', share, be, beNet};
  return {key: (Math.abs(a) < 15 ? 'leans' : 'strongly') + (a > 0 ? 'Target' : 'Stop'), share, be, beNet};
}

/** The same rule on every past session, one by one. rule: {mode:'orb'|'time', stopKind, stopPct, tR, start, orMin, until, winA, winB, atMin} */
export function pastSessions(days, full, rule) {
  const rows = [];
  for (const d of days) {
    if (d.b.length < full - 1) continue;
    const {b, t} = d;
    const orb = b.filter((_, i) => t[i] < rule.start + rule.orMin);
    if (!orb.length) continue;
    const hi = Math.max(...orb.map(x => x[1])), lo = Math.min(...orb.map(x => x[2]));
    let ei = -1;
    if (rule.mode === 'orb') { for (let i = 0; i < b.length; i++) { const end = t[i] + 5; if (t[i] < rule.start + rule.orMin || end > rule.winB) continue; if (end >= rule.winA && b[i][3] > hi) { ei = i; break; } } }
    else for (let i = 0; i < b.length; i++) if (t[i] + 5 >= rule.atMin) { ei = i; break; }
    if (ei < 0) { rows.push({d: d.d, fired: false}); continue; }
    const e = b[ei][3];
    const s = rule.stopKind === 'or_mid' ? (hi + lo) / 2 : rule.stopKind === 'or_low' ? lo : e * (1 - rule.stopPct / 100);
    if (!(e - s > 0)) { rows.push({d: d.d, fired: false, why: 'stopNotBelow'}); continue; }
    const tg = e + rule.tR * (e - s);
    let out = 0, last = e, exitMin = null;
    for (let j = ei + 1; j < b.length; j++) {
      if (t[j] + 5 > rule.until) break;
      last = b[j][3];
      if (b[j][2] <= s) { out = -1; exitMin = t[j] + 5; break; }
      if (b[j][1] >= tg) { out = 1; exitMin = t[j] + 5; break; }
    }
    const R = out === 1 ? rule.tR : out === -1 ? -1 : (last - e) / (e - s);
    rows.push({d: d.d, fired: true, entryMin: t[ei] + 5, entry: e, stop: s, target: tg, out: out === 1 ? 't' : out === -1 ? 's' : 'n', R, exitMin});
  }
  return rows;
}
export function summarizeSessions(rows, costR = 0) {
  const f = rows.filter(r => r.fired);
  const t = f.filter(r => r.out === 't').length, s = f.filter(r => r.out === 's').length, n = f.length - t - s;
  const sumR = f.reduce((a, r) => a + r.R, 0);
  return {sessions: rows.length, fired: f.length, t, s, n, avgR: f.length ? sumR / f.length : null, avgRNet: f.length ? sumR / f.length - costR : null};
}

/** Out-of-sample calibration: build the model from the older two-thirds of sessions, then
    for each recent session where the rule fired, ask the model for that day's own plan and
    compare what it expected with what happened. */
export function outOfSample(days, full, rule, {seed = 19, n = 2000} = {}) {
  const usable = days.filter(d => d.b.length >= full - 1);
  if (usable.length < 21) return null;
  const cut = Math.floor(usable.length * 2 / 3), older = usable.slice(0, cut), recent = usable.slice(cut);
  const by = poolRatios(older, full);
  const rows = pastSessions(recent, full, rule).filter(r => r.fired);
  let expT = 0, expS = 0, k = 0, gotT = 0, gotS = 0;
  for (const r of rows) {
    const minutes = []; for (let m = r.entryMin; m + 5 <= rule.until; m += 5) minutes.push(m);
    const cand = candidates(by, minutes); if (!cand.length) continue;
    const sim = replay({cand, entry: r.entry, stop: r.stop, target: r.target, n, seed: seed + k, fanCap: 0, sampleK: 0, checkpoints: 2});
    if (!sim) continue;
    expT += sim.tf; expS += sim.sf; k++;
    if (r.out === 't') gotT++; else if (r.out === 's') gotS++;
  }
  if (!k) return {trainFrom: older[0].d, trainTo: older[older.length - 1].d, testFrom: recent[0].d, testTo: recent[recent.length - 1].d, tested: 0};
  return {trainFrom: older[0].d, trainTo: older[older.length - 1].d, testFrom: recent[0].d, testTo: recent[recent.length - 1].d,
    tested: k, expTarget: expT / k, expStop: expS / k, gotTarget: gotT / k, gotStop: gotS / k};
}
