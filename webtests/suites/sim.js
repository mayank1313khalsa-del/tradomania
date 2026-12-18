// The Time Machine (site/js/core/sim.js) on random synthetic markets: shares add up, a seed
// reproduces a run, every outcome is inside [-1R, target], moving the target farther never adds
// target hits, the verdict follows its own definition, and a past session's result depends only
// on bars up to its exit (no look-ahead).
import {poolRatios, candidates, replay, verdict, pastSessions} from '../../site/js/core/sim.js';
import {Suite, rng} from '../lib.js';

const ORDER = {stronglyStop: 0, leansStop: 1, breakEven: 2, coinFlip: 2, leansTarget: 3, stronglyTarget: 4};

export function makeDays(r, n, full = 75, start = 555, p0 = 100) {
  const days = []; let p = p0;
  const vol = r.uniform(0.0008, 0.004), drift = r.uniform(-0.0003, 0.0003);
  for (let d = 0; d < n; d++) {
    const t = [], b = [];
    for (let i = 0; i < full; i++) {
      const o = p; p *= Math.exp(drift + r.normal() * vol);
      const h = Math.max(o, p) * (1 + Math.abs(r.normal()) * vol * 0.6), l = Math.min(o, p) * (1 - Math.abs(r.normal()) * vol * 0.6);
      t.push(start + i * 5); b.push([o, h, l, p]);
    }
    days.push({d: 'D' + String(d).padStart(3, '0'), t, b});
  }
  return days;
}

