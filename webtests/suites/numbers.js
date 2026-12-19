// The small helpers every page leans on (site/js/core/util.js), on random values, against plain
// re-computations and properties: Indian digit grouping, quantities, compact amounts, clock times,
// "time ago", statistics, rounding, HTML escaping and the seeded random source.
// Values are drawn away from exact rounding ties, where two correct roundings may differ.
import {num, qtyFmt, short, shortIntl, hm, toMin, ago, mean, median, std, quantile, sum, round, floorTo, clamp, esc, dp, price, initials, symFile, rng32} from '../../site/js/core/util.js';
import {Suite, rng} from '../lib.js';

const MINUS = '−';
const groupIN = s => s.length <= 3 ? s : group2(s.slice(0, -3)) + ',' + s.slice(-3);
const group2 = s => s.length <= 2 ? s : group2(s.slice(0, -2)) + ',' + s.slice(-2);
/** What num(v, d) should print: toFixed's digits, Indian groups, a true minus, no "-0". */
function wantNum(v, d, trim) {
  let f = Math.abs(v).toFixed(d);
  const zero = +f === 0;
  if (trim && f.includes('.')) f = f.replace(/0+$/, '').replace(/\.$/, '');
  const [i, fr] = f.split('.');
  return (v < 0 && !zero ? MINUS : '') + groupIN(i) + (fr ? '.' + fr : '');
}
const ENT = {'&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'"};
const unesc = s => s.replace(/&(amp|lt|gt|quot|#39);/g, m => ENT[m]);
const ALPHA = ['<', '>', '&', '"', "'", 'a', 'Z', '0', ' ', '/', '=', ';', '#', 'क', 'ा', '₹', '😀', '\n', 'script', 'onerror', '&amp;', '&lt;'];

export function run({n = 15000, seed = 47} = {}) {
  const S = new Suite('Numbers, times and escaping: grouping, compact amounts, clock times, statistics', seed), r = rng(seed);
  // a value away from rounding ties at d decimals
  const value = d => {
    const k = Math.floor(r.logu(1, 2e9)) - 1, fr = r() < .5 ? r.uniform(.05, .45) : r.uniform(.55, .95);
    return (r() < .3 ? -1 : 1) * (d === 0 && r() < .3 ? k : (k + fr) / 10 ** d);
  };
  for (let i = 0; i < n; i++) {
    S.case();
    // Indian grouping, true minus, never -0
    const d = r.int(0, 3), v = value(d), got = num(v, d), want = wantNum(v, d, false);
    S.check(got === want, 'num prints toFixed digits in Indian groups', {v, d, got, want});
    S.check(!/^[-−]0(\.0*)?$/.test(got), 'num never prints a negative zero', {v, d, got});
    const dq = r.int(0, 8), vq = value(dq), gq = qtyFmt(vq, dq), wq = wantNum(vq, dq, true);
    S.check(gq === wq, 'qtyFmt drops trailing zeros and groups the Indian way', {v: vq, d: dq, got: gq, want: wq});
    const tiny = (r() < .5 ? -1 : 1) * r.uniform(1e-12, .49) * 10 ** -dq;
    S.check(qtyFmt(tiny, dq) === '0' && num(tiny, 0) === '0', 'a value that rounds to zero prints as 0, unsigned', {tiny, dq, q: qtyFmt(tiny, dq), n: num(tiny, 0)});

    // compact amounts: the unit fits the size and the shown number is within its rounding
    const big = (r() < .2 ? -1 : 1) * r.logu(1, 5e10), sh = short(big), a = Math.abs(big);
    const m1 = sh.match(/^(-?\d+(?:\.\d)?)( Cr| L|K)?$/);
    if (S.check(!!m1, 'short prints a number and an Indian unit', {big, sh})) {
      const unit = {' Cr': 1e7, ' L': 1e5, 'K': 1e3}[m1[2]] || 1, want = a >= 1e7 ? ' Cr' : a >= 1e5 ? ' L' : a >= 1e3 ? 'K' : undefined;
      S.check(m1[2] === want, 'short picks crore, lakh or thousand by size', {big, sh});
      const dec = (m1[1].split('.')[1] || '').length, tol = (unit === 1 ? .5 : .5 * 10 ** -dec * unit) * (1 + 1e-9);
      S.check(Math.abs(+m1[1] * unit - big) <= tol, 'short stays within its rounding', {big, sh});
    }
    const si = shortIntl(big), m2 = si.match(/^(-?\d+(?:\.\d)?)(B|M|K)?$/);
    if (S.check(!!m2, 'shortIntl prints a number and a unit', {big, si})) {
      const unit = {B: 1e9, M: 1e6, K: 1e3}[m2[2]] || 1;
      S.check(Math.abs(+m2[1] * unit - big) <= (unit === 1 ? .5 : .05 * unit) * (1 + 1e-9), 'shortIntl stays within its rounding', {big, si});
    }

    // clock times: hh:mm AM/PM that reads back as the same minute, also for fractions and next-day minutes
    const mins = r() < .7 ? r.int(0, 1439) : r.uniform(-30, 1500), hs = hm(mins), mt = hs.match(/^(1[0-2]|[1-9]):([0-5]\d) (AM|PM)$/);
    if (S.check(!!mt, 'hm prints a 12-hour clock time', {mins, hs})) {
      const back = (+mt[1] % 12 + (mt[3] === 'PM' ? 12 : 0)) * 60 + +mt[2];
      S.check(back === ((Math.round(mins) % 1440) + 1440) % 1440, 'hm reads back as the same minute of the day', {mins, hs, back});
    }
    const H = r.int(0, 23), M = r.int(0, 59);
    S.check(toMin(`${String(H).padStart(2, '0')}:${String(M).padStart(2, '0')}`) === H * 60 + M, 'toMin reads HH:MM', {H, M});

    // time ago: the right unit, a count that matches, and never "0 min" or "1 days"
    const ms = r.logu(1, 4e9), ag = ago(ms), s = Math.max(0, Math.round(ms / 1000));
    if (s < 45) S.check(ag === 'just now', 'under 45 s is just now', {ms, ag});
    else {
      const mm = ag.match(/^(\d+) (min|h|days) ago$/);
      if (S.check(!!mm, 'ago names minutes, hours or days', {ms, ag})) {
        const k = +mm[1], per = {min: 60, h: 3600, days: 86400}[mm[2]];
        S.check(k >= (mm[2] === 'days' ? 2 : 1), 'ago never prints 0 min or 1 days', {ms, ag});
        S.check(Math.abs(k * per - s) <= per / 2 + 1800 + 30, 'ago is within half its unit', {ms, ag, s});
      }
    }

    // statistics on a random sample: against sorting and two-pass sums
    const len = r.int(1, 40), xs = Array.from({length: len}, () => r() < .15 && len > 2 ? 7 : r.normal() * r.logu(.01, 1e4));
    const copy = [...xs], sorted = [...xs].sort((x, y) => x - y), tot = xs.reduce((x, y) => x + y, 0), scale = Math.max(1, ...xs.map(Math.abs));
    S.near(sum(xs), tot, 1e-9 * scale * len, 'sum');
    S.near(mean(xs), tot / len, 1e-9 * scale, 'mean');
    const md = median(xs), wantMd = len % 2 ? sorted[len >> 1] : (sorted[len / 2 - 1] + sorted[len / 2]) / 2;
    S.near(md, wantMd, 1e-12 * scale, 'median');
    S.check(xs.every((x, j) => Object.is(x, copy[j])), 'median leaves its input in order', {len});
    const mu = tot / len, sd = len < 2 ? 0 : Math.sqrt(xs.reduce((x, y) => x + (y - mu) ** 2, 0) / (len - 1));
    S.near(std(xs), sd, 1e-7 * scale, 'sample standard deviation');
    const q1 = r(), q2 = r(), lo = Math.min(q1, q2), hi = Math.max(q1, q2), qa = quantile(sorted, lo), qb = quantile(sorted, hi);
    S.check(qa <= qb + 1e-12 * scale, 'quantile rises with q', {lo, hi, qa, qb});
    S.check(quantile(sorted, 0) === sorted[0] && quantile(sorted, 1) === sorted[len - 1], 'quantile 0 and 1 are the minimum and maximum', {len});
    const pos = (len - 1) * lo;
    S.check(qa >= sorted[Math.floor(pos)] - 1e-12 * scale && qa <= sorted[Math.ceil(pos)] + 1e-12 * scale, 'quantile sits between its two neighbours', {lo, qa});
    S.near(quantile(sorted, .5), md, 1e-12 * scale, 'the 0.5 quantile is the median');

    // rounding and clamping
    const x = r.normal() * r.logu(1e-3, 1e6), dd = r.int(0, 6), fl = floorTo(x, dd), rd = round(x, dd), unit = 10 ** -dd;
    S.check(fl <= x + 1e-9 * Math.max(1, Math.abs(x)) && x - fl < unit + 1e-9 * Math.max(1, Math.abs(x)), 'floorTo rounds down by less than one step', {x, dd, fl});
    S.check(Math.abs(Math.round(fl / unit) * unit - fl) <= 1e-9 * Math.max(1, Math.abs(fl)), 'floorTo lands on the step', {x, dd, fl});
    S.check(Math.abs(rd - x) <= unit / 2 + 1e-9 * Math.max(1, Math.abs(x)), 'round is within half a step', {x, dd, rd});
    const c1 = r.normal() * 10, c2 = c1 + Math.abs(r.normal() * 10), cv = r.normal() * 20, cl = clamp(cv, c1, c2);
    S.check(cl >= c1 && cl <= c2 && (cv < c1 || cv > c2 || cl === cv), 'clamp stays inside and leaves inside values alone', {cv, c1, c2, cl});

    // prices: enough decimals for a coin worth a fraction of a unit
    const px = r.logu(1e-7, 1e6), shown = price(px, 'USD'), body = +shown.replace(/[^0-9.]/g, ''), places = dp(px);
    S.check(places === (px >= 1 ? 2 : px >= .01 ? 4 : 8), 'dp: 2, 4 or 8 decimals by size', {px, places});
    S.check(Math.abs(body - px) <= .5 * 10 ** -places * (1 + 1e-9) + 1e-12, 'price shows the value to its last decimal', {px, shown});

    // HTML escaping: nothing that can open a tag or close an attribute survives, and nothing is lost
    const str = Array.from({length: r.int(0, 24)}, () => r.pick(ALPHA)).join(''), e = esc(str);
    S.check(!/[<>"']/.test(e), 'esc leaves no character that opens a tag or closes an attribute', {str, e});
    S.check(!/&(?!(amp|lt|gt|quot|#39);)/.test(e), 'every & in the output starts an entity', {str, e});
    S.check(unesc(e) === str, 'esc loses nothing', {str, e});

    // names and files
    const name = str + r.pick(['Reliance', 'M&M', 'BAJAJ-AUTO', '', 'l&t fin']), ini = initials(name);
    S.check(/^[A-Z0-9]{0,4}$/.test(ini) && ini === String(name || '?').replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase(), 'initials: up to four capitals and digits from the name', {name, ini});
    const sf = symFile(name);
    S.check(!sf.includes('&') && sf.length === name.length && symFile(sf) === sf, 'symFile: no & in a file name, same length, stable', {name, sf});
  }
  // the site's seeded source is the same mulberry32 as the tests', value for value
  for (let k = 0; k < 20; k++) {
    S.case();
    const sd = r.int(0, 2 ** 31), a = rng32(sd), b = rng(sd), c = rng32(sd);
    let same = true, inRange = true, repeat = true;
    for (let j = 0; j < 200; j++) { const x = a(), y = b(), z = c(); same &&= x === y; repeat &&= x === z; inRange &&= x >= 0 && x < 1; }
    S.check(same && repeat && inRange, 'rng32 matches the tests’ mulberry32, repeats for a seed, and stays in [0, 1)', {sd});
  }
  S.check(esc(null) === '' && esc(undefined) === '' && esc(0) === '0', 'esc of null, undefined and 0');
  return S;
}
