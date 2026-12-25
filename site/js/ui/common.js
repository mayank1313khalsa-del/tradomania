// Pieces several pages share: symbol badges, live prices, quote labels, the symbol picker.
import {D, DEMO, quote, onQuote, findSym, feed, education} from '../core/data.js';
import {t, add, tri} from '../core/i18n.js';
import {esc, money, pct, cls, initials, ago, dp, num, todayUrl} from '../core/util.js';
import {sheet, sheetHead, $} from './dom.js';
import {icon} from './icons.js';
import {sparkSVG} from './charts.js';

add({
  'q.live': ['Live · {src}', 'लाइव · {src}', 'Live · {src}'],
  'q.edu': ['Price of {d}', '{d} का भाव', '{d} ka price'],
  'q.delayed': ['Delayed · {age}', 'देरी से · {age}', 'Delayed · {age}'],
  'q.fictional': ['Fictional demo price', 'काल्पनिक डेमो भाव', 'Fictional demo price'],
  'q.none': ['No price available', 'कोई भाव उपलब्ध नहीं', 'Koi price available nahi'],
  'q.snapshot': ['From the last engine run · {age} (USD, not tradable here)', 'पिछले इंजन रन से · {age} (USD, यहाँ ट्रेड नहीं)', 'Last engine run se · {age} (USD, yahan trade nahi)'],
  'px.today': ['See today\'s price on {w}', 'आज का भाव {w} पर देखें', 'Aaj ka price {w} pe dekho'],
  'pick.title': ['Choose a stock or coin', 'शेयर या कॉइन चुनें', 'Stock ya coin chuno'],
  'pick.ph': ['Search by name or symbol', 'नाम या सिंबल से खोजें', 'Naam ya symbol se search karo'],
  'pick.none': ['Nothing matches “{q}”.', '“{q}” से कुछ नहीं मिला।', '“{q}” se kuch nahi mila.'],
  'kind.index': ['Index', 'इंडेक्स', 'Index'], 'kind.stock': ['Stock', 'शेयर', 'Stock'], 'kind.crypto': ['Crypto', 'क्रिप्टो', 'Crypto'], 'kind.demo': ['Demo', 'डेमो', 'Demo']
});

