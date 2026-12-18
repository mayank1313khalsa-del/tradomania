// Cost estimates (fin.fillCosts) on random fills: each charge follows its rule, the parts add up,
// and costs never fall as the order grows.
import {fillCosts, INDIA_COSTS} from '../../site/js/core/fin.js';
import {Suite, rng} from '../lib.js';

export function run({n = 4000, seed = 13} = {}) {
  const S = new Suite('Costs: every charge follows its rule', seed), r = rng(seed);
  for (let i = 0; i < n; i++) {
    const market = r.pick(['india', 'india', 'crypto', 'demo']), product = r() < 0.75 ? 'intraday' : 'delivery', side = r.pick(['buy', 'sell']);
    const price = r.logu(0.05, 90000), qty = market === 'crypto' ? +r.logu(0.000001, 100).toFixed(6) : r.int(1, 20000), value = qty * price;
    S.case();
    const z = fillCosts({market, product, side, qty, price});
    const tag = {market, product, side, qty, price};
    const parts = z.brokerage + z.stt + z.exchange + z.sebi + z.stamp + z.gst + z.dp + z.fee;
    S.check(Math.abs(z.total - parts) < 5e-4, 'the parts add up to the total', {...tag, z});
    S.check(Object.values(z).every(v => v >= 0), 'no charge is negative', {...tag, z});
    if (market === 'india') {
      const p = INDIA_COSTS[product];
      if (product === 'intraday') S.check(z.brokerage <= 20 + 1e-9 && z.brokerage <= value * 0.0003 + 1e-4, 'intraday brokerage is 0.03% capped at ₹20', {...tag, b: z.brokerage});
      else S.check(z.brokerage === 0, 'delivery brokerage is zero here', tag);
      S.check(Math.abs(z.stt - value * (side === 'buy' ? p.sttBuyPct : p.sttSellPct)) < 1e-4, 'STT on the right side at the right rate', {...tag, stt: z.stt});
      S.check(side === 'buy' ? Math.abs(z.stamp - value * p.stampBuyPct) < 1e-4 : z.stamp === 0, 'stamp duty on buys only', {...tag, stamp: z.stamp});
      S.check(Math.abs(z.gst - 0.18 * (z.brokerage + z.exchange + z.sebi + z.dp)) < 2e-4, 'GST is 18% of brokerage, exchange, SEBI and DP fees', {...tag, z});
      S.check(z.fee === 0, 'no exchange-style fee on NSE', tag);
    } else if (market === 'crypto') {
      S.check(Math.abs(z.fee - value * 0.001) < 1e-4 && z.brokerage === 0 && z.stt === 0, 'crypto pays 0.1% of the value', {...tag, z});
    } else S.check(z.total === 0, 'the demo market has no costs', {...tag, z});
    const bigger = fillCosts({market, product, side, qty: market === 'crypto' ? qty * 2 : qty * 2, price});
    S.check(bigger.total >= z.total - 1e-9, 'a bigger order never costs less', {...tag, small: z.total, big: bigger.total});
  }
  return S;
}
