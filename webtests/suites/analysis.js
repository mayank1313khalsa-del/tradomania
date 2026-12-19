// The analysis steps (site/js/core/analysis.js) end to end on random synthetic sessions, the way the
// worker runs them: the plan is consistent (stop < entry < target, the size fits the rules), and the
// session being planned never feeds its own model: changing today's later bars changes neither the
// replays nor the history, and a next-session plan never uses an opening range that does not exist yet.
import {chartAnalysis, entryCheck, exitPlan, historyCompare, monteCarlo, sizeAndRisk, costRFor, summarize} from '../../site/js/core/analysis.js';
import {defaultRules} from '../../site/js/core/fin.js';
import {makeDays} from './sim.js';
import {Suite, rng} from '../lib.js';

export function run({n = 120, seed = 31} = {}) {
  const S = new Suite('Analysis pipeline: consistent plans, no look-ahead', seed), r = rng(seed);
  for (let i = 0; i < n; i++) {
    S.case();
    const full = 75, past = makeDays(r, r.int(18, 30), full), openNow = r() < 0.7;
    const cut = openNow ? r.int(8, 60) : full;   // bars of today so far
    const todayFull = makeDays(r, 1, full, 555, past[past.length - 1].b[full - 1][3])[0];
    const today = {d: 'D999', t: todayFull.t.slice(0, cut), b: todayFull.b.slice(0, cut)};
    const days = [...past, today];
    const nowMin = today.t[today.t.length - 1] + 5;
    const rules = defaultRules('india', r.pick([20000, 100000, 500000]));
    const ctx = {market: 'india', sym: 'TEST', rules, cash: rules.budget, livePrice: today.b[today.b.length - 1][3], today: {},
      status: openNow ? {open: true, key: 'D999', min: nowMin, phase: 'open'} : {open: false, key: 'D999', min: 960, phase: 'after'},
      settings: {stopRule: r.pick(['auto', 'auto', 'or_mid', 'pct']), stopPct: r.pick([0.5, 1, 1.5]), tR: r.pick([1, 1.5, 2, 3]), n: 400, nMax: 400, seed: 19}};
    const tag = {i, openNow, cut, settings: ctx.settings};
    const chart = chartAnalysis(days, ctx);
    const ent = entryCheck(days, chart, ctx);
    if (!openNow) S.check(ent.mode === 'next' && ent.entry === chart.last, 'closed market: plan the next session at the last close', {...tag, mode: ent.mode});
    if (ent.entry == null && ent.mode !== 'waiting') continue;
    const plan = exitPlan(days, chart, ent, ctx);
    S.check(plan.stop < plan.entry && plan.target > plan.entry, 'stop below the entry, target above', {...tag, plan});
    S.check(Math.abs((plan.target - plan.entry) / (plan.entry - plan.stop) - plan.tR) < 1e-9, 'target sits at the chosen R multiple', {...tag, plan});
    if (ent.mode === 'next') S.check(plan.rule === 'pct' || plan.rule === 'custom', 'a next-session plan never uses an opening range that does not exist yet', {...tag, rule: plan.rule});
    const costR = costRFor('india', plan, rules, ctx.cash);
    S.check(costR > 0 && Number.isFinite(costR), 'costs in R are positive', {...tag, costR});
    const hist = historyCompare(days, plan, ent, ctx, costR);
    const mc = monteCarlo(days, plan, ctx, costR, null, hist.rule);
    if (mc.status === 'failed') { S.check(['few', 'late'].includes(mc.reason), 'a failed replay says why', {...tag, mc: mc.reason}); continue; }
    S.check(mc.lookahead.ok, 'the replay pool holds only sessions before the one planned', {...tag, la: mc.lookahead});
    if (openNow) {   // rewrite today's bars after now: nothing computed now may change
      const later = {d: 'D999', t: todayFull.t, b: todayFull.b.map((x, k) => k < cut ? x : [x[0] * 1.5, x[1] * 2, x[2] / 2, x[3] / 1.5])};
      const days2 = [...past, {...later, t: later.t.slice(0, cut), b: later.b.slice(0, cut)}];
      const mc2 = monteCarlo(days2, plan, ctx, costR, null, hist.rule), hist2 = historyCompare(days2, plan, ent, ctx, costR);
      S.check(mc2.tf === mc.tf && mc2.sf === mc.sf && mc2.ev === mc.ev, 'replays do not depend on bars after now', tag);
      S.check(JSON.stringify(hist2.all) === JSON.stringify(hist.all), 'history does not depend on bars after now', tag);
      const changedToday = {d: 'D999', t: today.t, b: today.b.map(x => [x[0] * 1.2, x[1] * 1.3, x[2] * 1.1, x[3] * 1.2])};
      const mc3 = monteCarlo([...past, changedToday], plan, ctx, costR, null, hist.rule);
      S.check(mc3.tf === mc.tf && mc3.sf === mc.sf, "today's own bars are not in today's model", tag);
    }
    const risk = sizeAndRisk(plan, ent, ctx);
    S.check(risk.qty * plan.risk <= rules.max_loss_per_trade_usd + 1e-6, 'size keeps the loss at the stop within the max loss (before costs)', {...tag, qty: risk.qty, risk: plan.risk});
    S.check(risk.pass === risk.checks.every(c => c.ok || !c.hard), 'pass means every hard check passed', tag);
    S.check(Math.abs(risk.lossNet - (risk.qty * plan.risk + risk.costStop)) < 1e-6, 'loss at the stop includes the round-trip costs', tag);
    const sum = summarize({data: {enough: true, status: 'done'}, chart, volume: null, news: null, trend: null, entry: ent, exit: plan, history: hist, mc, risk}, ctx);
    S.check(['met', 'waiting', 'elevated', 'failed', 'insufficient', 'closed'].includes(sum.state), 'the result is one of the six named states', {...tag, state: sum.state});
    if (!openNow) S.check(sum.state === 'closed' || sum.state === 'insufficient', 'NSE closed: the state says so', {...tag, state: sum.state});
  }
  return S;
}