export const CUR_OF = {india: 'INR', crypto: 'USDT', demo: 'DEMO'};
export const marketOf = row => row?.market || (row?.kind === 'crypto' ? 'crypto' : row?.kind === 'demo' ? 'demo' : 'india');
export const fmtPx = (v, market) => money(v, CUR_OF[market] || 'INR', {d: dp(v)});
/** A row's price: an index is a level in points, not an amount of money. */
export const fmtLevel = (v, row) => row?.kind === 'index' ? num(v, 2) : fmtPx(v, marketOf(row));
export const fmtMoney = (v, market, opts) => money(v, CUR_OF[market] || 'INR', opts);
/** Today's price of an Indian share, on another site: this one may only show prices at least 30 days old. Null for anything else. */
export function todayPrice(sym, market) {
  const ix = ['^NSEI', 'INDEX'].includes(sym), row = findSym(sym);
  if (!ix && (row ? row.kind !== 'stock' || marketOf(row) !== 'india' : market !== 'india')) return null;
  const nse = window.TRADOMANIA_CONFIG?.todayPrice === 'nse';
  return {label: t('px.today', {w: nse ? 'NSE' : 'Google Finance'}), href: todayUrl(sym, {ix, nse})};
}
/** The same as a button, or with {row: true} as a small arrow for a list row. '' when there is nothing to open. */
export function todayLink(sym, {row = false, name = '', cls = 'btn', market} = {}) {
  const x = todayPrice(sym, market); if (!x) return '';
  return `<a class="${row ? 'iconbtn rowout' : cls}" href="${esc(x.href)}" target="_blank" rel="noopener noreferrer"${row ? ` title="${esc(x.label)}" aria-label="${esc(name + ': ' + x.label)}"` : ''}>${row ? '' : esc(x.label)}${icon('out')}</a>`;
}
export function symBadge(row) {
  const k = row?.kind === 'crypto' ? 'c' : row?.kind === 'demo' ? 'd' : 's';
  const txt = row?.kind === 'demo' ? row.sym.replace('DEMO-', '').slice(0, 3) : initials(row?.sym || '?');
  return `<div class="sym ${k}" aria-hidden="true">${esc(txt.length > 4 ? txt.slice(0, 4) : txt)}</div>`;
}
/** A one-line description of where a price came from and how old it is. */
export function quoteLabel(sym, q = quote(sym)) {
  if (!q) return {text: t('q.none'), kind: 'none'};
  if (q.fictional || q.src === 'demo') return {text: t('q.fictional'), kind: 'demo'};
  if (String(q.src).startsWith('binance')) return {text: t('q.live', {src: q.src === 'binance-ws' ? 'Binance WebSocket' : 'Binance REST'}), kind: 'live', age: q.age};
  if (q.cur === 'USD') return {text: t('q.snapshot', {age: ago(q.age, t)}), kind: 'snapshot'};
  if (education()) return {text: t('q.edu', {d: new Date(q.ts).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata'})}), kind: 'snapshot'};
  return {text: t('q.delayed', {age: ago(q.age, t)}), kind: 'delayed', age: q.age};
}
export const quoteDot = k => `<span class="dot ${k === 'live' ? 'cy' : k === 'delayed' ? 'am' : k === 'demo' ? 'vi' : ''}"></span>`;

/** Keep [data-px=SYM] and [data-chg=SYM] elements current as quotes arrive. Returns an unsubscribe. */
export function bindLive(root) {
  const last = {};
  const upd = sym => {
    const q = quote(sym); if (!q) return;
    const row = findSym(sym); const m = marketOf(row);
    for (const el of root.querySelectorAll(`[data-px="${CSS.escape(sym)}"]`)) {
      const txt = fmtLevel(q.price, row || {market: m});
      if (el.textContent !== txt) {
        const prev = last[sym];
        el.textContent = txt;
        if (prev != null && !matchMedia('(prefers-reduced-motion: reduce)').matches) { el.classList.remove('flash-up', 'flash-dn'); void el.offsetWidth; el.classList.add(q.price >= prev ? 'flash-up' : 'flash-dn'); }
      }
    }
    for (const el of root.querySelectorAll(`[data-chg="${CSS.escape(sym)}"]`)) {
      const base = q.open24 || q.prev || row?.prev; if (!base) continue;
      const c = (q.price / base - 1) * 100; el.textContent = pct(c); el.className = el.className.replace(/\b(up|dn)\b/g, '').trim() + ' ' + cls(c);
    }
    for (const el of root.querySelectorAll(`[data-qlabel="${CSS.escape(sym)}"]`)) { const l = quoteLabel(sym, q); el.innerHTML = quoteDot(l.kind) + esc(l.text); }
    last[sym] = q.price;
  };
  const off = onQuote(upd);
  const timer = setInterval(() => { for (const el of root.querySelectorAll('[data-qlabel]')) { const s = el.dataset.qlabel, l = quoteLabel(s); el.innerHTML = quoteDot(l.kind) + esc(l.text); } }, 15000);
  return () => { off(); clearInterval(timer); };
}

/** A list row for a symbol (used by Discover, Home and the picker). */
export function symRow(row, {right = 'price', spark = true, btn = true} = {}) {
  const q = quote(row.sym), m = marketOf(row), p = q?.price ?? row.price;
  const base = q?.open24 || row.prev, chg = base && p ? (p / base - 1) * 100 : row.chg;
  return `<li class="${btn ? 'btnrow' : ''}" data-sym="${esc(row.sym)}" ${btn ? 'tabindex="0" role="button"' : ''}>
    ${symBadge(row)}
    <div class="grow"><div class="ellipsis" style="font-weight:600">${esc(row.name || row.sym)}</div><div class="small faint ellipsis">${esc(row.sym)} · ${esc(row.kind === 'demo' ? t('kind.demo') : row.sector || t('kind.' + row.kind))}${m === 'india' && education() && row.day ? ' · ' + esc(quoteLabel(row.sym).text) : ''}</div></div>
    ${spark && row.spark ? `<div class="adv-only" style="width:96px">${sparkSVG(row.spark.filter((_, i) => i % 2 === 0), (chg ?? 0) >= 0)}</div>` : ''}
    <div class="right"><div class="num" style="font-weight:650" data-px="${esc(row.sym)}">${p ? fmtLevel(p, row) : '–'}</div><div class="small num ${cls(chg)}" data-chg="${esc(row.sym)}">${chg != null ? pct(chg) : ''}</div></div>${btn && education() ? todayLink(row.sym, {row: true, name: row.name || row.sym}) : ''}
  </li>`;
}
export function onRowClick(root, fn) {
  root.addEventListener('click', e => { const li = e.target.closest('li[data-sym]'); if (li && !e.target.closest('a')) fn(li.dataset.sym, e); });
  root.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('li[data-sym]')) { e.preventDefault(); fn(e.target.dataset.sym, e); } });
}

/** Sheet to choose a symbol. markets: ['india','crypto','demo']. Resolves to a symbol or null. */
export function pickSymbol({markets = ['india', 'crypto'], kinds = ['stock', 'crypto', 'demo'], title = t('pick.title')} = {}) {
  return new Promise(res => {
    let done = false;
    const all = () => [...D.universe.filter(r => kinds.includes(r.kind) && markets.includes(marketOf(r))), ...(markets.includes('demo') && kinds.includes('demo') ? DEMO : [])];
    const s = sheet(sheetHead(title) + `<div class="inputwrap" style="margin-bottom:10px">${icon('search')}<input class="input" id="pkq" placeholder="${esc(t('pick.ph'))}" autocomplete="off" autofocus></div><ul class="list" id="pkl" style="max-height:60dvh;overflow:auto"></ul>`, {onClose: () => { if (!done) res(null); }, label: title});
    const q = $('#pkq', s.el), list = $('#pkl', s.el);
    const draw = () => {
      const v = q.value.trim().toLowerCase();
      const rows = all().filter(r => !v || r.sym.toLowerCase().includes(v) || (r.name || '').toLowerCase().includes(v)).slice(0, 80);
      list.innerHTML = rows.length ? rows.map(r => symRow(r, {spark: false})).join('') : `<li><div class="muted">${esc(t('pick.none', {q: q.value}))}</div></li>`;
    };
    q.addEventListener('input', draw); draw();
    onRowClick(list, sym => { done = true; res(sym); s.close(); });
  });
}
export const marketName = m => t('market.' + m);
export const lessonLink = (id, label) => `<a class="linkbtn" href="#/learn/${id}">${icon('book')}${esc(label)}</a>`;
export {feed, tri};
