// Market clocks (site/js/core/clock.js) at random moments in 2026 and 2027, against a plain
// re-computation: NSE is open on weekdays that are not holidays, 9:15 AM to 3:30 PM IST.
import {nseStatus, nextNseOpen, istParts, istDate, addDays, nseDay, NSE_HOLIDAYS, NSE_HOLIDAYS_TENTATIVE} from '../../site/js/core/clock.js';
import {Suite, rng} from '../lib.js';

export function run({n = 6000, seed = 23} = {}) {
  const S = new Suite('Market clock: NSE hours, holidays and the next open', seed), r = rng(seed);
  const from = Date.UTC(2026, 0, 1), to = Date.UTC(2027, 11, 20);
  for (let i = 0; i < n; i++) {
    S.case();
    const ms = from + Math.floor(r() * (to - from)), now = new Date(ms);
    const ist = new Date(ms + 330 * 60000), key = ist.toISOString().slice(0, 10), wd = ist.getUTCDay(), min = ist.getUTCHours() * 60 + ist.getUTCMinutes() + ist.getUTCSeconds() / 60;
    const holiday = !!(NSE_HOLIDAYS[key] || NSE_HOLIDAYS_TENTATIVE[key]);
    const want = wd !== 0 && wd !== 6 && !holiday && min >= 555 && min < 930;
    const st = nseStatus(now);
    S.check(st.open === want, 'NSE open exactly on trading days, 9:15 AM to 3:30 PM IST', {iso: now.toISOString(), key, min, got: st.open});
    S.check(st.key === key && Math.abs(st.min - min) < 1e-9, 'IST date and minute', {iso: now.toISOString(), key, got: st.key});
    const nx = nextNseOpen(now);
    if (S.check(nx instanceof Date && +nx > ms, 'the next open is in the future', {iso: now.toISOString(), nx: String(nx)})) {
      const p = istParts(nx);
      S.check(Math.abs(p.min - 555) < 1e-9 && nseDay(p.key).trading, 'the next open is 9:15 AM IST on a trading day', {nx: nx.toISOString()});
      for (let k = key; k < p.key; k = addDays(k, 1)) if (nseDay(k).trading && +istDate(k, 555) > ms) { S.check(false, 'no trading-day open is skipped', {iso: now.toISOString(), skipped: k}); break; }
    }
    const k2 = istParts(istDate(key, Math.floor(min)));
    S.check(k2.key === key && Math.abs(k2.min - Math.floor(min)) < 1e-9, 'IST date and minute round trip', {key, min});
  }
  return S;
}
