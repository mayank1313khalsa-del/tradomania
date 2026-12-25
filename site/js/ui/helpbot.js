// The help bot. It does the work inside its own chat: company results, price history, charts, sums, practice trades,
// settings, lessons, bot tests and checks on the site. It never sends anyone to another page. core/help.js decides
// what a message asks for; this file does it and shows it. Everything runs in this browser. Where Claude is on offer
// (the preview, or a site whose owner has set up supabase/functions/help), questions with no answer here go to it,
// marked as written by AI.
import {t, tri, getLang, LANGS} from '../core/i18n.js';
import {settings, setSettings, store, on, LEVELS, backup, eraseAll} from '../core/store.js';
import {esc, pct, csv, download, money, dp, cls, rng32} from '../core/util.js';
import {D, DEMO, quote, feed, loadSnapshot, cryptoSyms, education} from '../core/data.js';
import {loadHistory, loadResults} from '../core/five.js';
import {understand, results, rank, priceYears, priceRows, taxOn, averageOf, tradeSum, sizeFor, recover, grow} from '../core/help.js';
import {RULES, FORMAT, MAX_QUESTION, askFor, readAnswer} from '../core/helpai.js';
import {KB, CHECKED} from '../content/helpkb.js';
import {LESSONS, saveLesson, learnState} from '../content/lessons.js';
import {askReady, answer, answerHtml, bindAnswer, panels, Q, rowOf, rival, cashOf, foresee} from './askbar.js';
import {icon} from './icons.js';
import {toast, reduced} from './dom.js';
import {lines, bindLines, dayName} from './lines.js';
import {mountCity, monthName} from './city.js';
import {todayLink} from './common.js';
import * as PC from '../core/paperctl.js';
import {equity, CURRENCY, START} from '../core/paper.js';
import {parse, TRY} from '../core/studio.js';
import {runRule, equalWeight, indexHold, stats, firstMonth} from '../core/panel.js';
import '../content/helptext.js';

const W = 350, NIFTY = {sym: 'INDEX', market: 'india', name: 'Nifty 50'};
const demos = [...DEMO.map(d => ({sym: d.sym, name: d.name.split(' ')[0] + ' Demo'})), ...DEMO.map(d => ({sym: d.sym, name: 'Demo ' + d.name.split(' ')[0]}))];
const demoWho = i => ({sym: DEMO[i].sym, market: 'demo', name: demos[i].name});
let root, log, form, input, at = 0, stage = null, want = null, last = null, sample = null, opener = null, seq = 0, live = [];
const me = () => settings().botName || t('hb.help'), my = () => settings().name;
const p = s => `<p>${esc(s)}</p>`, h = s => `<h3>${esc(s)}</h3>`, small = s => s ? `<p class="small faint">${esc(s)}</p>` : '', big = s => `<div class="big">${esc(s)}</div>`;
const cash = (v, m) => money(v, CURRENCY[m]), px = (v, m) => money(v, m === 'india' ? 'INR' : m === 'demo' ? 'DEMO' : 'USD', {d: dp(v)}), P1 = x => pct(x * 100, 1), when = d => monthName(d), day = ms => new Date(ms).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'});

// ---------------------------------------------------------------- the chat itself
function build() {
  root = document.createElement('section'); root.className = 'hb'; root.hidden = true; root.setAttribute('role', 'dialog');
  root.innerHTML = `<header class="hbhead"><span class="hbface">${icon('chat')}</span><div class="hbname"><b></b><span></span></div>
      <button type="button" class="iconbtn" data-hb="rename">${icon('pencil')}</button><button type="button" class="iconbtn hbgrow" data-hb="full"></button><button type="button" class="iconbtn" data-hb="close">${icon('x')}</button></header>
    <div class="hblog" role="log" tabindex="0"></div>
    <form class="hbin"><input type="text" maxlength="300" autocomplete="off" autocapitalize="sentences" enterkeyhint="send"><button type="submit" class="iconbtn">${icon('send')}</button></form>`;
  log = root.querySelector('.hblog'); form = root.querySelector('form'); input = form.querySelector('input');
  log.addEventListener('scroll', () => { at = log.scrollTop; }, {passive: true});
  form.addEventListener('submit', e => { e.preventDefault(); const v = input.value.trim(); if (!v) return; input.value = ''; send(v); });
  root.addEventListener('click', e => { const b = e.target.closest('[data-hb]'); if (!b) return; if (b.dataset.hb === 'close') closeHelp(); if (b.dataset.hb === 'full') { root.classList.toggle('big'); words(); } if (b.dataset.hb === 'rename') { stage = 'name'; words(); bot({html: p(t('hb.rename.q'))}); input.focus(); } });
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && !root.classList.contains('page')) { e.stopPropagation(); closeHelp(); } });
  if (window.claude?.use) Promise.resolve(window.claude.use('sample')).then(s => { sample = s; }).catch(() => {});
  on('settings', words); words();
}
/** Labels that follow the language and the name. */
function words() {
  const set = (s, k) => root.querySelector(s).setAttribute('aria-label', t(k)), full = root.classList.contains('big');
  root.setAttribute('aria-label', me()); root.querySelector('.hbname b').textContent = me(); root.querySelector('.hbname span').textContent = t('hb.sub');
  root.querySelector('.hbgrow').innerHTML = icon(full ? 'shrink' : 'grow'); set('.hbgrow', full ? 'hb.small' : 'hb.full'); set('[data-hb=rename]', 'hb.rename'); set('[data-hb=close]', 'c.close'); set('.hblog', 'hb.log'); set('.hbin button', 'hb.send');
  input.placeholder = t(stage === 'name' ? 'hb.ph.name' : stage === 'you' ? 'hb.ph.you' : 'hb.ph'); input.setAttribute('aria-label', input.placeholder);
}
export function openHelp(text) {
  if (!root) build();
  if (!root.isConnected) document.body.append(root);
  opener = document.activeElement; root.hidden = false; document.body.classList.add('helping');
  if (!log.childElementCount) greet();
  if (text) send(text);
  if (matchMedia('(hover:hover)').matches || stage) input.focus({preventScroll: true});
}
export function closeHelp() {
  if (!root) return; document.body.classList.remove('helping'); root.hidden = true;
  if (root.classList.contains('page')) location.hash = '#/home';
  (opener?.isConnected ? opener : document.querySelector('#helpfab'))?.focus({preventScroll: true});
}
/** The shell is redrawn when the language or level changes: the chat goes back on top, as it was. */
export function restore() { if (root && !root.hidden && !root.classList.contains('page')) { document.body.append(root); log.scrollTop = at; document.body.classList.add('helping'); words(); } else document.body.classList.remove('helping'); }
/** The help page shows the same chat, full size. */
export function mountPage(v) {
  if (!root) build(); root.classList.add('page'); root.hidden = false; v.append(root); log.scrollTop = at; document.body.classList.add('helping'); words(); if (!log.childElementCount) greet(); if (matchMedia('(hover:hover)').matches) input.focus({preventScroll: true});
  return () => { root.classList.remove('page'); root.hidden = true; root.remove(); document.body.classList.remove('helping'); };
}
const toEnd = el => { const top = el.offsetTop - 10; log.scrollTo({top, behavior: reduced() ? 'instant' : 'smooth'}); };
function bubble(who, html) { const d = document.createElement('div'); d.className = 'hbm ' + who; d.innerHTML = html; log.append(d); return d; }
function said(text) { const d = bubble('me', ''); d.textContent = text; toEnd(d); return d; }
/** Shows a result: {html, bind(el), acts: [{label, icon, kind, run}], next: [{label, do | q}]}. */
function bot(r, at) {
  const d = at || bubble('it', ''); d.classList.remove('wait'); const acts = (r.acts || []).filter(Boolean), next = (r.next || []).filter(Boolean).slice(0, 6);
  d.innerHTML = r.html + (acts.length ? `<div class="hbacts">${acts.map((a, i) => `<button type="button" class="btn sm ${a.kind || ''}" data-a="${i}">${a.icon ? icon(a.icon) : ''}${esc(a.label)}</button>`).join('')}</div>` : '') + (next.length ? `<div class="hbnext">${next.map((q, i) => `<button type="button" class="chipbtn" data-n="${i}">${esc(q.label)}</button>`).join('')}</div>` : '');
  d.querySelector('.hbacts')?.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const a = acts[+b.dataset.a], row = [...b.parentElement.children];
    if (a.once !== false) row.forEach(x => { x.disabled = true; }); else b.disabled = true;
    let out = null; try { out = await a.run(b); } catch (err) { console.error(err); out = {html: p(t('hb.nodata'))}; }
    if (a.once === false) b.disabled = false; if (out) { const m = bot(out); if (!at || out.scroll !== false) toEnd(m); }
  });
  d.querySelector('.hbnext')?.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) { const q = next[+b.dataset.n]; said(q.label); if (q.fn) q.fn(); else if (q.do) run(q.do); else handle(q.q); } });
  r.bind?.(d); return d;
}
async function run(a, text = '') {
  const id = ++seq, d = bubble('it wait', `<span class="dots" role="status"><span class="sr">${esc(t('hb.think'))}</span><i></i><i></i><i></i></span>`), mine = d.previousElementSibling; if (mine?.classList.contains('me')) toEnd(mine); else toEnd(d);
  let r; try { await askReady(); r = await work(a, text); } catch (e) { console.warn(e); r = {html: p(t('hb.nodata')), next: [{label: t('hb.retry'), do: a}, {label: t('hb.c.fix'), do: {kind: 'fix'}}]}; }
  if (!r) r = lost(text); bot(r, d); if (id === seq) toEnd(mine?.classList.contains('me') ? mine : d);
}

