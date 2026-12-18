// Position sizing (fin.sizePosition) on random plans and rules: the size fits every limit, it is
// the largest size that does, and the limit it names is the one that binds.
import {sizePosition} from '../../site/js/core/fin.js';
import {Suite, rng} from '../lib.js';

export function run({n = 6000, seed = 11} = {}) {
  const S = new Suite('Sizing: fits every limit and is the largest that does', seed), r = rng(seed);
  for (let i = 0; i < n; i++) {
    const fractional = r() < 0.4;
    const budget = Math.round(r.logu(500, 5e6) * 100) / 100;
    const rules = {budget, cash_buffer_pct: r.pick([0, 5, 10, 20, 40]), max_position_pct: r.pick([10, 25, 50, 75, 100]),
      max_order_usd: Math.round(budget * r.uniform(0.05, 1.3) * 100) / 100, max_loss_per_trade_usd: Math.round(budget * r.logu(0.0002, 0.05) * 100) / 100};
    const entry = r.logu(0.01, 80000), stop = r() < 0.03 ? entry * (1 + r.uniform(0, 0.02)) : entry * (1 - r.logu(0.0005, 0.2));
    const cash = r() < 0.5 ? Infinity : budget * r.uniform(0, 1.3);
    S.case();
    const z = sizePosition({entry, stop, rules, cash, fractional});
    const tag = {entry, stop, rules, cash, fractional, qty: z.qty};
    const step = fractional ? 1e-6 : 1;
    if (!(entry > stop)) { S.check(z.qty === 0, 'no size when the stop is not below the entry', tag); continue; }
    S.check(z.qty >= 0 && Number.isFinite(z.qty), 'size is a number, never negative', tag);
    S.check(fractional ? +z.qty.toFixed(6) === z.qty : Number.isInteger(z.qty), fractional ? 'six decimals at most' : 'whole shares', tag);
    const buffer = budget * rules.cash_buffer_pct / 100, spend = Math.max(0, Math.min(budget, cash) - buffer);
    // [limit, money, cents of rounding the code may apply, per unit]: the position cap and the cash are
    // rounded to the cent (as trader-budget does), so they may move by up to a cent either way
    const caps = [['maxLoss', rules.max_loss_per_trade_usd, 0, entry - stop], ['positionCap', budget * rules.max_position_pct / 100, 0.01, entry],
      ['maxOrder', rules.max_order_usd, 0, entry], ['cash', spend, 0.01, entry]];
    for (const [k, usd, c, per] of caps) S.check(z.qty * per <= (usd + c) * (1 + 1e-9) + 1e-9, 'within the ' + k + ' limit', {...tag, k, need: z.qty * per, usd});
    const units = caps.map(([k, usd, c, per]) => [k, Math.max(0, usd - c) / per]);
    const tightest = Math.min(...units.map(u => u[1]));
    S.check(z.qty + step > tightest * (1 - 1e-12), 'one more unit would break a limit (the size is the largest that fits)', {...tag, tightest});
    const exact = caps.map(([k, usd, c, per]) => [k, usd / per]), bind = exact.reduce((a, b) => b[1] < a[1] ? b : a);
    const named = exact.find(u => u[0] === z.decidedBy);
    S.check(named && named[1] <= bind[1] * (1 + 1e-6) + 0.011 / entry, 'the limit named is the one that binds (or ties within a cent)', {...tag, said: z.decidedBy, bind: bind[0]});
    S.check(Math.abs(z.lossAtStop - z.qty * (entry - stop)) < 1e-6 * Math.max(1, z.lossAtStop), 'loss at the stop = size x risk', tag);
  }
  return S;
}
