// The 3.0 calculation spec (docs/engine/CALC_SPEC.md) gives the same numbers in Python (scripts/quant.py)
// and in the browser (site/js/core/quant.js): trades, plan economics, ticks, distributions, the
// session bootstrap and sizing, on cases the Python code computed (webtests/fixtures/cross.json).
// Then the browser Time Machine (sim.replayNet) on whole paths: a path the Python spec priced gets the
// same net R, and on random synthetic markets the replays keep their promises (shares add up, a
// seed reproduces a run, costs only ever lower a result, a farther target never adds target hits,
// the expected shortfall sits in the tail, and the grid prices the plan's own cell like the plan).
import {tradeNet, planEconomics, nseTick, toTick, distStats, stationaryBootstrapMean, VERSION} from '../../site/js/core/quant.js';
import {sizePosition} from '../../site/js/core/fin.js';
import {replayNet, sessionTable, candidates, poolRatios} from '../../site/js/core/sim.js';
import {Suite, readText, rng} from '../lib.js';
import {makeDays} from './sim.js';

// a relative tolerance for numbers both sides compute the same way, and an absolute one in money for
// numbers that pass through the 4-decimal rounding of the charges
const near = (a, b, rel = 1e-9, abs = 0) => (a == null && b == null) || a === b || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= abs + rel * Math.max(1, Math.abs(a), Math.abs(b)));

