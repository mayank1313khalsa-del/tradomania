// Small shared helpers. Pure functions where possible, so the tests can import them.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const sum = a => a.reduce((x, y) => x + y, 0);
export const mean = a => a.length ? sum(a) / a.length : NaN;
export const median = a => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const std = a => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(sum(a.map(x => (x - m) ** 2)) / (a.length - 1)); };
export const quantile = (sorted, q) => { if (!sorted.length) return NaN; const p = (sorted.length - 1) * q, b = Math.floor(p), r = p - b; return sorted[b + 1] !== undefined ? sorted[b] + r * (sorted[b + 1] - sorted[b]) : sorted[b]; };
export const round = (v, d = 2) => { const k = 10 ** d; return Math.round((v + Number.EPSILON) * k) / k; };
export const floorTo = (v, d) => { const k = 10 ** d; return Math.floor(v * k + 1e-9) / k; };
export const isNum = v => typeof v === 'number' && Number.isFinite(v);
export const uid = (p = '') => p + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

// price decimals: 2 for normal prices, more for sub-rupee / sub-dollar coins
export const dp = v => { const a = Math.abs(v); return !a || a >= 1 ? 2 : a >= 0.01 ? 4 : 8; };
export const CUR = {INR: '₹', USDT: '', USD: '$', DEMO: 'Ð'};
export const curSym = c => CUR[c] ?? '';
export function money(v, cur = 'INR', opts = {}) {
  if (v == null || !Number.isFinite(+v)) return '–';
  const n = +v, s = curSym(cur), d = opts.d ?? (opts.whole ? 0 : Math.min(dp(n), opts.max ?? 8));
  const body = Math.abs(n).toLocaleString(cur === 'INR' || cur === 'DEMO' ? 'en-IN' : 'en-US', {minimumFractionDigits: opts.whole ? 0 : Math.min(d, 2), maximumFractionDigits: d});
  const shown = +Math.abs(n).toFixed(d);   // the sign follows what is shown: never "−₹0.00"
  const sign = n < 0 && shown > 0 ? '−' : opts.sign && n > 0 && shown > 0 ? '+' : '';
  return cur === 'USDT' ? `${sign}${body} USDT` : `${sign}${s}${body}`;
}
export const price = (v, cur) => money(v, cur);
// Indian digit grouping (4,40,397) with a true minus sign, and never "-0" for a value that rounds to zero.
const inGroup = (v, lo, hi) => { const n = +v, zero = Math.abs(n) < 0.5 * 10 ** -hi; return (n < 0 && !zero ? '−' : '') + (zero ? 0 : Math.abs(n)).toLocaleString('en-IN', {minimumFractionDigits: lo, maximumFractionDigits: hi}); };
export const num = (v, d = 0) => v == null || !Number.isFinite(+v) ? '–' : inGroup(v, d, d);
/** A quantity: up to d decimals, no trailing zeros (0.002, not 0.002000). */
export const qtyFmt = (v, d = 0) => v == null || !Number.isFinite(+v) ? '–' : inGroup(v, 0, d);
export const pct = (v, d = 2, sign = true) => { if (v == null || !Number.isFinite(+v)) return '–'; const x = +(+v).toFixed(d); return (sign ? (x > 0 ? '+' : x < 0 ? '−' : '') : (x < 0 ? '−' : '')) + Math.abs(x).toFixed(d) + '%'; };   // never "−0.00%"
export const signed = (v, d = 2) => { if (v == null || !Number.isFinite(+v)) return '–'; const x = +(+v).toFixed(d); return (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(d); };
/** An R multiple with its sign, never "−0.00R". */
export const fmtR = (v, d = 2) => { if (v == null || !Number.isFinite(+v)) return '–'; const x = +(+v).toFixed(d); return (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(d) + 'R'; };
export const cls = v => v > 0 ? 'up' : v < 0 ? 'dn' : '';
export const short = n => { const a = Math.abs(n); return a >= 1e7 ? (n / 1e7).toFixed(a >= 1e8 ? 0 : 1) + ' Cr' : a >= 1e5 ? (n / 1e5).toFixed(a >= 1e6 ? 0 : 1) + ' L' : a >= 1e3 ? (n / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'K' : String(Math.round(n)); };
export const shortIntl = n => { const a = Math.abs(n); return a >= 1e9 ? (n / 1e9).toFixed(1) + 'B' : a >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : a >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(Math.round(n)); };
// minutes after midnight as a 12-hour clock time; rounds to the minute first, so 59.7 is 1:00 AM, never 12:60 AM
export const hm = m => { const x = ((Math.round(m) % 1440) + 1440) % 1440, h = Math.floor(x / 60), mm = x % 60; return (h % 12 || 12) + ':' + String(mm).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); };
export const toMin = s => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
export const ago = (ms, t) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 45) return t ? t('time.justNow') : 'just now';
  const m = Math.round(s / 60); if (m < 60) return t ? t('time.minAgo', {n: m}) : `${m} min ago`;
  const h = Math.round(m / 60); if (h < 48) return t ? t('time.hrAgo', {n: h}) : `${h} h ago`;
  const d = Math.round(h / 24); return t ? t('time.dayAgo', {n: d}) : `${d} days ago`;
};
export const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const sleep = ms => new Promise(r => setTimeout(r, ms));

// Seeded random numbers (mulberry32), the same generator the old planner used, so a seed reproduces a run.
export function rng32(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function csv(rows) {
  // a text cell that starts like a formula is prefixed with ' so a spreadsheet shows it as text (numbers are left alone)
  const q = v => { let s = v == null ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return rows.map(r => r.map(q).join(',')).join('\n');
}
export function download(name, text, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const a = Object.assign(document.createElement('a'), {href: url, download: name});
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export const symFile = s => s.replace(/&/g, '_');
export const initials = s => String(s || '?').replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase();
/** Where to see an Indian share's price today, on another site. `ix`: the Nifty 50. NSE only once it has agreed in writing (docs/product/LAUNCH.md). */
export const todayUrl = (sym, {ix = false, nse = false} = {}) => nse ? 'https://www.nseindia.in/' + (ix ? 'market-data/live-market-indices' : 'get-quotes/equity?symbol=' + encodeURIComponent(sym)) : 'https://www.google.com/finance/quote/' + (ix ? 'NIFTY_50:INDEXNSE' : encodeURIComponent(sym) + ':NSE');