// ---------------------------------------------------------------- names first, then the session
function greet() {
  if (!settings().botName) { stage = 'name'; words(); bot({html: p(t('hb.hi1')), next: [...['Mitra', 'Buddy', 'Guru'].map(n => ({label: n, fn: () => named(n)})), {label: t('hb.skip'), fn: () => named(t('hb.help'))}]}); return; }
  bot({html: p(t('hb.back', {n: me(), u: my() ? ' ' + my() : ''})), next: starters()});
}
const tidy = s => s.replace(/[<>]/g, '').replace(/^["“']+|["”'.!?]+$/g, '').trim().slice(0, 24);
function named(n) { const had = !!settings().botName; setSettings({botName: tidy(n) || t('hb.help')}); stage = null; words(); bot({html: p(t(had ? 'hb.renamed' : 'hb.named', {n: me()})), next: starters()}); }
function starters() {
  const h = decodeURIComponent(location.hash), s = h.match(/^#\/(?:analysis|map)\/([A-Z0-9&-]+)/)?.[1], w = (s && rowOf(s)) || (store.get('lastAsk', null)?.sym && rowOf(store.get('lastAsk', null).sym)), co = w?.market === 'india' ? w : {sym: 'YESBANK', market: 'india', name: 'Yes Bank'}, l = [];
  if (w?.market === 'crypto') l.push({label: t('hb.c.px', {n: w.name}), do: {kind: 'company', who: w, data: true, years: 5}});
  l.push({label: t('hb.c.both', {n: co.name}), do: {kind: 'company', who: co, pnl: true, data: true, years: 5}});
  const page = {trade: {label: t('hb.a.more'), do: {kind: 'trade'}}, portfolio: {label: t('hb.a.show'), do: {kind: 'port'}}, studio: {label: t('hb.c.test'), do: {kind: 'botask'}}, learn: {label: t('hb.c.lesson'), do: {kind: 'lesson', id: null}}, settings: {label: t('hb.c.set'), do: {kind: 'settings'}}}, here = page[h.match(/^#\/(\w+)/)?.[1]];
  l.push(...[here, page.trade, {label: t('hb.c.fees'), q: 'charges on 100 shares bought at 250 sold at 262'}, {label: t('hb.c.fix'), do: {kind: 'fix'}}, {label: t('hb.c.can'), do: {kind: 'can'}}].filter((x, i, a) => x && a.findIndex(y => y?.label === x.label) === i)); return l;
}
const NAMING = /^(?:(?:i(?:'| wi)?ll |i want to |let'?s |can i |may i )?(?:call|name) you|your name (?:is|will be)|you(?:'re| are)|(?:main )?(?:tumhe|tumhara naam|aapka naam|aapko)|(?:आपका|तुम्हारा) नाम)\s+/i;
async function send(text) {
  said(text);
  if (stage) {
    const st = stage, clean = tidy(text.replace(NAMING, '').replace(/\s+(bulaunga|bulaungi|hai|है|बुलाऊँगा|बुलाऊँगी)$/i, ''));
    let a = null; try { await askReady(); a = understand(text, panels(), {demo: demos}); } catch (e) { /* no data yet: treat it as a name */ }
    // someone who asks a question straight away gets the answer; the name can wait
    if (a && !['unknown', 'none', 'hello', 'rename', 'myname', 'thanks', 'who'].includes(a.kind) && (text.trim().split(/\s+/).length > 2 || /\?/.test(text)) && !NAMING.test(text)) { stage = null; if (st === 'name' && !settings().botName) setSettings({botName: t('hb.help')}); words(); return handle(text); }
    if (st === 'you') { stage = null; setSettings({name: tidy((a?.kind === 'myname' && a.name) || text)}); words(); bot({html: p(t('hb.you', {n: my()})), next: starters()}); return; }
    if (a?.kind === 'hello') { bot({html: p(t('hb.hi1'))}); return; }
    return named((a?.kind === 'rename' && a.name) || clean || text);
  }
  handle(text);
}
async function handle(text) {
  if (want?.amount) {   // "How much Bitcoin shall I buy?" answered with a number
    const m = text.replace(/,/g, '').match(/^\D{0,3}(\d+(?:\.\d+)?)\s*(?:usdt|usd|dollars?|\$|rupees?|rs|worth|ka)?\s*$/i), o = want.amount; want = null; if (m) return run({...o, amount: +m[1]});
  }
  if (want?.rule) { want = null; if (parse(text).got.some(k => k !== 'market')) return run({kind: 'bot', text}); }
  try { await askReady(); } catch (e) { return run({kind: 'fix'}); }
  const a = understand(text, panels(), {last, demo: demos, want: want?.name}); want = null;
  run(a, text);
}

// ---------------------------------------------------------------- doing it
const keep = w => { if (w && !Array.isArray(w) && w.sym) { last = {sym: w.sym, market: w.market, name: w.name}; if (w.market !== 'demo' && w.sym !== 'INDEX') store.set('lastAsk', last); } };
const coQ = w => [{label: t('hb.c.pnl', {n: w.name}), do: {kind: 'company', who: w, pnl: true, years: 5}}, {label: t('hb.c.px', {n: w.name}), do: {kind: 'company', who: w, data: true, years: 5}}];
/** Question buttons shared with the ask bar, with its page links turned into things done here. */
const asQ = l => (l || []).filter(Boolean).map(q => q.do.kind === 'nav' ? {label: t('hb.c.test'), do: {kind: 'botask'}} : {label: q.label, do: {kind: 'ask', do: q.do}});
const here = act => (act || []).map(x => { const [, k, v] = x.href.match(/^#\/(\w+)\/?(.*)$/) || []; const w = v && rowOf(v); return k === 'map' ? {label: x.label, do: {kind: 'map', who: w, at: w || !v ? null : panels().india.dates.findIndex(d => d.startsWith(v))}} : k === 'learn' ? {label: x.label, do: {kind: 'lesson', id: v}} : k === 'trade' ? {label: x.label, do: {kind: 'trade'}} : k === 'studio' ? {label: t('hb.c.test'), do: {kind: 'botask'}} : null; }).filter(Boolean);
const table = (head, rows, cap = '') => `<div class="scrollx hbtbl" tabindex="0" role="region" aria-label="${esc(cap || head[0] || '')}"><table class="tbl4"><thead><tr>${head.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr class="${r.cls || ''}">${(r.c || r).map(c => c && c.html != null ? `<td class="${c.cls || ''}">${c.html}</td>` : `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const facts = rows => `<dl class="hbfacts">${rows.filter(Boolean).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
/** Bars that can go below zero: [{l, v}]. */
function bars(items, fmt, label) {
  const l = items.filter(x => x.v != null), neg = l.some(x => x.v < 0), H = neg ? 176 : 156, T = 20, B = neg ? 40 : 22, hi = Math.max(0, ...l.map(x => x.v)), lo = Math.min(0, ...l.map(x => x.v)), Y = v => T + (hi - v) / (hi - lo || 1) * (H - T - B), slot = W / Math.max(1, l.length), w = Math.min(44, slot * .62);
  return `<svg class="hbbars" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label + ': ' + l.map(x => x.l + ' ' + fmt(x.v)).join(', '))}">${l.map((x, i) => { const cx = slot * (i + .5), y = Y(Math.max(0, x.v)), ht = Math.max(1.5, Math.abs(Y(x.v) - Y(0))); return `<rect x="${(cx - w / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${ht.toFixed(1)}" rx="3" class="${x.v < 0 ? 'neg' : ''}"/><text x="${cx.toFixed(1)}" y="${(x.v < 0 ? y + ht + 14 : y - 6).toFixed(1)}" class="v">${esc(fmt(x.v))}</text><text x="${cx.toFixed(1)}" y="${H - 5}">${esc(x.l)}</text>`; }).join('')}<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}"/></svg>`;
}
async function saveFile(name, text, type = 'text/csv') {
  if (window.claude?.use) {   // inside a Claude artifact, files are saved through the viewer
    try { const d = await window.claude.use('downloads'); if (d) { await d.save({filename: name, data: text}); return p1(t('hb.saved', {f: name})); } } catch (e) { /* declined or unavailable */ }
    try { await navigator.clipboard.writeText(text); return p1(t('hb.notsaved')); } catch (e) { return p1(t('hb.nosave')); }
  }
  download(name, type === 'text/csv' ? '\ufeff' + text : text, type); return p1(t('hb.saved', {f: name}));
}
const p1 = s => ({html: p(s), scroll: false}), file = (w, k) => w.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + k + '.csv';

async function work(a, text) {
  const PN = panels(); keep(a.who);
  const guess = a.who?.guess || a.guess ? p(t('hb.guess', {n: (a.who?.guess ? a.who : a.guess).name})) : '';
  switch (a.kind) {
    case 'none': case 'hello': return {html: p(t('hb.hello')), next: starters()};
    case 'thanks': return {html: p(t('hb.thanks'))};
    case 'who': return {html: p(t('hb.who', {n: me()})) + (canAsk() ? p(t('hb.ai.priv')) : ''), acts: [{label: t('hb.rename'), icon: 'pencil', run: () => { stage = 'name'; words(); input.focus(); return {html: p(t('hb.rename.q'))}; }}], next: [{label: t('hb.c.can'), do: {kind: 'can'}}]};
    case 'can': return {html: h(t('hb.can')) + `<ul class="hblist">${t('hb.can.l').split('|').map(x => `<li>${esc(x)}</li>`).join('')}</ul>`, next: [...coQ({sym: 'YESBANK', market: 'india', name: 'Yes Bank'}).slice(0, 1), {label: t('hb.c.rank'), do: {kind: 'rank', by: 'np', dir: -1}}, {label: t('hb.a.more'), do: {kind: 'trade'}}, {label: t('hb.c.test'), do: {kind: 'botask'}}, {label: t('hb.c.tax'), q: 'tax on 50000 profit'}, {label: t('hb.c.set'), do: {kind: 'settings'}}]};
    case 'rename': if (!a.name) { stage = 'name'; words(); return {html: p(t('hb.rename.q'))}; } setSettings({botName: tidy(a.name)}); words(); return {html: p(t('hb.renamed', {n: me()}))};
    case 'myname': if (!a.name) { stage = 'you'; words(); return {html: p(t('hb.you.q'))}; } setSettings({name: tidy(a.name)}); return {html: p(t('hb.you', {n: my()}))};
    case 'pickname': want = {name: a.want}; return {html: p(t('hb.which')), next: ['YESBANK', 'RELIANCE', 'TCS', 'TITAN', 'SBIN'].map(rowOf).filter(Boolean).map(w => ({label: w.name, do: {...a.want, who: w}}))};
    case 'company': { const r = await company(a); return {...r, html: guess + r.html}; }
    case 'pnlcmp': return compareResults(a.who);
    case 'rank': return ranking(a);
    case 'calc': return sums(a);
    case 'trade': return trade(a);
    case 'noindia': return {html: p(t('hb.t.noin', {n: a.who.name})), next: [{label: t('hb.c.px', {n: a.who.name}), do: {kind: 'company', who: a.who, data: true, years: 5}}, ...buyables().slice(0, 3)]};
    case 'close': return closeOut(a);
    case 'port': return accounts();
    case 'reset': return reset(a.market);
    case 'live': return prices(a.who);
    case 'signin': return signIn();
    case 'news': return news(a.who);
    case 'names': return everyName();
    case 'sector': return shareList(a);
    case 'say': return {html: p(t('hb.say.' + a.id)), next: a.id === 'bye' ? [] : starters()};
    case 'map': return map3d(a);
    case 'set': return change(a.patch);
    case 'settings': return options(a.only);
    case 'mydata': return mydata(a.wipe);
    case 'fix': return fix(a.who);
    case 'lesson': return lesson(a.id);
    case 'botask': want = {rule: true}; return {html: p(t('hb.bq')), next: [...TRY.india, TRY.crypto[0]].map(x => ({label: tri(x.say), do: {kind: 'bot', text: tri(x.say)}}))};
    case 'bot': return testBot(a.text);
    case 'kb': return knowledge(a);
    case 'unknown': return (canAsk() && text && await openQuestion(text)) || lost(text, a.who);
    case 'ask': {
      const r = answer(a.do); if (!r) return lost(text); keep(a.do.who);
      const w = a.do.who && !Array.isArray(a.do.who) && a.do.who.market === 'india' && a.do.who.sym !== 'INDEX' ? a.do.who : null, extra = a.do.kind === 'plans' ? p(t('hb.plans')) : '';
      return {html: guess + answerHtml(r, {links: false, W}) + extra, bind: el => bindAnswer(el, r), next: [...(w ? coQ(w).slice(0, 1) : []), ...here(r.act), ...asQ(r.next)].slice(0, 5)};
    }
    default: return null;
  }
}
const FILLER = new Set('what which when where this that they them there does have from with your about much many will would could should kaise kaun kaunsa karna karte hota hoti mein mujhe india indian share shares stock stocks market price tell give show want need please क्या कैसे मुझे है'.split(' '));
/** Nothing fits: the closest things it does know, by shared words. */
function lost(text, who) {
  const w = new Set(String(text).toLowerCase().split(/[^a-z0-9\u0900-\u097f]+/).filter(x => x.length > 3 && !FILLER.has(x))), near = Object.entries(KB).map(([id, e]) => [id, e.k.concat(e.n).join(' ').toLowerCase().split(/[^a-z0-9\u0900-\u097f]+/).filter(x => w.has(x)).length]).filter(x => x[1]).sort((x, y) => y[1] - x[1]).slice(0, 3);
  return {html: p(t('hb.unk')), next: [...(who ? coQ(who) : []), ...near.map(([id]) => ({label: tri(KB[id].n), do: {kind: 'kb', id}})), ...asQ(foresee(2)), {label: t('hb.c.can'), do: {kind: 'can'}}].slice(0, 5)};
}

// ---------------------------------------------------------------- company results and prices
const amt = (v, cur) => v == null ? '–' : (v < 0 ? '−' : '') + (Math.abs(v) < 100 ? (+Math.abs(v).toFixed(1)).toLocaleString('en-IN') : Math.round(Math.abs(v)).toLocaleString(cur === 'USD' ? 'en-US' : 'en-IN'));
const sumOf = (v, cur) => (cur === 'USD' ? 'US$' : '₹') + (cur === 'USD' ? amt(Math.abs(v), cur) + ' million' : t('hb.cr', {v: amt(Math.abs(v), cur)}));
const red = (v, cur) => v < 0 ? {html: esc(amt(v, cur)), cls: 'dn'} : amt(v, cur);
async function company(a) {
  const w = a.who, coin = w.market === 'crypto', ix = w.sym === 'INDEX', n = a.years || 5, wantP = a.data || coin || ix, out = {html: '', acts: [], binds: [], next: []};
  if (a.pnl && (coin || ix)) out.html += p(t(coin ? 'hb.coin' : 'hb.index', {n: w.name}));
  if (a.pnl && !coin && !ix) {
    const F = await loadResults().catch(() => null), R = results(F?.syms[w.sym], n);
    if (!R || !R.years.length) out.html += p(t('hb.noco', {n: w.name})); else pnl(out, w, F, R, n, a);
    if (!wantP && (!R || !R.years.length)) history(out, w, n);
  }
  if (wantP) history(out, w, n);
  const o = coin || ix ? null : rival(w);
  return {html: out.html, acts: out.acts, bind: el => out.binds.forEach(f => f(el)), next: [!a.pnl && !coin && !ix && coQ(w)[0], !wantP && coQ(w)[1], o && o.sym !== 'INDEX' && {label: t('hb.cmp') + ': ' + w.name + ', ' + o.name, do: {kind: 'pnlcmp', who: [w, o]}}, ...asQ([Q.whatif(w), Q.crash(w)])]};
}
function pnl(out, w, F, R, n, a) {
  const c = R.cur, Y = R.years, f = Y[0], l = Y.at(-1), cols = [...Y, ...(R.ttm ? [R.ttm] : [])], lab = x => x.ttm ? t('hb.ttm', {d: when(x.d)}) : when(x.d);
  const say = l.np < 0 ? t('hb.p.loss', {b: sumOf(l.np, c), l: when(l.d)}) : f === l ? '' : t(f.np < 0 ? 'hb.p.turn' : l.np >= f.np ? 'hb.p.up' : 'hb.p.dn', {a: sumOf(f.np, c), b: sumOf(l.np, c), f: when(f.d), l: when(l.d)});
  const rowsOf = (keys, cs) => keys.filter(k => cs.some(x => x[k] != null)).map(k => ({cls: k === 'np' ? 'tot' : '', c: [t('hb.' + k), ...cs.map(x => red(x[k], c))]}));
  const gap = !R.bank && Y.some(x => x.rev && x.exp && x.pbt && Math.abs(x.rev - x.exp - x.pbt) > .02 * x.rev), qs = R.quarters;
  const main = h(t('hb.pnl', {n: w.name})) + (say ? p(say) : '') + bars(cols.map(x => ({l: x.ttm ? '12m' : x.d.slice(0, 4), v: x.np})), v => amt(v, c), t('hb.np')) + table([t('hb.unit.' + c), ...cols.map(lab)], rowsOf(R.lines, cols), t('hb.pnl', {n: w.name}));
  const qtr = () => h(t('hb.qtr', {n: w.name})) + bars(qs.map(x => ({l: when(x.d), v: x.np})), v => amt(v, c), t('hb.np')) + table([t('hb.unitq.' + c), ...qs.map(x => when(x.d))], rowsOf(['rev', 'pbt', 'np'], qs), t('hb.qtr', {n: w.name}));
  const B = Y.filter(x => x.eq != null || x.debt != null || x.cash != null), sheet = () => h(t('hb.sheet', {n: w.name})) + table([t('hb.unit.' + c), ...B.map(lab)], rowsOf(['eq', 'debt', 'cash'], B), t('hb.sheet', {n: w.name}));
  const notes = small([R.short ? t(R.ttm ? 'hb.short' : 'hb.short0', {k: Y.length, n: w.name, y: n}) : '', gap ? t('hb.other') : '', t('hb.src', {d: day(F.built_at * 1000)}), ...R.src.map(s => t('hb.src2', {y: R.alone.map(when).join(', '), s}))].filter(Boolean).join(' '));
  out.html += (a.quarter && qs.length ? qtr() : a.sheet ? sheet() : main) + notes;
  const lines3 = [[w.name, t('hb.unit.' + c), 'Tradomania'], ['', ...cols.map(lab)], ...[...R.lines, 'eq', 'debt', 'cash'].filter(k => cols.some(x => x[k] != null)).map(k => [t('hb.' + k), ...cols.map(x => x[k] ?? '')]), [], [t('hb.unitq.' + c), ...qs.map(x => x.d)], ...['rev', 'pbt', 'np'].filter(k => qs.some(x => x[k] != null)).map(k => [t('hb.' + k), ...qs.map(x => x[k] ?? '')]), [], ['Source: Yahoo Finance' + (R.src.length ? '; ' + R.src.join('; ') : '')]];
  out.acts.push({label: t('hb.dl.pnl'), icon: 'dl', once: false, run: () => saveFile(file(w, 'profit-and-loss'), csv(lines3))});
  if (!a.quarter && qs.length) out.acts.push({label: t('hb.b.q'), icon: 'cal', once: false, run: () => ({html: qtr() + notes})}); else if (a.quarter) out.acts.push({label: t('hb.b.pnl'), icon: 'data', once: false, run: () => ({html: main + notes})});
  if (!a.sheet && Y.some(x => x.eq != null)) out.acts.push({label: t('hb.b.s'), icon: 'scale', once: false, run: () => ({html: sheet() + notes})}); else if (a.sheet && !a.quarter) out.acts.push({label: t('hb.b.pnl'), icon: 'data', once: false, run: () => ({html: main + notes})});
}
function history(out, w, n) {
  const P = panels()[w.market], all = priceRows(P, w.sym, 60), R = priceRows(P, w.sym, n), Y = priceYears(P, w.sym, n), m = w.market, ix = w.sym === 'INDEX', L = R.at(-1), F = R[0]; if (!L) return;
  const v = x => ix ? Math.round(x).toLocaleString('en-IN') : px(x, m), g = L[1] / F[1] - 1, tv = x => x == null ? '–' : m === 'crypto' ? '$' + (x >= 1e9 ? (x / 1e9).toFixed(1) + 'B' : Math.round(x / 1e6) + 'M') : '₹' + t('hb.cr', {v: amt(x / 1e7)}), hasTv = Y.some(y => y.tv);
  const ser = [{name: w.name, col: 'var(--cy)', pts: R.map(r => [r[0], r[1]])}];
  out.html += h(t('hb.px', {n: w.name})) + p(t(g >= 0 ? 'hb.px.up' : 'hb.px.dn', {a: v(F[1]), b: v(L[1]), f: when(F[0]), l: when(L[0]), p: pct(Math.abs(g) * 100, 0, false)})) + `<div data-px>${lines(ser, v, t('hb.px', {n: w.name}), 210, W)}</div>`
    + table([t('hb.y'), t('hb.start'), t('hb.end'), t('hb.chg'), t('hb.high'), t('hb.low'), ...(hasTv ? [t('hb.tv')] : [])], [...Y].reverse().map(y => [y.y + (y.part ? ' (' + t('hb.part') + ')' : ''), v(y.open), v(y.close), {html: esc(y.chg == null ? '–' : P1(y.chg)), cls: cls(y.chg)}, v(y.high), v(y.low), ...(hasTv ? [tv(y.tv)] : [])]), t('hb.px', {n: w.name}))
    + `<details class="hbmore"><summary>${esc(t('hb.months'))}</summary>${table([t('hb.month'), t('hb.price'), t('hb.chg'), ...(hasTv ? [t('hb.tv')] : [])], [...R].reverse().map(r => [when(r[0]), v(r[1]), {html: esc(r[2] == null ? '–' : pct(r[2], 1)), cls: cls(r[2])}, ...(hasTv ? [tv(r[3])] : [])]), t('hb.months'))}</details>`
    + small([all.length === R.length && R.length < n * 12 ? t('hb.px.short', {n: w.name, d: when(all[0][0])}) : '', t('hb.px.n', {d: dayName(L[0])}), m === 'india' ? t('hb.px.lag') : ''].filter(Boolean).join(' ')) + (m === 'india' ? `<p>${todayLink(w.sym, {market: m, cls: 'btn sm'})}</p>` : '');
  out.binds.push(el => { const b = el.querySelector('[data-px] [data-lines]'); if (b) bindLines(b, ser, v); });
  out.acts.push({label: t('hb.dl.px'), icon: 'dl', once: false, run: () => saveFile(file(w, 'price-history'), csv([[t('hb.month'), t('hb.price'), t('hb.chg') + ' %', ...(hasTv ? [t('hb.tv')] : [])], ...R.map(r => r.slice(0, hasTv ? 4 : 3)), [], ['Month-end prices adjusted for splits and dividends. Tradomania, for learning.']]))});
}
async function compareResults(ws) {
  const F = await loadResults(), rs = ws.map(w => ({w, R: results(F.syms[w.sym], 5)})).filter(x => x.R?.years.length); if (rs.length < 2) return company({who: ws[0], pnl: true, years: 5});
  const usd = rs.find(x => x.R.cur === 'USD'), rows = rs.map(({w, R}) => { const f = R.years[0], l = R.years.at(-1), y = (+l.d.slice(0, 4)) - (+f.d.slice(0, 4)); return [w.name, sumOf(f.np, R.cur) + (f.np < 0 ? ' −' : ''), sumOf(l.np, R.cur) + (l.np < 0 ? ' −' : ''), f.np > 0 && l.np > 0 && y ? P1((l.np / f.np) ** (1 / y) - 1) : '–', `${when(f.d)} – ${when(l.d)}`]; });
  return {html: h(t('hb.cmp')) + rs.map(({w, R}) => `<h4>${esc(w.name)}</h4>` + bars(R.years.map(x => ({l: x.d.slice(0, 4), v: x.np})), v => amt(v, R.cur), w.name)).join('') + table([t('hb.np'), t('hb.start'), t('hb.end'), t('hb.cmp.g') + ', ' + t('hb.bt.y'), t('hb.y')], rows, t('hb.cmp')) + small([usd && rs.some(x => x.R.cur !== 'USD') ? t('hb.cmp.cur', {n: usd.w.name}) : '', t('hb.src', {d: day(F.built_at * 1000)})].filter(Boolean).join(' ')), next: [...rs.map(x => coQ(x.w)[0]), ...asQ([Q.vs(rs[0].w, rs[1].w)])]};
}
async function ranking(a) {
  const F = await loadResults(), l = rank(F.syms, a.by, a.dir), k = 'hb.rank.' + a.by + (a.dir > 0 ? '1' : ''), nm = s => rowOf(s)?.name || s;
  return {html: h(t(k)) + table(['', a.by === 'growth' ? t('hb.bt.y') : t('hb.unit.INR').split(',')[0], t('hb.y')], l.map(x => [nm(x.sym), a.by === 'growth' ? P1(x.v) : red(x.v), when(x.d)]), t(k)) + small([t('hb.rank.n', {k: Object.keys(F.syms).length}), a.by !== 'debt' && a.by !== 'rev' ? t('hb.rank.one') : '', a.by === 'debt' ? t('hb.rank.b') : ''].filter(Boolean).join(' ')),
    next: [...l.slice(0, 2).map(x => rowOf(x.sym)).filter(Boolean).map(w => coQ(w)[0]), ...['np', 'growth', 'debt'].filter(b => b !== a.by).map(b => ({label: t('hb.rank.' + b), do: {kind: 'rank', by: b, dir: -1}}))]};
}

// ---------------------------------------------------------------- sums
async function sums(a) {
  const m = a.market || 'india', c = v => money(v, m === 'crypto' ? 'USD' : 'INR'), next = [{label: t('hb.c.size'), q: 'entry 500 stop 480 risk 1000'}, {label: t('hb.c.tax'), q: 'tax on 50000 profit'}, {label: t('hb.c.fees'), q: 'charges on 100 shares bought at 250 sold at 262'}];
  if (a.what === 'trade') {
    await import('../pages/trade.js');   // the names of the charges
    const one = a.sell == null, r = tradeSum(a), other = a.product === 'intraday' ? 'delivery' : 'intraday', ls = Object.entries(r.parts).map(([k, v]) => [t('tr.cost.' + k), c(v)]);
    return {html: h(one ? t('hb.k.buy', {q: a.qty, p: c(a.buy)}) : t('hb.k.trade') + (m === 'india' ? ' · ' + t('hb.' + a.product) : '')) + big(one ? c(r.costs) : money(r.net, m === 'crypto' ? 'USD' : 'INR', {sign: true})) + facts([!one && [t('hb.k.gross'), money(r.gross, m === 'crypto' ? 'USD' : 'INR', {sign: true})], [t('hb.k.costs'), c(r.costs)], ...ls.map(([k, v]) => ['· ' + k, v]), [t('hb.k.even'), c(r.even)]]) + small(t(m === 'india' ? 'hb.k.t.n' : 'hb.k.c.n', {p: t('hb.' + a.product)})), next: [m === 'india' && {label: t('hb.' + other), do: {...a, product: other}}, !one && r.net > 0 && {label: t('hb.k.tax', {g: c(r.net)}), do: {kind: 'calc', what: 'tax', gain: r.net, market: m, long: null}}, next[0]]};
  }
  if (a.what === 'plain') return {html: h(a.text) + big(a.v.toLocaleString('en-IN', {maximumFractionDigits: 6})), next};
  if (a.what === 'size') { const r = sizeFor(a), q = x => (m === 'crypto' ? x : Math.floor(x)).toLocaleString('en-IN', {maximumFractionDigits: 6}); if (!r) return {html: p(t('hb.k.size.x')), next: [next[0]]}; return {html: h(t('hb.t.qty')) + big(t('hb.k.size', {q: q(r.qty)})) + p(t('hb.k.size.b', {p: c(r.per), e: c(a.entry), s: c(a.stop), q: q(r.qty), l: c(r.loss), r: c(r.money)})) + facts([[t('hb.t.pay'), c(r.value)], a.target && [t('hb.t.tp'), t('hb.t.gain', {p: c(a.target), l: c((a.target - a.entry) * r.qty)})]]) + small([r.capped ? t('hb.k.size.c') : '', a.risk == null ? t('hb.k.size.1') : '', t('hb.k.gap')].filter(Boolean).join(' ')), next: [...asQ([Q.term('positionSize')]), next[2]]}; }
  if (a.what === 'rr') { const x = a.entry - a.stop, y = a.target - a.entry; if (!(x > 0 && y > 0)) return {html: p(t('hb.k.size.x')), next: [next[0]]}; return {html: h(t('hb.t.tp') + ' / ' + t('hb.t.sl')) + big(t('hb.k.rr', {r: (y / x).toFixed(1).replace(/\.0$/, '')})) + p(t('hb.k.rr.b', {a: c(x), b: c(y), w: pct(x / (x + y) * 100, 0, false)})) + small(t('hb.k.gap')), next: [next[0], ...asQ([Q.term('rewardRisk')])]}; }
  if (a.what === 'avg') { const r = averageOf(a.lots); return {html: h(t('hb.k.avg')) + big(c(r.avg)) + p(t('hb.k.avg.b', {q: r.qty.toLocaleString('en-IN', {maximumFractionDigits: 6}), c: c(r.cost)})), next: [next[0], next[2]]}; }
  if (a.what === 'tax') {
    if (!(a.gain > 0)) return {html: p(t('hb.k.none')), next};
    const rows = m === 'crypto' ? [['hb.k.tax.c', taxOn({gain: a.gain, market: 'crypto'})]] : [[true, 'hb.k.tax.l'], [false, 'hb.k.tax.s']].filter(([l]) => a.long == null || a.long === l).reverse().map(([l, k]) => [k, taxOn({gain: a.gain, market: 'india', long: l})]), g = v => money(v, 'INR', {whole: true});
    return {html: h(t('hb.k.tax', {g: g(a.gain)})) + (rows.length === 1 ? big(g(rows[0][1].total)) : '') + table(['', t('hb.k.taxcol'), t('hb.k.keep')], rows.map(([k, r]) => [t(k), g(r.total), g(r.keep)]), t('hb.k.taxcol')) + small(t('hb.k.tax.n')), next: [m === 'crypto' ? {label: t('hb.k.tax.s'), do: {...a, market: 'india', long: null}} : {label: t('hb.k.tax.c'), do: {...a, market: 'crypto'}}, {label: tri(KB.tax.n), do: {kind: 'kb', id: 'tax'}}]};
  }
  if (a.what === 'recover') { if (a.p >= 100) return {html: p(t('hb.k.rec.x'))}; const u = pct(recover(a.p), 0, false); return {html: h(t('hb.k.rec', {p: a.p + '%', u})) + p(t('hb.k.rec.b', {a: '₹' + +(100 - a.p).toFixed(1), u})), next: asQ([Q.term('stopLoss'), Q.term('drawdown')])}; }
  if (a.what === 'pct') return {html: h(t('hb.k.pct', {a: a.from.toLocaleString('en-IN'), b: a.to.toLocaleString('en-IN')})) + big(P1(a.to / a.from - 1)) + (a.years ? p(t('hb.k.pct.y', {r: P1((a.to / a.from) ** (1 / a.years) - 1), y: a.years})) : ''), next};
  if (a.what === 'pctof') return {html: h(t('hb.k.of', {p: a.p + '%', v: a.v.toLocaleString('en-IN')})) + big((a.p * a.v / 100).toLocaleString('en-IN', {maximumFractionDigits: 2})), next};
  if (a.what === 'grow') return {html: h(t('hb.k.grow', {a: cashOf(a.amount, 'india'), r: a.rate + '%', y: a.years})) + big(cashOf(grow(a.amount, a.rate, a.years), 'india')) + p(t('hb.k.grow.b')), next: asQ([Q.sip(NIFTY), Q.crash(NIFTY)])};
  return null;
}

// ---------------------------------------------------------------- practice trades (virtual money only)
const buyables = () => [...['BTC', 'ETH', 'SOL'].map(rowOf).filter(Boolean), demoWho(0), demoWho(1)].map(w => ({label: w.name, do: {kind: 'trade', side: 'buy', who: w}}));
async function freshQuote(sym, ms = 6000) { const t0 = Date.now(); for (;;) { const q = quote(sym); if (q && q.price > 0 && (q.fictional || q.src === 'demo' || q.age < 20000)) return q; if (Date.now() - t0 > ms || feed.state === 'offline') return null; await new Promise(r => setTimeout(r, 250)); } }
const why = codes => [...new Set(codes)].map(e => t('pe.' + e, {age: ''})).join(' ');
async function trade(d) {
  if (!d.who) return {html: p(t('hb.t.which')), next: buyables()};
  const w = d.who, m = w.market; if (m === 'india') return work({kind: 'noindia', who: w}); if (w.sym === 'INDEX') return {html: p(t('hb.t.which')), next: buyables()};
  if (d.side === 'sell') return closeOut(d);
  const acc = PC.account(m), sizes = m === 'crypto' ? [50, 100, 250] : [5000, 10000, 25000];
  if (!d.amount && !d.qty) { want = {amount: d}; return {html: p((d.inr ? t('hb.t.inr') + ' ' : '') + t('hb.t.much', {n: w.name, c: cash(acc.cash, m)})), next: sizes.map(v => ({label: cash(v, m).replace('.00', ''), do: {...d, amount: v}}))}; }
  const q = await freshQuote(w.sym); if (!q) return {html: p(t('hb.t.noq')), next: [{label: demoWho(0).name, do: {kind: 'trade', side: 'buy', who: demoWho(0), amount: 10000}}, {label: t('hb.c.px', {n: w.name}), do: {kind: 'company', who: w, data: true, years: 5}}]};
  await import('../pages/trade.js');   // the order messages
  const ref = d.limit || q.ask || q.price, at = (x, s) => !x ? null : x.pct ? +(ref * (1 + s * x.v / 100)).toPrecision(8) : x.v, dec = m === 'crypto' ? 1e6 : 1, qty = d.qty || Math.floor(d.amount / ref * dec) / dec;
  const req = {sym: w.sym, name: w.name, side: 'buy', type: d.limit ? 'limit' : 'market', qty, limit: d.limit || undefined, sl: at(d.sl, -1) || undefined, tp: at(d.tp, 1) || undefined, product: 'spot', tif: 'gtc', key: PC.newKey()}, v = PC.previewOrder(m, req), e = v.est;
  if (!v.ok) { if (!d.qty) want = {amount: {...d, amount: null}}; return {html: p(t('hb.t.need', {e: why(v.errors)})), next: sizes.map(x => ({label: cash(x, m).replace('.00', ''), do: {...d, amount: x, qty: null}}))}; }
  return {html: h(t('hb.t.card', {n: w.name})) + facts([[t('hb.t.qty'), String(qty)], [t(d.limit ? 'hb.t.lim' : 'hb.t.at'), px(d.limit || e.px, m)], [t('hb.t.cost'), cash(e.costs.total, m)], [t('hb.t.pay'), cash(e.total, m)], [t('hb.t.left'), cash(e.cashAfter, m)], req.sl && [t('hb.t.sl'), t('hb.t.lose', {p: px(req.sl, m), l: cash(e.lossAtStop, m)})], req.tp && [t('hb.t.tp'), t('hb.t.gain', {p: px(req.tp, m), l: cash(e.gainAtTarget, m)})]]) + (m === 'demo' ? small(t('hb.live.demo')) : ''),
    acts: [{label: t('hb.t.go'), icon: 'check', kind: 'sun', run: async () => {
      const r = await PC.placeOrder(m, req); if (r.error) return {html: p(t('hb.t.bad', {e: why([r.error])})), next: [{label: t('hb.retry'), do: d}]};
      const o = r.order || {}; return {html: p(o.filled > 0 ? t('hb.t.done', {q: o.filled, n: w.name, p: px(o.avgPx, m)}) : t('hb.t.waits', {n: w.name, p: px(req.limit || ref, m)})), next: [{label: t('hb.a.show'), do: {kind: 'port'}}, o.filled > 0 && {label: t('hb.a.sell') + ' ' + w.name, do: {kind: 'close', who: w}}, ...asQ([Q.term('stopLoss')])]};
    }}, !req.sl && {label: t('hb.t.add'), icon: 'shield', run: () => trade({...d, sl: {v: 5, pct: true}})}, {label: t('hb.t.no'), run: () => p1(t('hb.t.off'))}]};
}
async function closeOut(a) {
  const w = a.who, m = w.market; if (m === 'india') return work({kind: 'noindia', who: w}); const pos = PC.account(m)?.positions[w.sym];
  if (!pos) return {html: p(t('hb.c.none', {n: w.name})), next: [{label: t('hb.a.show'), do: {kind: 'port'}}, {label: t('hb.a.buy') + ' ' + w.name, do: {kind: 'trade', side: 'buy', who: w}}]};
  const q = await freshQuote(w.sym); if (!q) return {html: p(t('hb.t.noq').split(/(?<=[.।]) /)[0])}; await import('../pages/trade.js');
  const qty = Math.min(pos.qty, a.qty || (a.amount ? Math.floor(a.amount / q.price * 1e6) / 1e6 : pos.qty)), bid = q.bid || q.price;
  return {html: p(t('hb.c.q', {q: qty, n: w.name, p: px(bid, m), l: money((bid - pos.avg) * qty, CURRENCY[m], {sign: true, d: 2})})), acts: [{label: t('hb.c.go'), icon: 'check', kind: 'sun', run: async () => { const r = await PC.closePosition(m, w.sym, qty, PC.newKey()); return r.error ? {html: p(t('hb.t.bad', {e: why([r.error])}))} : {html: p(t('hb.c.done', {n: w.name, c: cash(PC.account(m).cash, m)})), next: [{label: t('hb.a.show'), do: {kind: 'port'}}]}; }}, {label: t('hb.t.no'), run: () => p1(t('hb.kept'))}]};
}
function accounts() {
  const ms = ['crypto', 'demo'].filter(m => PC.account(m)), who = (m, s) => m === 'crypto' ? rowOf(s) || {sym: s, market: m, name: s} : {sym: s, market: m, name: demos.find(x => x.sym === s)?.name || s}; let html = h(t('hb.a')), sells = [], cancels = [];
  for (const m of ms) {
    const A = PC.account(m), mk = PC.marksFor(A), hold = Object.entries(A.positions), ord = A.orders.filter(o => ['open', 'partial', 'pending'].includes(o.status));
    html += p(t('hb.a.v', {m: t('market.' + m), v: cash(equity(A, mk), m), c: cash(A.cash, m), s: cash(A.start, m)}));
    if (hold.length) html += table([t('hb.a.hold'), t('hb.t.qty'), t('hb.price'), t('hb.a.pl'), ''], hold.map(([s, x]) => { const w = who(m, s); sells.push(w); const g = (mk[s] - x.avg) * x.qty; return [w.name, String(x.qty), px(mk[s], m), {html: esc(money(g, CURRENCY[m], {sign: true})), cls: cls(g)}, {html: `<button type="button" class="btn sm" data-sell="${sells.length - 1}">${esc(t('hb.a.sell'))}</button>`}]; }), t('hb.a.hold'));
    if (ord.length) html += table([t('hb.a.ord'), t('hb.t.qty'), t('hb.price'), ''], ord.map(o => { cancels.push({m, o, w: who(m, o.sym)}); return [`${who(m, o.sym).name}, ${t(o.side === 'buy' ? 'hb.a.buy' : 'hb.a.sell')}`, String(+(o.qty - o.filled).toFixed(6)), o.limit || o.trigger ? px(o.limit || o.trigger, m) : '–', {html: `<button type="button" class="btn sm" data-cancel="${cancels.length - 1}">${esc(t('hb.a.can'))}</button>`}]; }), t('hb.a.ord'));
  }
  if (!sells.length && !cancels.length) html += p(t('hb.a.none'));
  return {html, bind: el => el.addEventListener('click', async e => { const s = e.target.closest('[data-sell]'), c = e.target.closest('[data-cancel]'); if (s) { const w = sells[+s.dataset.sell]; said(t('hb.a.sell') + ' ' + w.name); run({kind: 'close', who: w}); } if (c) { c.disabled = true; const x = cancels[+c.dataset.cancel], r = await PC.cancelOrder(x.m, x.o.id); if (r.error) await import('../pages/trade.js'); toEnd(bot({html: p(r.error ? t('hb.t.bad', {e: why([r.error])}) : t('hb.a.canc', {n: x.w.name}))})); } }), next: [{label: t('hb.a.more'), do: {kind: 'trade'}}, ...asQ([Q.term('stopLoss'), Q.safe()])]};
}
function reset(m) { const s = START[m], n = t('market.' + m); return {html: p(t('hb.r.q', {m: n, s: cash(s, m)})), acts: [{label: t('hb.r.go'), icon: 'trash', kind: 'danger', run: async () => { const r = await PC.resetAccount(m, s); return {html: p(r?.error ? t('hb.t.bad', {e: r.error}) : t('hb.r.done', {m: n, s: cash(s, m)})), next: [{label: t('hb.a.more'), do: {kind: 'trade'}}]}; }}, {label: t('hb.t.no'), run: () => p1(t('hb.kept'))}]}; }

// ---------------------------------------------------------------- live prices, news, names, the 3D market
function prices(w) {
  if (w?.market === 'demo') return {html: h(t('hb.live1', {n: w.name})) + big(px(quote(w.sym)?.price, 'demo')) + small(t('hb.live.demo')), next: [{label: t('hb.a.buy') + ' ' + w.name, do: {kind: 'trade', side: 'buy', who: w}}]};
  const syms = (w ? [w.sym] : cryptoSyms().filter(rowOf).slice(0, 13)), snap = s => D.market?.crypto?.find(c => c.sym === s), on1 = ['live', 'rest'].includes(feed.state);
  const row = s => { const q = quote(s), c = snap(s), v = on1 && q ? q.price : c?.price, g = on1 && q?.open24 ? q.price / q.open24 - 1 : c?.chg != null ? c.chg / 100 : null; return {v, g}; };
  const draw = () => syms.map(s => { const {v, g} = row(s); return `<tr data-s="${esc(s)}"><td>${esc(rowOf(s)?.name || s)}</td><td>${esc(v ? px(v, 'crypto') : '–')}</td><td class="${cls(g)}">${esc(g == null ? '–' : pct(g * 100, 2))}</td></tr>`; }).join('');
  return {html: h(w ? t('hb.live1', {n: w.name}) : t('hb.live')) + `<div class="scrollx hbtbl"><table class="tbl4"><thead><tr><th></th><th>${esc(t('hb.price'))}</th><th>${esc(t('hb.24h'))}</th></tr></thead><tbody data-live>${draw()}</tbody></table></div>` + small(on1 ? t('hb.live.n') : t('hb.live.snap', {d: D.engine ? day(D.engine.built_at * 1000) : '–'})),
    bind: el => { const tb = el.querySelector('[data-live]'); live.forEach(clearInterval); live = [setInterval(() => { if (!tb.isConnected) { live.forEach(clearInterval); return; } if (!document.hidden && !root.hidden && ['live', 'rest'].includes(feed.state)) tb.innerHTML = draw(); }, 2000)]; },
    next: w ? [{label: t('hb.a.buy') + ' ' + w.name, do: {kind: 'trade', side: 'buy', who: w}}, {label: t('hb.c.px', {n: w.name}), do: {kind: 'company', who: w, data: true, years: 5}}, ...asQ([Q.crash(w)])] : ['BTC', 'ETH', 'SOL'].map(rowOf).filter(Boolean).map(x => ({label: t('hb.c.px', {n: x.name}), do: {kind: 'company', who: x, data: true, years: 5}}))};
}
function news(w) {
  const all = D.engine?.desks?.news?.items || [], l = all.filter(x => (!w || x.sym === w.sym) && !/prediction market|price (at|range on) |\bbtc \d+ min\b/i.test(x.title) && /^https:\/\//.test(x.link || '') && (!education() || rowOf(x.sym)?.market !== 'india')).sort((a, b) => a.time < b.time ? 1 : -1).slice(0, 6);
  if (!l.length) return {html: p(t('hb.news.0', {n: w?.name || t('market.crypto')})), next: w ? coQ(w).slice(w.market === 'india' ? 0 : 1) : [{label: t('hb.news'), do: {kind: 'news'}}]};
  return {html: h(w ? t('hb.news1', {n: w.name}) : t('hb.news')) + `<ul class="hbnews">${l.map(x => { const [tt, src] = [x.title.replace(/ - [^-]+$/, ''), x.title.match(/ - ([^-]+)$/)?.[1] || x.source]; return `<li><a href="${esc(x.link)}" target="_blank" rel="noopener noreferrer">${esc(tt)}</a><span>${esc(src)}, ${esc(day(Date.parse(x.time)))}</span></li>`; }).join('')}</ul>` + small(t('hb.news.n', {d: day((D.engine?.built_at || 0) * 1000)})), next: [{label: t('hb.live'), do: {kind: 'live'}}, w && {label: t('hb.c.px', {n: w.name}), do: {kind: 'company', who: w, data: true, years: 5}}]};
}
/** Shares of one industry, or below a price. The price is the last one we may show, at least 30 days old. */
function shareList({sector, under}) {
  const P = panels().india, l = P.syms.filter(r => under ? true : r.sector === sector).map(r => { const R = priceRows(P, r.sym, 5), v = R.at(-1)?.[1], y = R.length > 12 ? v / R.at(-13)[1] - 1 : null, f = R.length >= 60 ? v / R[0][1] - 1 : null; return {w: {sym: r.sym, market: 'india', name: r.name}, v, y, f, d: R.at(-1)?.[0]}; }).filter(x => x.v && (!under || x.v < under)).sort((a, b) => under ? a.v - b.v : (b.f ?? -9) - (a.f ?? -9)), cap = under ? t('hb.sec.u', {p: px(under, 'india')}) : t('hb.sec', {s: sector});
  const c = v => ({html: esc(v == null ? '–' : P1(v)), cls: cls(v)});
  if (!l.length) return {html: p(t('hb.sec.0')), next: [{label: t('hb.c.can'), do: {kind: 'can'}}]};
  return {html: h(cap) + table(['', t('hb.price'), t('hb.sec.1'), t('hb.sec.5')], l.map(x => [x.w.name, px(x.v, 'india'), c(x.y), c(x.f)]), cap) + small(t('hb.sec.n', {d: dayName(l[0].d), k: P.syms.length}) + (under ? ' ' + t('hb.sec.low') : '')), next: l.slice(0, 3).flatMap(x => coQ(x.w).slice(0, 1))};
}
function everyName() {
  const PN = panels(), l = [...PN.india.syms.map(r => ({sym: r.sym, market: 'india', name: r.name})), ...PN.crypto.syms.map(r => ({sym: r.sym, market: 'crypto', name: r.name}))].sort((a, b) => a.name.localeCompare(b.name));
  return {html: p(t('hb.names', {k: PN.india.syms.length, c: PN.crypto.syms.length})) + `<div class="hbnames">${l.map((w, i) => `<button type="button" class="chipbtn" data-w="${i}">${esc(w.name)}</button>`).join('')}</div>`, bind: el => el.addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b) { const w = l[+b.dataset.w]; said(w.name); run({kind: 'ask', do: {kind: 'about', who: w}}); } })};
}
let city = null;
async function map3d(a) {
  const m = a.who?.market === 'crypto' ? 'crypto' : 'india', H = await loadHistory(m); city?.stop(); city = null; root.querySelectorAll('.hbcity').forEach(x => x.remove());
  return {html: p(t('hb.map')) + '<div class="hbcity"></div>', bind: el => {
    const box = el.querySelector('.hbcity'); try { city = mountCity(box, H, {auto: false}); } catch (e) { city = null; }
    if (!city) { el.firstElementChild.textContent = t('hb.map.x'); const L = H.dates.length - 1; box.outerHTML = table(['', t('hb.price'), '12m'], H.syms.map(r => [r.name, px(r.c[L], m), r.c[L - 12] ? {html: esc(P1(r.c[L] / r.c[L - 12] - 1)), cls: cls(r.c[L] - r.c[L - 12])} : '–']), t('hb.map')); return; }
    if (a.at != null && a.at >= 0) city.seek(Math.max(0, a.at - 2)), setTimeout(() => city?.seek(a.at, true), 900); if (a.who && a.who.sym !== 'INDEX') city.focus(a.who.sym);
  }, next: asQ([Q.covid(), Q.best(), Q.worst()])};
}

// ---------------------------------------------------------------- settings, data, trouble
async function change(patch) { const s = setSettings({...patch, onboarded: true}), M = await import('../main.js'); M.applySettings(s); M.rerender(); words(); return {html: p(t('hb.set.ok')), next: [{label: t('hb.c.set'), do: {kind: 'settings'}}]}; }
function options(only) {
  const rows = [['lang', 'hb.s.lang', LANGS], ['theme', 'hb.s.theme', [['dark', t('hb.dark')], ['light', t('hb.light')]]], ['mode', 'hb.s.mode', LEVELS.map(l => [l, t('mode.' + l)])], ['motion', 'hb.s.motion', [['full', t('hb.on')], ['reduced', t('hb.off')]]], ['explain', 'hb.s.explain', [[true, t('hb.on')], [false, t('hb.off')]]]].filter(r => !only || r[0] === only), draw = () => rows.map(([k, l, o]) => `<div class="hbset"><b>${esc(t(l))}</b><div>${o.map(([v, n]) => `<button type="button" class="chipbtn" data-k="${k}" data-v="${v}" aria-pressed="${settings()[k] === v}">${esc(n)}</button>`).join('')}</div></div>`).join('');
  return {html: p(t('hb.set')) + `<div data-opts>${draw()}</div>`, bind: el => el.querySelector('[data-opts]').addEventListener('click', async e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k, v = k === 'explain' ? b.dataset.v === 'true' : b.dataset.v; await change({[k]: v}); el.querySelector('[data-opts]').innerHTML = draw(); toast(esc(t('hb.set.ok')), 'ok', 1800); })};
}
function mydata(wipe) {
  const kb = Math.max(1, Math.round(JSON.stringify(backup()).length / 1024)), erase = () => ({html: p(t('hb.d.sure')), acts: [{label: t('hb.d.yes'), icon: 'trash', kind: 'danger', run: () => { eraseAll(); location.hash = '#/home'; location.reload(); }}, {label: t('hb.d.no'), run: () => p1(t('hb.kept'))}]}); if (wipe) return erase();
  return {html: p(t('hb.d', {k: kb})), acts: [{label: t('hb.d.dl'), icon: 'dl', once: false, run: () => saveFile(`tradomania-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(backup()), 'application/json')}, {label: t('hb.d.wipe'), icon: 'trash', once: false, run: erase}]};
}
async function fix(w) {
  const gl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } })(), st = (() => { try { localStorage.setItem('t2:probe', '1'); localStorage.removeItem('t2:probe'); return true; } catch (e) { return false; } })(), hist = await loadHistory('india').then(() => true, () => false);
  const l = [['net', navigator.onLine], ['data', !!D.engine && !D.error], ['hist', hist], ['feed', ['live', 'rest'].includes(feed.state)], ['store', st], ['gl', gl]], ok = l.every(x => x[1]);
  const extra = w ? await work({kind: 'ask', do: {kind: 'about', who: w}}) : null;
  return {html: p(t('hb.f')) + `<ul class="hbchk">${l.map(([k, v]) => `<li class="${v ? 'ok' : 'no'}">${icon(v ? 'check' : 'warn')}<span>${esc(t('hb.f.' + k))}: ${esc(t(v ? 'hb.f.ok' : 'hb.f.no'))}</span></li>`).join('')}</ul>` + p(t(ok ? 'hb.f.good' : 'hb.f.bad')) + (extra ? p(t('hb.f.mean', {n: w.name})) + extra.html : ''), bind: extra?.bind,
    acts: [{label: t('hb.f.load'), icon: 'refresh', once: false, run: async () => { await loadSnapshot(true); await Promise.all([loadHistory('india'), loadHistory('crypto')]); (await import('../main.js')).rerender(); return p1(t(D.error ? 'hb.nodata' : 'hb.f.loaded')); }}, {label: t('hb.f.re'), run: () => { location.reload(); }}], next: extra ? extra.next : starters().slice(0, 3)};
}

// ---------------------------------------------------------------- lessons, bot tests, knowledge
function lesson(id) {
  const L = LESSONS.find(x => x.id === id), done = learnState().done; if (!L) return {html: p(t('hb.l')), next: [...LESSONS.filter(x => !done[x.id]), ...LESSONS.filter(x => done[x.id])].slice(0, 6).map(x => ({label: tri(x.title), do: {kind: 'lesson', id: x.id}}))};
  return {html: '<div data-l></div>', bind: el => {
    const box = el.querySelector('[data-l]'); let i = 0, q = 0, score = 0, off = null;
    const btn = (l, f) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm primary'; b.innerHTML = esc(l) + icon('right'); b.onclick = f; const r = document.createElement('div'); r.className = 'hbacts'; r.append(b); box.append(r); return b; };
    const slide = async () => {
      try { off?.(); } catch (e) { /* the widget is gone already */ } off = null; const s = L.slides[i], k = i;
      box.innerHTML = `<p class="small muted">${esc(tri(L.title))} · ${esc(t('hb.l.part', {i: i + 1, n: L.slides.length}))}</p>` + h(tri(s.h)) + p(tri(s.p)) + (s.widget ? '<div class="hbwid"></div>' : ''); btn(t('c.next'), () => { if (++i < L.slides.length) slide(); else ask(); toEnd(el); });
      if (s.widget) { const M = await import('../pages/learn.js'); const w = box.querySelector('.hbwid'); if (w && k === i) off = M.WIDGETS[s.widget](w); }
    };
    const ask = () => {
      try { off?.(); } catch (e) { /* as above */ } off = null; const Z = L.quiz[q];
      box.innerHTML = `<p class="small muted">${esc(t('hb.l.q', {i: q + 1, n: L.quiz.length}))}</p>` + h(tri(Z.q)) + `<div class="quiz">${Z.a.map((x, k) => `<button type="button" data-k="${k}">${esc(tri(x))}</button>`).join('')}</div>`;
      box.querySelector('.quiz').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b || box.querySelector('.right')) return; const ok = +b.dataset.k === Z.right; if (ok) score++; else b.classList.add('wrong'); box.querySelector(`[data-k="${Z.right}"]`).classList.add('right'); box.insertAdjacentHTML('beforeend', p(tri(Z.why))); btn(t('c.next'), () => { if (++q < L.quiz.length) return ask(); saveLesson(L.id, score); const n = LESSONS[LESSONS.indexOf(L) + 1]; box.innerHTML = p(t('hb.l.done', {s: score, n: L.quiz.length})); toEnd(bot({html: p(t('hb.thanks').split(/[.।] /).at(-1)), next: [n && {label: t('hb.l.do', {n: tri(n.title)}), do: {kind: 'lesson', id: n.id}}, {label: t('hb.a.more'), do: {kind: 'trade'}}]})); }).focus({preventScroll: true}); });
    };
    slide();
  }};
}
async function testBot(text) {
  await import('../pages/studio.js');   // the names of the rules
  const x = parse(text, settings().homeMarket === 'crypto' ? 'crypto' : 'india'), m = x.market, P = await loadHistory(m), cant = x.cant.map(k => t('st.x.' + k)); if (x.empty) { want = {rule: true}; return {html: p(t('hb.bt.empty')) + cant.map(p).join(''), next: TRY[m].map(z => ({label: tri(z.say), do: {kind: 'bot', text: tri(z.say)}}))}; }
  const L = P.dates.length - 1, f = firstMonth(P), rs = [runRule(P, P.fee, x.rule, f, L, P.capital), equalWeight(P, P.fee, f, L, P.capital), indexHold(P, f, L, P.capital)], S = rs.map(stats), ix = m === 'india' ? 'Nifty 50' : 'Bitcoin', nm = [t('hb.bt.you'), t('hb.bt.eq'), ix], c = v => cashOf(v, m), R = x.rule;
  const read = [R.votes.map(k => t('st.v.' + k)).join(' + '), t('st.n', {n: R.n}), ...['regime', 'trend', 'up'].filter(k => R[k]).map(k => t('st.' + k))].join(', '), ser = [2, 1, 0].map(i => ({name: nm[i], col: ['var(--cy)', 'var(--am)', 'var(--text3)'][i], pts: rs[i].curve}));
  return {html: h(t('hb.bt', {f: when(P.dates[f]), l: when(P.dates[L])})) + p(t('hb.bt.read', {r: read})) + cant.map(p).join('') + big(`${c(P.capital)} → ${c(rs[0].curve.at(-1)[1])}`) + table(['', t('hb.bt.y'), t('hb.bt.f')], S.map((s, i) => [nm[i], P1(s.cagr), P1(-s.max_dd)]), t('hb.bt.you')) + lines(ser, c, t('hb.bt.you'), 220, W) + p(t(S[0].cagr > S[1].cagr ? 'hb.bt.win' : 'hb.bt.lose')) + small(t('hb.bt.n')), bind: el => bindLines(el.querySelector('[data-lines]'), ser, c), next: [...TRY[m].slice(1, 3).map(z => ({label: tri(z.say), do: {kind: 'bot', text: tri(z.say)}})), ...asQ([Q.term('backtest'), Q.bot()])]};
}
const DATED = ['demat', 'ipo', 'dividend', 'settlement', 'circuit', 'preopen', 'fno', 'expiry', 'scam', 'complaint', 'tax', 'cryptolegal', 'algo', 'withdraw', 'gold', 'mf', 'psychology', 'setoff', 'nri', 'minor', 'earn', 'giftnifty', 'ppf', 'contact', 'cdsl'], TOO = {oi: 'option', vix: 'oi', hedge: 'option', promoter: 'mcap', insider: 'scam', giftnifty: 'preopen', cdsl: 'demat', sizing: 'psychology', macro: 'whymove', ppf: 'fd', facevalue: 'split', career: 'earn', earn: 'howmuch', nri: 'demat', minor: 'demat', setoff: 'tax', contact: 'complaint', overfit: 'algo', ltp: 'orders', pe: 'roe', roe: 'pe', fno: 'option', option: 'expiry', ipo: 'demat', demat: 'howbuy', howbuy: 'demat', tax: 'settlement', scam: 'complaint', complaint: 'scam', wallet: 'cryptolegal', cryptolegal: 'wallet', mf: 'etf', etf: 'mf', margin: 'short', psychology: 'howmuch', howmuch: 'diversify', dividend: 'split', split: 'buyback', circuit: 'notfilled', levels: 'patterns', patterns: 'indicators', indicators: 'analysis', analysis: 'readpnl', readpnl: 'pe'};
async function signIn() {
  if (!(CFG.supabaseUrl && CFG.supabaseAnonKey)) return {html: h(t('hb.sign')) + p(t('hb.sign.no')), next: [{label: t('hb.d.dl'), do: {kind: 'mydata'}}, {label: tri(KB.privacy.n), do: {kind: 'kb', id: 'privacy'}}]};
  const B = await import('../core/backend.js'); return {html: h(t('hb.sign')) + '<div data-acc></div>', bind: el => B.renderAccount(el.querySelector('[data-acc]'))};
}
async function knowledge(a) {
  const e = KB[a.id], w = a.who?.market === 'india' ? a.who : null, id = a.id; let extra = '';
  if (w && ['pe', 'roe', 'dividend', 'mcap', 'split', 'buyback'].includes(id)) { const R = id === 'roe' ? results((await loadResults().catch(() => null))?.syms[w.sym], 1) : null, y = R?.years[0]; extra = p(y?.eq > 0 && y.np != null ? t('hb.kb.roe', {n: w.name, r: pct(y.np / y.eq * 100, 1, false), d: when(y.d)}) : t('hb.kb.nofig', {n: w.name})); }
  const more = {today: [{label: t('hb.live'), do: {kind: 'live'}}, ...asQ([Q.best(), Q.worst()])], sizing: [{label: t('hb.c.size'), q: 'entry 500 stop 480 risk 1000'}], earn: asQ([Q.whatif(rowOf('TITAN')), Q.crash(rowOf('INDEX') || rowOf('TITAN'))]), career: [{label: t('hb.a.more'), do: {kind: 'trade'}}], minor: [{label: t('hb.a.more'), do: {kind: 'trade'}}], overfit: [{label: t('hb.c.test'), do: {kind: 'botask'}}], app: [{label: t('hb.c.can'), do: {kind: 'can'}}], contact: [{label: t('hb.c.fix'), do: {kind: 'fix'}}], setoff: [{label: t('hb.c.tax'), q: 'tax on 50000 profit'}], tax: [{label: t('hb.c.tax'), q: 'tax on 50000 profit'}, {label: t('hb.k.tax.c'), q: 'tax on 50000 crypto profit'}], margin: [{label: t('hb.c.size'), q: 'entry 500 stop 480 risk 1000'}], readpnl: coQ(rowOf('TCS')).slice(0, 1), algo: [{label: t('hb.c.test'), do: {kind: 'botask'}}], howbuy: [{label: t('hb.a.more'), do: {kind: 'trade'}}], notfilled: [{label: t('hb.a.show'), do: {kind: 'port'}}], privacy: [{label: t('hb.d.dl'), do: {kind: 'mydata'}}], cryptolegal: [{label: t('hb.a.more'), do: {kind: 'trade'}}], analysis: coQ(rowOf('TITAN')).slice(0, 1), psychology: [{label: t('hb.k.rec', {p: '50%', u: '100%'}), q: 'recover 50% loss'}], tradomania: [{label: t('hb.c.can'), do: {kind: 'can'}}], broker: [{label: t('hb.c.fees'), q: 'charges on 100 shares bought at 250 sold at 262'}]}[id] || [];
  return {html: h(tri(e.n)) + extra + p(tri(e.a)) + (id === 'privacy' && canAsk() ? p(t('hb.ai.priv')) : '') + (DATED.includes(id) ? small(t('hb.kb.chk', {d: dayName(CHECKED)})) : ''), next: [...(w ? coQ(w) : []), ...more, TOO[id] && {label: tri(KB[TOO[id]].n), do: {kind: 'kb', id: TOO[id]}}].slice(0, 4)};
}

