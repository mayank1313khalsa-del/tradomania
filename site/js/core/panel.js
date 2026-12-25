// The monthly panel (data/history-<market>.json) and the rule simulator. This is scripts/panel.py in the
// browser, line for line: webtests/suites/studio.js checks that both give the same months. No page code here.
export const LOOK = {m12: [12, 1], m6: [6, 1], m3: [3, 1], m1: [1, 0]};
export const VOTES = ['m12', 'm6', 'm3', 'dip', 'calm', 'high'];

export function change(row, t, look) {
  const [a, b] = LOOK[look];
  if (t - a < 0) return null;
  const x = row.c[t - a], y = row.c[t - b];
  return x && y ? y / x - 1 : null;
}
export function eligible(P, t) {
  const out = [];
  P.syms.forEach((r, i) => { if (r.vol[t] != null && r.o[t] && Object.keys(LOOK).every(k => change(r, t, k) != null)) out.push(i); });
  return out;
}
const value = (row, t, v) => v === 'dip' ? -change(row, t, 'm1') : v === 'calm' ? -row.vol[t] : v === 'high' ? row.hi[t] : change(row, t, v);
export function scores(P, t, ids, votes) {
  const tot = new Map(ids.map(i => [i, 0])), n = Math.max(1, ids.length - 1);
  for (const v of votes) {
    const vals = new Map(ids.map(i => [i, value(P.syms[i], t, v)]));
    [...ids].sort((a, b) => vals.get(a) - vals.get(b) || a - b).forEach((i, k) => tot.set(i, tot.get(i) + k / n));
  }
  for (const i of ids) tot.set(i, tot.get(i) / votes.length);
  return tot;
}
/** Map of {i: weight} at decision t; weights add to at most 1 and the rest is cash. */
export function pick(P, t, rule, held = [], order = null) {
  if (rule.regime && !P.index.up[t]) return new Map();
  const ids = eligible(P, t);
  if (!ids.length) return new Map();
  if (!order) { const sc = scores(P, t, ids, rule.votes); order = [...ids].sort((a, b) => sc.get(b) - sc.get(a) || a - b); }
  else { const s = new Set(ids); order = order.filter(i => s.has(i)); }
  const up = rule.votes.find(v => LOOK[v]) || 'm12';
  const ok = order.filter(i => (!rule.trend || P.syms[i].ab[t]) && (!rule.up || change(P.syms[i], t, up) > 0));
  const n = rule.n, cap = rule.cap || 0, out = [], sec = {};
  const first = rule.keep ? ok.slice(0, 2 * n).filter(i => held.includes(i)) : [];
  for (const i of [...first, ...ok.filter(i => !first.includes(i))]) {
    const s = P.syms[i].sector;
    if (out.length >= n) break;
    if (cap && (sec[s] || 0) >= cap) continue;
    sec[s] = (sec[s] || 0) + 1; out.push(i);
  }
  if (!out.length) return new Map();
  if (rule.size === 'calm') {
    const inv = out.map(i => 1 / Math.max(.05, P.syms[i].vol[t])), tot = inv.reduce((a, b) => a + b, 0);
    return new Map(out.map((i, k) => [i, Math.min(2.5 / n, inv[k] / tot * out.length / n)]));
  }
  return new Map(out.map(i => [i, 1 / n]));
}
/** Runs weights(t, held) from decision `first` to `last`. A null answer keeps the holdings as they are. */
export function simulate(P, fee, weights, first, last, capital) {
  let hold = new Map(), cash = capital, eq = capital, turn = 0, paid = 0, px = new Map();
  const months = [], curve = [[P.dates[first], capital]], held = [], asc = (a, b) => a - b;
  for (let t = first; t < last; t++) {
    const w = weights(t, [...hold.keys()]);
    if (w) {
      let c = 0;
      for (const i of [...new Set([...hold.keys(), ...w.keys()])].sort(asc)) {
        const d = (w.get(i) || 0) * eq - (hold.get(i) || 0);
        if (d > 0) c += d * fee.buy; else if (d < 0) c += -d * fee.sell + fee.flat;
        turn += Math.abs(d) / eq;
      }
      const next = new Map([...w.keys()].sort(asc).map(i => [i, w.get(i) * (eq - c)]));
      let sum = 0; for (const v of next.values()) sum += v;
      hold = next; cash = eq - c - sum; paid += c;
      px = new Map([...hold.keys()].map(i => [i, P.syms[i].o[t]]));
    }
    held.push([...hold.keys()].sort((a, b) => hold.get(b) - hold.get(a) || a - b));
    let now = cash;
    for (const [i, v] of hold) { const p = P.syms[i].o[t + 1] || px.get(i), nv = v * p / px.get(i); hold.set(i, nv); px.set(i, p); now += nv; }
    months.push([P.dates[t + 1].slice(0, 7), now / eq - 1]);
    eq = now; curve.push([P.dates[t + 1], eq]);
  }
  return {months, curve, turnover: turn / Math.max(1, months.length) * 12, paid, held};
}
export const runRule = (P, fee, rule, first, last, capital = 1) => simulate(P, fee, (t, held) => (t - first) % (rule.every || 1) === 0 ? pick(P, t, rule, held) : null, first, last, capital);
export const equalWeight = (P, fee, first, last, capital = 1) => simulate(P, fee, t => { const ids = eligible(P, t); return new Map(ids.map(i => [i, 1 / ids.length])); }, first, last, capital);
export function indexHold(P, first, last, capital = 1) {
  const o = P.index.o, months = [], curve = [[P.dates[first], capital]];
  for (let t = first + 1; t <= last; t++) { months.push([P.dates[t].slice(0, 7), o[t] / o[t - 1] - 1]); curve.push([P.dates[t], capital * o[t] / o[first]]); }
  return {months, curve, turnover: 0, paid: 0};
}
export function stats(run) {
  const r = run.months.map(m => m[1]), n = r.length;
  if (n < 6) return {n};
  let eq = 1, peak = 1, dd = 0;
  for (const x of r) { eq *= 1 + x; peak = Math.max(peak, eq); dd = Math.max(dd, 1 - eq / peak); }
  const m = r.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1));
  return {n, total: eq - 1, cagr: eq > 0 ? eq ** (12 / n) - 1 : -1, vol: sd * Math.sqrt(12), sharpe0: sd ? m / sd * Math.sqrt(12) : 0, max_dd: dd,
    worst: Math.min(...r), best: Math.max(...r), win_months: r.filter(x => x > 0).length / n, turnover: run.turnover};
}
/** Stationary bootstrap of the mean monthly lead a - b: {mean, lo, hi, p}. `rnd` returns 0..1. */
export function lead(a, b, rnd, n = 1500, block = 4) {
  const x = a.months.map((m, i) => m[1] - b.months[i][1]), N = x.length, means = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    let i = Math.floor(rnd() * N), tot = 0;
    for (let j = 0; j < N; j++) { tot += x[i]; i = rnd() < 1 / block ? Math.floor(rnd() * N) : (i + 1) % N; }
    means[k] = tot / N;
  }
  means.sort();
  return {mean: x.reduce((p, q) => p + q, 0) / N, lo: means[Math.floor(.05 * n)], hi: means[Math.floor(.95 * n) - 1], p: (1 + means.filter(v => v <= 0).length) / (n + 1)};
}
/** Share of `runs` random portfolios, same filters, sizes and starting money but names in random order, that the
    rule beats. The money matters: flat charges weigh more on a small account. */
