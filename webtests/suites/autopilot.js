// AutoPilot (site/js/core/autopilot.js) and its independent risk engine (site/js/core/risk.js) on
// random simulated sessions: engine snapshots with approved and rejected plans, moving prices,
// commands in any order (start, pause, stop, emergency, clear, review or auto mode), approvals and
// skips. After every step: the paper books reconcile, nothing is ever ordered while AutoPilot is not
// running, nothing the engine rejected is ever proposed or ordered, review mode never orders on its
// own, every order fits the loss limit at the stop after costs with the size the fixed rules give,
// open positions never exceed the limit and never add to a holding, an emergency stop closes what it
// can and cannot be cleared without an acknowledgement. Then vet() check by check against its
// definitions, and a scan that the AutoPilot code has no network or broker access at all.
import * as AP from '../../site/js/core/autopilot.js';
import {vet, bookState, LIMITS} from '../../site/js/core/risk.js';
import * as P from '../../site/js/core/paper.js';
import {defaultRules, sizePosition} from '../../site/js/core/fin.js';
import {Suite, rng, readText} from '../lib.js';

const DAY = 864e5;
const dayKeyOf = (m, ms) => 'D' + Math.floor(ms / DAY);
const weekKeyOf = (m, ms) => 'W' + Math.floor(ms / (7 * DAY));