export async function run({path = 'webtests/fixtures/cross.json', props = 260, seed = 41} = {}) {
  const S = new Suite('Calculation spec 3.0: Python and browser agree, and the Time Machine prices exits after costs', seed);
  let fx;
  try { fx = JSON.parse(await readText(path)); } catch (e) { S.check(false, 'fixtures missing: run python3 -I webtests/gen_fixtures.py first', String(e)); return S; }
  const Q = fx.quant;
  if (!Q) { S.check(false, 'fixtures have no quant cases: regenerate them'); return S; }
  S.check(Q.version === VERSION, 'Python and browser use the same spec version', {py: Q.version, js: VERSION});

  for (const c of Q.trades) {
    S.case();
    const z = tradeNet(c.market, c.qty, c.ref, c.stop, c.kind, c.level, c.bar_open, c.close, {avg5mValue: c.avg5m}, c.tick);
    const risk = c.qty * (c.ref - c.stop), money = 2.0001e-4;
    S.check(near(z.entryFill, c.out.entry_fill) && near(z.exitFill, c.out.exit_fill), 'trade: same fills', {c, js: [z.entryFill, z.exitFill]});
    S.check(z.gapped === c.out.gapped, 'trade: same gap flag', {c, js: z.gapped});
    S.check(near(z.gross, c.out.gross, 1e-9), 'trade: same gross', {c, js: z.gross});
    S.check(near(z.costs, c.out.costs, 1e-9, money) && near(z.net, c.out.net, 1e-9, money), 'trade: same costs and net (to the 4th decimal of money)', {c, js: [z.costs, z.net]});
    S.check(near(z.rNet, c.out.r_net, 1e-9, money / risk) && near(z.rGross, c.out.r_gross, 1e-9), 'trade: same R before and after costs', {c, js: [z.rGross, z.rNet]});
    S.check(z.net <= z.gross + 1e-12, 'trade: costs never add to a result', {c, js: z});
  }
  for (const c of Q.plans) {
    S.case();
    const z = planEconomics(c.market, c.qty, c.ref, c.stop, c.target, {avg5mValue: c.avg5m}, c.tick);
    const risk = c.qty * (c.ref - c.stop), money = 4.0001e-4;
    S.check(near(z.winNet, c.out.win_net, 1e-9, money) && near(z.lossNet, c.out.loss_net, 1e-9, money), 'plan: same net win and net loss', {c, js: z});
    S.check(near(z.breakeven, c.out.breakeven, 1e-6, money / Math.max(1e-9, Math.abs(z.winNet) + Math.abs(z.lossNet))), 'plan: same break-even share', {c, js: z.breakeven});
    S.check(near(z.costR, c.out.cost_r, 1e-9, money / risk) && near(z.capital, c.out.capital), 'plan: same friction and capital', {c, js: [z.costR, z.capital]});
  }
  for (const c of Q.ticks) {
    S.case();
    S.check(nseTick(c.px) === c.nse, 'tick: same NSE tick band', c);
    S.check(toTick(c.px, c.tick, 'near') === c.near && toTick(c.px, c.tick, 'down') === c.down && toTick(c.px, c.tick, 'up') === c.up, 'tick: same rounding to the tick',
      {c, js: [toTick(c.px, c.tick, 'near'), toTick(c.px, c.tick, 'down'), toTick(c.px, c.tick, 'up')]});
    S.check(toTick(c.px, c.tick, 'down') <= c.px + 1e-9 && toTick(c.px, c.tick, 'up') >= c.px - 1e-9, 'tick: down is at or below, up at or above', c);
  }
  const keys = [['n', 'n'], ['mean', 'mean'], ['median', 'median'], ['sd', 'sd'], ['mc_se', 'mcSe'], ['p_loss', 'pLoss'], ['es', 'es'], ['q05', 'q05'], ['q25', 'q25'], ['q75', 'q75'], ['q95', 'q95'], ['min', 'min'], ['max', 'max']];
  for (const c of Q.dist) {
    S.case();
    const z = distStats(c.xs);
    for (const [py, js] of keys) S.check(near(z[js], c.out[py], 1e-9), 'distribution: same ' + py, {n: c.xs.length, py: c.out[py], js: z[js]});
    S.check(z.es <= z.q05 + 1e-12 && z.es <= z.mean + 1e-12, 'distribution: the expected shortfall is in the tail', {es: z.es, q05: z.q05});
  }
  for (const c of Q.boot) {
    S.case();
    const z = stationaryBootstrapMean(c.groups, {nBoot: c.n_boot, block: c.block, seed: c.seed});
    S.check(z.n === c.out.n && z.sessions === c.out.sessions, 'bootstrap: same counts', {c: c.out, js: z});
    if (c.out.n) {
      S.check(near(z.mean, c.out.mean, 1e-9) && near(z.lo, c.out.lo, 1e-9) && near(z.hi, c.out.hi, 1e-9) && near(z.lowerOneSided, c.out.lower_one_sided, 1e-9) && z.boot === c.out.boot,
        'bootstrap: same interval from the same seed (mulberry32)', {py: c.out, js: z});
      S.check(z.lo <= z.lowerOneSided + 1e-12 && z.lowerOneSided <= z.hi + 1e-12, 'bootstrap: the one-sided bound sits inside the two-sided interval', z);
    }
  }
  for (const c of Q.size) {
    S.case();
    const z = sizePosition({entry: c.entry, stop: c.stop, rules: c.rules, cash: c.cash == null ? Infinity : c.cash, fractional: c.fractional});
    S.check(Math.abs(z.qty - c.qty) < 1e-9, 'size: same quantity as quant.size_position', {c, js: z.qty});
    if (z.qty > 0) S.check(z.decidedBy === c.by || z.limits.find(l => l.key === c.by)?.units === z.qty, 'size: same deciding limit (or a tie)', {py: c.by, js: z.decidedBy});
  }
  // whole paths priced by Python: five identical past sessions, so every replay walks the same bars
  for (const c of Q.paths) {
    S.case();
    const K = c.rows.length, A = new Float64Array(5 * K * 4);
    for (let s = 0; s < 5; s++) c.rows.forEach((row, j) => A.set(row, (s * K + j) * 4));
    const cand = c.rows.map(row => Float64Array.from(row));
    for (const method of ['block', 'iid']) {
      const z = replayNet({cand, table: {A, S: 5, K}, method, market: c.market, qty: c.qty, entry: c.ref, stop: c.stop, target: c.target,
        liq: {avg5mValue: c.avg5m}, tick: c.tick, n: 12, nMax: 12, seed: 7, sampleK: 0});
      const want = {stop: 'sf', target: 'tf', time: 'nei'}[c.kind];
      S.check(z && z[want] === 1, `path (${method}): same exit kind as the Python walk`, {kind: c.kind, js: z && [z.tf, z.sf, z.nei]});
      S.check(z && near(z.evNet, c.r_net, 1e-9, 2.0001e-4 / (c.qty * (c.ref - c.stop))) && near(z.evGross, c.r_gross, 1e-9), `path (${method}): same net and gross R as quant.trade_net`,
        {py: [c.r_gross, c.r_net], js: z && [z.evGross, z.evNet], kind: c.kind});
    }
  }

  // properties on random synthetic markets
  const r = rng(seed);
  for (let i = 0; i < props; i++) {
    S.case();
    const full = 75, days = makeDays(r, r.int(16, 30), full, 555, r.logu(20, 5000));
    const entryMin = 555 + 5 * r.int(3, 50), until = 900, minutes = []; for (let m = entryMin; m + 5 <= until; m += 5) minutes.push(m);
    const cand = candidates(poolRatios(days, full), minutes), table = sessionTable(days, full, minutes);
    const entry = days[days.length - 1].b[full - 1][3], stop = entry * (1 - r.uniform(0.002, 0.02)), tR = r.pick([0.5, 1, 1.5, 2, 3]);
    const target = entry + tR * (entry - stop), qty = r.int(1, 500), liq = {avg5mValue: r.pick([0, r.logu(1e4, 1e8)])};
    const n = r.pick([300, 800, 1500]), method = r.pick(['block', 'block', 'iid']);
    const base = {cand, table, method, market: 'india', qty, entry, stop, target, liq, n, nMax: n, seed: r.int(1, 1e6), fanCap: n, sampleK: 3};
    const tag = {i, method, n, tR};
    const a = replayNet(base), b = replayNet(base);
    S.check(!!a, 'a valid plan gets replays', tag);
    if (!a) continue;
    S.check(a.method === method && a.n === n, 'the method and count asked for are the ones run', {...tag, got: [a.method, a.n]});
    S.check(a.evNet === b.evNet && a.tf === b.tf && a.es === b.es, 'the same seed gives the same replays', tag);
    S.check(Math.abs(a.tf + a.sf + a.nei - 1) < 1e-12, 'target first, stop first and neither add up to every replay', tag);
    S.check(a.evNet < a.evGross, 'costs lower the average', {...tag, net: a.evNet, gross: a.evGross});
    S.check(a.es <= a.q05 + 1e-12 && a.es <= a.evNet + 1e-12 && a.q05 <= a.median + 1e-12 && a.median <= a.q95 + 1e-12, 'the worst 5% average sits below the 5th percentile and the median', tag);
    S.check(a.costR > 0 && a.hist.counts.reduce((x, y) => x + y, 0) === a.n, 'friction is positive and the histogram holds every replay', tag);
    S.check(a.maeMedian >= 0 && a.maeMedian <= a.mae90 + 1e-12 && a.mae90 <= 1 + 1e-12, 'the dip against you is between nothing and the stop', tag);
    const far = replayNet({...base, target: entry + (tR + 1) * (entry - stop)});
    S.check(far.tf <= a.tf + 1e-12 && far.sf >= a.sf - 1e-12, 'a farther target never adds target hits, never removes stop hits', {...tag, near: [a.tf, a.sf], far: [far.tf, far.sf]});
    const wide = replayNet({...base, stop: stop - (entry - stop) * 0.5});
    S.check(wide.sf <= a.sf + 1e-12, 'a farther stop never adds stop hits', {...tag, near: a.sf, wide: wide.sf});
    const g = replayNet({...base, grid: [{label: 'plan', stop, target, tR, qty}], gridN: n});
    S.check(near(g.grid[0].evNet, a.evNet, 1e-9) && g.grid[0].tf === a.tf && g.grid[0].sf === a.sf, "the grid prices the plan's own cell like the plan", {...tag, grid: g.grid[0], ev: a.evNet});
    if (i % 20 === 0) {   // convergence: more paths until the standard error is small enough, never past the cap
      const c = replayNet({...base, n: 2000, nMax: 30000, seTarget: 0.02, fanCap: 500, sampleK: 0});
      S.check(c.n >= 2000 && c.n <= 30000, 'paths stay between the start and the cap', {...tag, n: c.n});
      S.check(c.converged === (c.mcSe <= 0.02) && (c.converged || c.n === 30000), 'it stops only when the error is small enough or the cap is reached', {...tag, n: c.n, se: c.mcSe});
    }
  }
  return S;
}
