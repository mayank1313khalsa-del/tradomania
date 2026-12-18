// The browser and the Python tools agree: the same random plans sized by trader-budget/size.py and
// by fin.sizePosition, and the same fills priced by the engine's cost estimate and fin.fillCosts.
import {sizePosition, fillCosts} from '../../site/js/core/fin.js';
import {Suite, readText} from '../lib.js';

export async function run({path = 'webtests/fixtures/cross.json'} = {}) {
  const S = new Suite('Python and browser agree: sizing (trader-budget) and costs (engine)', 0);
  let fx;
  try { fx = JSON.parse(await readText(path)); } catch (e) { S.check(false, 'fixtures missing: run python3 -I webtests/gen_fixtures.py first', String(e)); return S; }
  S.seed = fx.seed;
  const names = {'max loss': 'maxLoss', 'position cap': 'positionCap', 'max order': 'maxOrder', cash: 'cash'};
  for (const c of fx.sizing) {
    S.case();
    const z = sizePosition({entry: c.entry, stop: c.stop, rules: c.rules, cash: c.cash == null ? Infinity : c.cash, fractional: c.market === 'crypto'});
    S.check(Math.abs(z.qty - c.qty) < 1e-9, 'same size as trader-budget', {c, js: z.qty});
    if (z.qty > 0) S.check(z.decidedBy === names[c.bound_by] || z.limits.find(l => l.key === names[c.bound_by])?.units === z.qty, 'same binding limit (or a tie)', {py: c.bound_by, js: z.decidedBy});
  }
  for (const c of fx.costs) {
    S.case();
    const z = fillCosts({market: c.market, product: 'intraday', side: c.side, qty: c.qty, price: c.price});
    S.check(Math.abs(z.total - c.total) <= 1.0001e-4, 'same costs as the engine (to the 4th decimal)', {c, js: z.total});
  }
  return S;
}