export function luck(P, fee, rule, first, last, capital, cagr, rnd, runs = 120) {
  const ids = P.syms.map((_, i) => i); let beat = 0;
  for (let k = 0; k < runs; k++) {
    const r = simulate(P, fee, (t, held) => {
      if ((t - first) % (rule.every || 1)) return null;
      for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
      return pick(P, t, rule, held, [...ids]);
    }, first, last, capital);
    if (stats(r).cagr < cagr) beat++;
  }
  return beat / runs;
}
/** First decision with enough names to rank. */
export const firstMonth = P => { for (let t = 0; t < P.dates.length - 1; t++) if (eligible(P, t).length >= 8) return t; return 0; };

// ---------------------------------------------------------------- plain questions about one name
/** One name bought at decision a and held to b, after the buying cost. null without prices at both ends. */
export function hold(P, sym, a, b, amount) {
  const o = sym === 'INDEX' ? P.index.o : P.syms.find(r => r.sym === sym)?.o;
  if (!o || !o[a] || !o[b] || b <= a) return null;
  let peak = 0, dd = 0; const curve = [];
  for (let t = a; t <= b; t++) { if (!o[t]) continue; peak = Math.max(peak, o[t]); dd = Math.max(dd, 1 - o[t] / peak); curve.push([P.dates[t], amount * o[t] / o[a]]); }
  const end = amount * o[b] / o[a], years = (b - a) / 12;
  return {end, cagr: (o[b] / o[a]) ** (1 / years) - 1, max_dd: dd, years, curve};
}
/** The same amount every month from a to b - 1, valued at b. */
export function sip(P, sym, a, b, monthly) {
  const o = sym === 'INDEX' ? P.index.o : P.syms.find(r => r.sym === sym)?.o;
  if (!o || !o[a] || !o[b] || b <= a) return null;
  let units = 0, put = 0; const curve = [];
  for (let t = a; t <= b; t++) { if (!o[t]) continue; curve.push([P.dates[t], units * o[t], put]); if (t < b) { units += monthly / o[t]; put += monthly; } }
  return {end: units * o[b], put, years: (b - a) / 12, curve};
}
/** Newest price a name has, and the oldest decision index where it had one. */
export const span = (P, sym) => { const o = sym === 'INDEX' ? P.index.o : P.syms.find(r => r.sym === sym)?.o || []; const a = o.findIndex(Boolean); return a < 0 ? null : [a, o.length - 1]; };