export async function run({n = 900, steps = 40, vets = 20000, seed = 43} = {}) {
  const S = new Suite('AutoPilot and its risk engine: paper only, nothing passes a failed check', seed), r = rng(seed);
  const seen = {auto: 0, review: 0, proposals: 0, blocked: 0, emergencyClosed: 0, closedTrades: 0, vetPass: 0};
  for (let i = 0; i < n; i++) {
    S.case();
    const market = r.pick(['india', 'crypto']), kind = market === 'india' ? 'stock' : 'crypto';
    const start = market === 'india' ? r.pick([50000, 100000, 500000]) : r.pick([500, 1000, 5000]);
    let now = Date.UTC(2026, 11, 1) + r.int(0, 300) * DAY + 10 * 3600e3;
    let pilot = AP.create(now, {india: market === 'india' ? start : AP.START.india, crypto: market === 'crypto' ? start : AP.START.crypto});
    if (r() < 0.8) pilot = AP.command(pilot, 'start', now).pilot;
    if (r() < 0.5) pilot = AP.command(pilot, 'mode:auto', now).pilot;
    const syms = Array.from({length: r.int(1, 4)}, (_, k) => 'S' + k), sectors = Object.fromEntries(syms.map(s => [s, r.pick(['Bank', 'IT', 'Energy'])]));
    const px = Object.fromEntries(syms.map(s => [s, market === 'india' ? r.logu(50, 5000) : r.logu(0.05, 60000)]));
    const quotes = {}, approvedIds = new Set(), rejectedIds = new Set();
    let open = true, minute = 600, engine = null, fseq = 0;
    const rules = defaultRules(market, start);
    const mkQuote = s => { const p = px[s]; quotes[s] = market === 'crypto' ? {price: p, bid: p * (1 - 1e-4), ask: p * (1 + 1e-4), bidQty: 1e9, askQty: 1e9, ts: now, src: 'binance:ws'} : {price: p, ts: now, src: 'engine'}; };
    syms.forEach(mkQuote);
    const env = () => ({now, engine, quoteOf: s => quotes[s], statusOf: () => ({open, min: minute, key: dayKeyOf(market, now), phase: open ? 'open' : 'after'}),
      rulesOf: () => ({...rules}), liqOf: () => ({avg5mValue: 2e7}), dayKeyOf, weekKeyOf, marksOf: b => P.marks(b, s => quotes[s])});
    const tag = {i, market, start};
    for (let st = 0; st < steps; st++) {
      const before = pilot, wasRunning = before.status === 'running', mode = before.mode;
      const buysBefore = pilot.books[market].orders.filter(o => o.side === 'buy').length;
      const op = r.pick(['engine', 'engine', 'tick', 'tick', 'tick', 'move', 'move', 'cmd', 'approve', 'skip', 'time']);
      if (op === 'engine') {
        const picks = syms.filter(() => r() < 0.6).map(s => {
          const entry = px[s] * (1 + r.uniform(-0.002, 0.004)), stop = entry * (1 - r.uniform(0.002, 0.03)), tR = r.pick([1, 1.5, 2]);
          const ok = r() < 0.6, id = 'F' + (++fseq);
          (ok ? approvedIds : rejectedIds).add(id);
          return {sym: s, name: s, sector: market === 'crypto' ? 'Crypto' : sectors[s], forecast_id: id, state: ok || r() < 0.5 ? 'fresh' : 'triggered_earlier', qc: r() < 0.9 ? 'ok' : 'quarantine',
            gates: ['data', 'trigger', 'chase', 'friction', 'sim', 'symbol', 'market', 'news'].map((code, gi) => ({code, ok: ok || gi !== 4, text: code})),
            decision: {stage: ok ? r.pick(['risk', 'broker']) : 'gates', reasons: ok ? [] : ['net expected value is not above zero']}, tm: {ev_net: ok ? r.uniform(0.01, 0.4) : r.uniform(-0.5, 0.05), tf: 0.4, sf: 0.4},
            plan: {entry, stop, target: entry + tR * (entry - stop), tR, cost_r: 0.05, stop_rule: '1% stop'}};
        });
        engine = {built_at: (now - r.int(0, 25) * 60000) / 1000, picks: {[kind]: picks, [kind === 'stock' ? 'crypto' : 'stock']: []}};
      } else if (op === 'tick') { const x = AP.tick(pilot, env()); pilot = x.pilot; for (const e of x.events) { if (e.type === 'proposal') seen.proposals++; if (e.type === 'blocked') seen.blocked++; } }
      else if (op === 'move') {
        for (const s of syms) { px[s] *= Math.exp(r.normal() * 0.006); mkQuote(s); }
        const e = env();
        let acc = pilot.books[market];
        for (const s of syms) {
          const ctx = {now, status: e.statusOf(market), liq: e.liqOf(), marks: e.marksOf(acc)};
          const x = P.onQuote(acc, s, quotes[s], ctx); if (x.changed) acc = x.acc;
          if (pilot.status === 'emergency' && acc.positions[s]) { const c = P.closePosition(acc, s, acc.positions[s].qty, quotes[s], {...ctx, confirmDup: true}, 'ap:emg:' + s + ':' + pilot.emergency.at); if (!c.error) { acc = c.acc; seen.emergencyClosed++; } }
        }
        pilot = AP.withBook(pilot, market, acc, now);
      } else if (op === 'cmd') {
        const c = r.pick(['start', 'start', 'pause', 'resume', 'stop', 'emergency', 'clear', 'clearAck', 'mode:auto', 'mode:review']);
        const res = AP.command(pilot, c === 'clearAck' ? 'clear' : c, now, {ack: c === 'clearAck'});
        if (c === 'clear') S.check(!res.ok, 'an emergency stop is never cleared without an acknowledgement', {...tag, status: pilot.status});
        if ((c === 'start' || c === 'resume' || c === 'stop') && pilot.status === 'emergency') S.check(!res.ok, 'nothing restarts an emergency stop except a reviewed clear', {...tag, c});
        if (c === 'clearAck' && res.ok) S.check(!pilot.emergency || !pilot.emergency.pending.length, 'clearing waits until every position is closed', tag);
        pilot = res.pilot;
      } else if (op === 'approve') {
        const x = pilot.proposals.find(y => y.status === 'pending');
        if (x) pilot = AP.approve(pilot, x.id, env()).pilot;
      } else if (op === 'skip') {
        const x = pilot.proposals.find(y => y.status === 'pending');
        if (x) { pilot = AP.skip(pilot, x.id, now).pilot; S.check(pilot.proposals.find(y => y.id === x.id).status === 'skipped', 'a skipped proposal stays skipped', tag); }
      } else {   // time passes; sometimes a new day, sometimes the market closes
        const mins = r.pick([1, 5, 15, 60, 600]);
        now += mins * 60000; minute = (minute + mins) % 1440; open = market === 'crypto' ? true : minute >= 555 && minute < 930;
        syms.forEach(mkQuote);
      }
      // ---- invariants after every step
      const book = pilot.books[market];
      const errs = P.audit(book).concat(P.audit(pilot.books[market === 'india' ? 'crypto' : 'india']));
      S.check(!errs.length, 'the paper books reconcile after every step', {...tag, op, errs});
      const buys = book.orders.filter(o => o.side === 'buy'), added = buys.slice(buysBefore);
      if (added.length) {
        const how = op === 'approve' ? 'review' : 'auto';
        S.check(wasRunning, 'nothing is ordered unless AutoPilot is running', {...tag, op, status: before.status});
        S.check(op === 'approve' || (op === 'tick' && mode === 'auto'), 'review mode orders only when the person approves', {...tag, op, mode});
        seen[how] += added.length;
        for (const o of added) {
          S.check(o.strategy === 'autopilot' && o.plan && approvedIds.has(o.plan.forecast), 'only plans the engine approved are ordered', {...tag, plan: o.plan});
          S.check(!rejectedIds.has(o.plan?.forecast), 'a plan the engine rejected is never ordered', tag);
          S.check(o.plan.lossNet <= rules.max_loss_per_trade_usd + 1e-6, 'the loss at the stop after costs fits the limit', {...tag, loss: o.plan.lossNet, max: rules.max_loss_per_trade_usd});
          S.check(o.sl > 0 && o.tp > 0, 'every AutoPilot order has its stop and target', tag);
          S.check(o.plan.how === how, 'the record says how the order was approved', {...tag, how, rec: o.plan.how});
          const f = book.fills.find(x => x.order === o.id);
          if (f) S.check(f.qty * (f.px - o.sl) <= rules.max_loss_per_trade_usd + 1e-6, 'size never exceeds what the max loss allows (no doubling up)', {...tag, qty: f.qty, px: f.px, sl: o.sl});
        }
      }
      for (const x of pilot.proposals) S.check(!rejectedIds.has(x.cand.id), 'a plan the engine rejected is never proposed', tag);
      S.check(Object.keys(book.positions).length <= LIMITS.maxOpen, 'open positions never exceed the limit', {...tag, n: Object.keys(book.positions).length});
      for (const s in book.positions) {
        const p = book.positions[s], tr = book.trades.find(t => t.id === p.trade);
        S.check(tr && tr.bought === book.fills.filter(f => f.side === 'buy' && f.sym === s && f.at >= p.openedAt).reduce((a, f) => a + f.qty, 0) && book.orders.filter(o => o.side === 'buy' && o.sym === s && o.created >= p.openedAt && o.filled > 0).length === 1,
          'a holding is never added to (no averaging down)', {...tag, s});
      }
      const perDay = {}; for (const t of book.trades) { const k = dayKeyOf(market, t.openedAt); perDay[k] = (perDay[k] || 0) + 1; }
      S.check(Object.values(perDay).every(v => v <= rules.max_trades_per_day), 'never more trades in a day than the rules allow', {...tag, perDay});
      if (pilot.drift?.flag) S.check(pilot.status !== 'running', 'results far below what was expected pause AutoPilot', tag);
    }
  }

  // ---- vet() check by check against its definitions
  for (let i = 0; i < vets; i++) {
    S.case();
    const market = r.pick(['india', 'crypto']), start = market === 'india' ? 100000 : 1000, rules = defaultRules(market, start);
    const book = P.createAccount(market, start, 0);
    const entry = market === 'india' ? r.logu(50, 4000) : r.logu(0.1, 50000), stop = entry * (1 - r.uniform(0.001, 0.05)), target = entry + r.uniform(0.5, 3) * (entry - stop);
    const qpx = entry * (1 + r.uniform(-0.01, 0.02)), now = 1e12;
    let q = market === 'crypto' ? {price: qpx, bid: qpx, ask: qpx, ts: now - r.int(0, 60) * 1000, src: r() < 0.9 ? 'binance:ws' : 'yahoo'} : {price: qpx, ts: now - r.int(0, 30) * 60000, src: 'engine'};
    const good = r() < 0.5;   // half the cases start from a clean book and a fresh, approved plan
    const bs = good ? {lossToday: 0, openRisk: 0, tradesToday: r.int(0, 1), lossWeek: 0, ddPct: r.uniform(0, 1), open: r.int(0, 1), streak: r.int(0, 2), today: 'D1', lastLossDay: 'D1'}
      : {lossToday: r() < 0.5 ? 0 : r.uniform(0, rules.max_daily_loss_usd * 1.2), openRisk: r() < 0.6 ? 0 : r.uniform(0, rules.max_daily_loss_usd), tradesToday: r.int(0, 4),
        lossWeek: r() < 0.6 ? 0 : r.uniform(0, rules.max_daily_loss_usd * 3), ddPct: r() < 0.7 ? r.uniform(0, 3) : r.uniform(0, 9), open: r.int(0, 3), streak: r.int(0, 4), today: 'D1', lastLossDay: r.pick(['D1', 'D0'])};
    if (good) { q.ts = now; q.src = market === 'crypto' ? 'binance:ws' : 'engine'; q.price = q.ask = q.bid = entry * (1 + r.uniform(-0.001, 0.001)); }
    const cand = {sym: 'X', market, entry, stop, target, sector: 'Bank', engineOk: good || r() < 0.85, qc: good || r() < 0.9 ? 'ok' : 'quarantine', builtAt: now - r.int(0, good ? 10 : 30) * 60000, evNet: good ? r.uniform(0.01, 0.4) : r.uniform(-0.1, 0.4), fallback: !good && market === 'crypto' && r() < 0.1};
    const status = {open: good || r() < 0.9, min: good ? (market === 'india' ? r.int(575, 895) : r.int(20, 1370)) : r.int(500, 1000)}, pilotStatus = good ? 'running' : r.pick(['running', 'running', 'running', 'paused', 'stopped', 'emergency']);
    const v = vet(cand, {now, pilotStatus, status, quote: q, rules, liq: {avg5mValue: 1e7}, book, bs, sectors: {}});
    const get = id => v.checks.find(c => c.id === id);
    const toM = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
    const t = {...cand, i};
    S.check(v.pass === v.checks.every(c => c.ok || !c.hard), 'pass means every hard check passed', t);
    S.check(get('pilot').ok === (pilotStatus === 'running'), 'only a running AutoPilot passes', t);
    S.check(get('engine').ok === cand.engineOk, 'only an engine-approved plan passes', t);
    S.check(get('engineFresh').ok === ((now - cand.builtAt) / 60000 <= LIMITS.engineMaxAgeMin[market]), 'a stale engine run fails', t);
    S.check(get('dataQc').ok === (cand.qc !== 'quarantine' && !cand.fallback), 'quarantined or backup-provider data fails', t);
    S.check(get('window').ok === (status.min >= toM(rules.no_entries_before) && status.min <= toM(rules.no_entries_after)), 'outside the entry window fails', t);
    S.check(get('maxOpen').ok === (bs.open < LIMITS.maxOpen) && get('tradesToday').ok === (bs.tradesToday < rules.max_trades_per_day), 'position and trade counts follow the limits', t);
    S.check(get('drawdown').ok === (bs.ddPct < LIMITS.maxDrawdownPct) && get('weeklyLoss').ok === (bs.lossWeek < LIMITS.weeklyLossMult * rules.max_daily_loss_usd), 'drawdown and weekly loss follow the limits', t);
    S.check(get('lossStreak').ok === !(bs.streak >= LIMITS.lossStreak && bs.lastLossDay === bs.today), 'three losses in a row stop new entries for the day', t);
    const pxIn = market === 'crypto' ? q.ask : q.price;
    S.check(get('chase').ok === ((pxIn - entry) / (entry - stop) <= LIMITS.chaseR), 'a price already 0.3R past the entry fails (no chasing)', t);
    const sz = sizePosition({entry: pxIn, stop, rules, cash: start, fractional: market === 'crypto'});
    S.check(v.qty <= sz.qty + 1e-9 && v.ruleQty === sz.qty, 'the size is never above what the fixed rules give', {...t, qty: v.qty, rule: sz.qty});
    if (v.qty > 0 && v.econ) S.check(v.lossNet <= rules.max_loss_per_trade_usd + 1e-6, 'the size is cut until the loss after costs fits', {...t, loss: v.lossNet});
    if (v.pass) {
      seen.vetPass++;
      S.check(v.lossNet <= rules.max_loss_per_trade_usd + 1e-6 && bs.lossToday + bs.openRisk + v.lossNet <= rules.max_daily_loss_usd + 1e-6, 'a pass fits the trade and day limits after costs', {...t, loss: v.lossNet});
      S.check(v.econ.costR <= 0.25 + 1e-12 && cand.evNet > 0, 'a pass has low friction and a positive expected value', t);
    }
  }

  // ---- the cases above reached every branch that matters (otherwise their checks prove little)
  const want = {auto: n / 10, review: n / 30, proposals: n / 5, blocked: n / 20, emergencyClosed: n / 50, vetPass: vets / 50};
  if (n >= 300) for (const k in want) S.check(seen[k] >= want[k], 'coverage: ' + k, {seen: seen[k], want: want[k]});   // the quick run is too short to promise every branch
  // ---- no network or broker access in the AutoPilot code
  for (const f of ['site/js/core/risk.js', 'site/js/core/autopilot.js']) {
    S.case();
    const src = await readText(f);
    S.check(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts|https?:\/\//.test(src.replace(/^\s*\/\/.*$/gm, '')), 'AutoPilot code makes no network requests (paper only)', f);
    S.check(!/apiKey|secret|api_key|place_stock_order|alpaca/i.test(src.replace(/^\s*\/\/.*$/gm, '')), 'AutoPilot code holds no keys and calls no broker', f);
  }
  return S;
}
