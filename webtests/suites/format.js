// Number formatting (site/js/core/util.js): signs follow what is shown (no "−0.00"), amounts read
// back to the value, and CSV cells cannot start a spreadsheet formula.
import {fmtR, pct, signed, money, csv} from '../../site/js/core/util.js';
import {Suite, rng} from '../lib.js';

export function run({n = 4000, seed = 29} = {}) {
  const S = new Suite('Formatting: signs, amounts and CSV cells', seed), r = rng(seed);
  for (let i = 0; i < n; i++) {
    S.case();
    const v = (r() < 0.5 ? -1 : 1) * (r() < 0.3 ? r() * 0.009 : r.logu(0.001, 5e7)), d = r.pick([0, 1, 2, 3]);
    for (const [name, f, tail] of [['fmtR', fmtR, 'R'], ['pct', pct, '%'], ['signed', signed, '']]) {
      const s = f(v, d), x = +v.toFixed(d);
      S.check(!/^[−+]0(\.0+)?\D*$/.test(s), name + ' never shows a signed zero', {v, d, s});
      S.check(x === 0 ? !/^[−+]/.test(s) : s.startsWith(x > 0 ? '+' : '−'), name + ' sign matches the rounded value', {v, d, s});
      S.check(s.endsWith(tail) && Math.abs(+s.replace(/[−+R%]/g, '') - Math.abs(x)) < 1e-9, name + ' shows the rounded size', {v, d, s});
    }
    const cur = r.pick(['INR', 'USD', 'USDT']), m = money(v, cur, {d: 2, sign: true}), back = +m.replace(/[^0-9.]/g, '') * (m.startsWith('−') ? -1 : 1);
    S.check(Math.abs(back - +v.toFixed(2)) < 1e-6, 'money reads back to its value', {v, cur, m});
    S.check(!/^[−+][₹$]?0\.00/.test(m), 'money never shows a signed zero', {v, m});
    const cell = r.pick(['=SUM(A1:A3)', '+cmd', '-2+3', '@risk', 'plain note', '-12.5', '+4', 'note, with "quotes"', 'a\nb']);
    const out = csv([[cell, v]]);
    const first = out.startsWith('"') ? out.slice(1) : out;
    S.check(!/^[=+\-@]/.test(first) || /^[-+]\d+(\.\d+)?,/.test(first), 'a CSV text cell never starts like a formula', {cell, out});
  }
  return S;
}