export function run({verdicts = 6000, replays = 360, sessions = 400, seed = 17} = {}) {
  const S = new Suite('Time Machine: replays, verdicts and past sessions', seed), r = rng(seed);
  // ---- verdict: matches its definition, and costs never make it kinder
  for (let i = 0; i < verdicts; i++) {
    S.case();
    const tf = r() < 0.03 ? 0 : r(), sf = r() < 0.03 ? 0 : r() * (1 - tf), tR = r.pick([0.5, 1, 1.5, 2, 3, r.uniform(0.3, 5)]), costR = r() < 0.3 ? 0 : r.uniform(0, 0.6);
    const v = verdict(tf, sf, tR, costR);
    if (tf + sf <= 0) { S.check(v.key === 'tooFew', 'no decided replays gives "too few"', {tf, sf}); continue; }
    const share = tf / (tf + sf) * 100, beNet = Math.min(100, 100 * (1 + costR) / (1 + tR)), a = share - beNet;
    const want = Math.abs(a) < 5 ? (tR === 1 && costR < 0.02 ? 'coinFlip' : 'breakEven') : (Math.abs(a) < 15 ? 'leans' : 'strongly') + (a > 0 ? 'Target' : 'Stop');
    S.check(v.key === want, 'verdict follows the break-even rule after costs', {tf, sf, tR, costR, got: v.key, want});
    S.check(Math.abs(v.be - 100 / (1 + tR)) < 1e-9 && v.beNet >= v.be - 1e-9, 'break-even after costs is never below break-even before costs', {v});
    const dearer = verdict(tf, sf, tR, costR + 0.2);
    S.check(ORDER[dearer.key] <= ORDER[v.key], 'higher costs never make the verdict kinder', {tf, sf, tR, costR, cheap: v.key, dear: dearer.key});
  }
  // ---- replays on random synthetic markets
  for (let i = 0; i < replays; i++) {
    S.case();
    const full = 75, days = makeDays(r, r.int(16, 40), full), by = poolRatios(days, full);
    const entryMin = 555 + 5 * r.int(3, 50), minutes = []; for (let m = entryMin; m + 5 <= 915; m += 5) minutes.push(m);
    const cand = candidates(by, minutes);
    const entry = 100 * r.uniform(0.8, 1.2), stop = entry * (1 - r.uniform(0.002, 0.03)), tR = r.pick([1, 1.5, 2, 3]), target = entry + tR * (entry - stop);
    const n = r.int(300, 1200), seed = r.int(1, 1e6);
    const base = {cand, entry, stop, target, n, seed, fanCap: n, sampleK: 0, checkpoints: 12};
    const a = replay(base), b = replay(base);
    const tag = {entry, stop, target, n, seed};
    S.check(Math.abs(a.tf + a.sf + a.nei - 1) < 1e-9, 'target first + stop first + neither = 100%', tag);
    S.check(a.tf === b.tf && a.sf === b.sf && a.ev === b.ev, 'the same seed gives the same run', tag);
    S.check(a.ev >= -1 - 1e-9 && a.ev <= tR + 1e-9 && a.p10 >= -1 - 1e-9 && a.p90 <= tR + 1e-9, 'every outcome lies between -1R and the target', {...tag, ev: a.ev, p10: a.p10, p90: a.p90});
    S.check(a.maeMedian >= 0 && a.mae90 <= 1 + 1e-9, 'drawdown inside the trade is between 0 and 1R', {...tag, mae: [a.maeMedian, a.mae90]});
    S.check(a.hist.counts.reduce((x, y) => x + y, 0) === n, 'the histogram holds every replay', tag);
    const fanOk = a.fan.p5.every((v, k) => v <= a.fan.p25[k] + 1e-9 && a.fan.p25[k] <= a.fan.p50[k] + 1e-9 && a.fan.p50[k] <= a.fan.p75[k] + 1e-9 && a.fan.p75[k] <= a.fan.p95[k] + 1e-9);
    S.check(fanOk, 'fan bands are ordered 5 ≤ 25 ≤ 50 ≤ 75 ≤ 95', tag);
    const far = replay({...base, target: entry + (tR + 1) * (entry - stop)});
    S.check(far.tf <= a.tf + 1e-12, 'a farther target never gets more target-first replays', {...tag, near: a.tf, far: far.tf});
    const wide = replay({...base, stop: stop - (entry - stop) * 0.5, target});
    S.check(wide.sf <= a.sf + 1e-12, 'a farther stop never gets more stop-first replays', {...tag, near: a.sf, wide: wide.sf});
    const withCost = replay({...base, costR: 0.1});
    S.check(Math.abs(withCost.evNet - (withCost.ev - 0.1)) < 1e-12 && withCost.tf === a.tf, 'costs move the average by exactly their size and change no outcome', tag);
  }
  // ---- past sessions: no look-ahead
  for (let i = 0; i < sessions; i++) {
    const full = 75, days = makeDays(r, 1, full), d = days[0];
    const rule = {mode: r() < 0.6 ? 'orb' : 'time', stopKind: r.pick(['or_mid', 'or_low', 'pct']), stopPct: r.pick([0.5, 1, 1.5]), tR: r.pick([1, 2, 3]),
      start: 555, orMin: 15, until: 915, winA: 570, winB: 900, atMin: 555 + 5 * r.int(4, 60)};
    const [row] = pastSessions(days, full, rule);
    S.case();
    if (!row || !row.fired) continue;
    S.check(row.entry > row.stop && Math.abs(row.target - (row.entry + rule.tR * (row.entry - row.stop))) < 1e-9, 'stop below entry, target at tR', {row});
    S.check(row.R >= -1 - 1e-9 && row.R <= rule.tR + 1e-9, 'result between -1R and the target', {row});
    if (rule.mode === 'orb') S.check(row.entryMin >= rule.winA && row.entryMin <= rule.winB && row.entryMin >= rule.start + rule.orMin + 5, 'an ORB entry inside the window, after the range', {row});
    if (row.out !== 'n' && row.exitMin) {   // scramble everything after the exit: the result must not change
      const junk = {d: d.d, t: d.t, b: d.b.map((x, k) => d.t[k] + 5 > row.exitMin ? [x[0] * 3, x[1] * 9, x[2] / 9, x[3] / 3] : x)};
      const [again] = pastSessions([junk], full, rule);
      S.check(again.R === row.R && again.out === row.out && again.entry === row.entry, 'bars after the exit cannot change a past result', {row, again});
    }
  }
  return S;
}