// ---------------------------------------------------------------- open questions, where Claude is on offer
const MAY = ['company', 'pnlcmp', 'rank', 'calc', 'live', 'news', 'names', 'map', 'lesson', 'kb', 'ask', 'bot'], CFG = window.TRADOMANIA_CONFIG || {};
const canAsk = () => !!sample || !!(CFG.helpAi && CFG.supabaseUrl && CFG.supabaseAnonKey);
/** Claude's answer as {say, show}, {busy} when it has to wait, or null. */
async function claude(text) {
  const PN = panels(), past = [...log.querySelectorAll('.hbm.me')].slice(-4, -1).map(x => x.textContent), q = {text: text.slice(0, MAX_QUESTION), past, lang: getLang()};
  if (sample) {
    const all = [...PN.india.syms, ...PN.crypto.syms].map(r => r.name);
    try { return readAnswer(await sample.json(RULES(all) + '\n\n' + askFor({...q, today: new Date().toISOString().slice(0, 10)}) + '\n' + FORMAT, {modelTier: 'default', cache: false})); }
    catch (e) { if (e?.code === 'not_granted') sample = null; return e?.code === 'rate_limited' ? {busy: true} : null; }
  }
  const r = await (await import('../core/backend.js')).askHelp(q);
  return r?.error === 'rateLimit' ? {busy: true} : r?.error === 'signIn' ? {signIn: true} : readAnswer(r);
}
async function openQuestion(text) {
  const r = await claude(text); if (!r) return null;
  if (r.busy) return {...lost(text), html: p(t('hb.ai.busy'))};
  if (r.signIn) { const B = await import('../core/backend.js'); return {...lost(text), html: p(t('hb.ai.sign')) + '<div data-acc></div>', bind: el => B.renderAccount(el.querySelector('[data-acc]'))}; }
  // what it asks to show goes through the same rules as a visitor's words, and only things that change nothing are allowed
  const a = r.show ? understand(r.show, panels(), {}) : null, more = a && MAY.includes(a.kind) ? await work(a, '').catch(() => null) : null;
  return {html: r.say.split(/\n+/).map(p).join('') + small(t('hb.ai.by')) + (more ? more.html : ''), bind: more?.bind, acts: more?.acts, next: more?.next || lost(text).next};
}
