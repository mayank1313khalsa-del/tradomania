// Tradomania: app shell, router, top bar, menu (with More on phones), settings toggles and the "Explain simply" layer.
import {t, setLang, getLang, onLang, LANGS} from './core/i18n.js';
import {settings, setSettings, on, LEVELS} from './core/store.js';
import {D, loadSnapshot, startPolling, startCrypto, startDemo, feed, newestStockDay, engineAgeMs} from './core/data.js';
import {nseStatus, fmtIST, fmtDateIST} from './core/clock.js';
import {icon} from './ui/icons.js';
import {sheet, sheetHead, toast, $, closeSheets} from './ui/dom.js';
import {ago, esc} from './core/util.js';
import {explainTerm} from './content/glossary.js';
import {paperBoot} from './core/paperctl.js';
import './ui/askbar.js';
import {loadHistory} from './core/five.js';

const ROUTES = {
  home: () => import('./pages/home.js'), discover: () => import('./pages/discover.js'), intelligence: () => import('./pages/intelligence.js'),
  analysis: () => import('./pages/analysis.js'), autopilot: () => import('./pages/autopilot.js'), trade: () => import('./pages/trade.js'),
  lab: () => import('./pages/lab.js'), portfolio: () => import('./pages/portfolio.js'), learn: () => import('./pages/learn.js'),
  map: () => import('./pages/map.js'), five: () => import('./pages/five.js'), plans: () => import('./pages/plans.js'), studio: () => import('./pages/studio.js'),
  settings: () => import('./pages/settings.js'), health: () => import('./pages/health.js'), help: () => import('./pages/help.js')
};
// What the menu shows at each level. The first four sit in the phone tab bar; everything else, including the
// tools of higher levels, opens from More, so no page is ever locked away.
const ALL = {home: ['home', 'nav.home'], map: ['data', 'nav.map', 'nav.map.s'], five: ['target', 'nav.five'], studio: ['ai', 'nav.studio', 'nav.studio.s'], trade: ['trade', 'nav.trade', 'nav.trade.s'], learn: ['learn', 'nav.learn'],
  discover: ['discover', 'nav.discover'], intelligence: ['network', 'nav.intelligence'], portfolio: ['portfolio', 'nav.portfolio'], autopilot: ['pilot', 'nav.autopilot'], lab: ['lab', 'nav.lab'],
  plans: ['spark', 'nav.plans'], settings: ['settings', 'nav.settings'], health: ['pulse', 'nav.health'], help: ['chat', 'nav.help']};
const MENU = {beginner: ['home', 'map', 'five', 'studio', 'trade', 'learn'], intermediate: ['home', 'map', 'five', 'studio', 'trade', 'discover', 'intelligence', 'portfolio', 'learn'],
  elite: ['home', 'map', 'five', 'studio', 'trade', 'discover', 'intelligence', 'lab', 'autopilot', 'portfolio', 'learn']};
const FOOT = {beginner: ['help', 'plans', 'settings'], intermediate: ['help', 'plans', 'settings'], elite: ['help', 'plans', 'settings', 'health']};
const NAV_OF = {analysis: 'intelligence'};   // a page that belongs to a section shown under another name
// links from older pages keep working
const LEGACY = {picks: 'home', book: 'portfolio/engine', desks: 'intelligence', market: 'discover', search: 'discover', planner: 'analysis', rules: 'settings', claude: 'intelligence',
  engine: 'intelligence', academy: 'learn', trust: 'health', system: 'health', strategy: 'lab', bot: 'studio', bots: 'studio', city: 'map'};

let cleanup = null, current = '', navSeq = 0, helpBot = null;
/** The help bot loads on the first click, so it costs nothing until someone needs it. */
export async function openHelp(text) {
  try { helpBot = await import('./ui/helpbot.js'); helpBot.openHelp(text); } catch (e) { console.warn(e); toast(esc(t('data.failed', {e: 'help bot'})), 'err'); }
}
const view = () => $('#view');

export function applySettings(s = settings()) {
  const r = document.documentElement;
  r.dataset.theme = s.theme; r.dataset.mode = s.mode; r.dataset.motion = s.motion === 'reduced' ? 'reduced' : 'full';
  r.dataset.explain = s.explain ? 'on' : 'off';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', s.theme === 'light' ? '#f7f6f2' : '#08090d');
  if (getLang() !== s.lang) setLang(s.lang);
}

const navLink = (r, wide) => { const [ic, k, sk] = ALL[r]; return `<a href="#/${r}" data-r="${r}" class="${wide ? 'wide' : ''}">${icon(ic)}${sk ? `<span class="full">${esc(t(k))}</span><span class="short">${esc(t(sk))}</span>` : `<span>${esc(t(k))}</span>`}</a>`; };
export function setLevel(l) {
  if (!LEVELS.includes(l)) return;
  const ns = setSettings({mode: l, onboarded: true}); applySettings(ns); rerender();
  toast(esc(t('lv.set', {l: t('mode.' + l)})), 'info', 2800);
}
export const levelCards = cur => `<div class="levels">${LEVELS.map((l, i) => `<button type="button" class="level" data-level="${l}" aria-pressed="${cur === l}"><span class="bars" aria-hidden="true">${[8, 15, 24].map((h, k) => `<i class="${k <= i ? 'f' : ''}" style="height:${h}px"></i>`).join('')}</span><b>${esc(t('mode.' + l))}</b><span>${esc(t(`lv.${l}.s`))}</span></button>`).join('')}</div>`;
function levelSheet() { sheet(sheetHead(t('lv.title')) + levelCards(settings().mode)); }

function shell() {
  const s = settings();
  document.body.innerHTML = `
  <a href="#view" class="sr" style="position:absolute;left:8px;top:8px;z-index:100">Skip to content</a>
  <div class="app">
    <header class="topbar">
      <a class="brand" href="#/home" aria-label="Tradomania home"><span class="logo">${icon('candle')}</span><b>Tradomania</b></a>
      <button type="button" class="topask" data-ask>${icon('search')}<span>${esc(t('as.top'))}</span><kbd class="kbd">${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl '}K</kbd></button>
      <div class="statuspill" id="statuspill" aria-live="off"></div>
      <div class="modeswitch" role="group" aria-label="${esc(t('mode.label'))}" id="modesw">
        ${LEVELS.map(l => `<button type="button" data-mode="${l}" aria-pressed="${s.mode === l}">${esc(t('mode.' + l))}</button>`).join('')}
      </div>
      <button type="button" class="levelbtn" id="levelbtn" aria-haspopup="dialog" aria-label="${esc(t('lv.title'))}">${esc(t('mode.' + s.mode))}${icon('chevron')}</button>
      <button type="button" class="iconbtn" id="askbtn" data-ask aria-label="${esc(t('as.btn'))}">${icon('search')}</button>
      <button class="iconbtn" id="langbtn" aria-label="Language">${icon('globe')}</button>
      <button class="iconbtn" id="themebtn" aria-label="Theme">${icon(s.theme === 'light' ? 'moon' : 'sun')}</button>
      <a class="iconbtn setbtn" href="#/settings" aria-label="${esc(t('nav.settings'))}">${icon('settings')}</a>
    </header>
    <nav class="tabbar" aria-label="Main">${MENU[s.mode].map((r, i) => navLink(r, i > 3)).join('')}
      <span class="navsep wide" role="separator"></span>${FOOT[s.mode].map(r => navLink(r, true)).join('')}
      <button type="button" class="morebtn" id="morebtn" aria-haspopup="dialog">${icon('more')}<span>${esc(t('nav.more'))}</span></button></nav>
    <main id="view" tabindex="-1"></main>
  </div>
  <div class="fabs"><button type="button" class="explainfab" id="explainfab" aria-pressed="${s.explain}" aria-label="${esc(t('explain.btn'))}">${icon('bulb')}<span>${esc(t('explain.btn'))}</span></button>
  <button type="button" class="helpfab" id="helpfab" aria-label="${esc(t('hb.open'))}">${icon('chat')}<span>${esc(t('nav.help'))}</span></button></div>`;
  $('#helpfab').addEventListener('click', () => openHelp());
  $('#modesw').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) setLevel(b.dataset.mode); });
  $('#levelbtn').addEventListener('click', levelSheet);
  $('#themebtn').addEventListener('click', () => { const ns = setSettings({theme: settings().theme === 'light' ? 'dark' : 'light'}); applySettings(ns); $('#themebtn').innerHTML = icon(ns.theme === 'light' ? 'moon' : 'sun'); });
  $('#langbtn').addEventListener('click', langSheet);
  $('#morebtn').addEventListener('click', moreSheet);
  $('#explainfab').addEventListener('click', () => { const ns = setSettings({explain: !settings().explain}); applySettings(ns); $('#explainfab').setAttribute('aria-pressed', ns.explain); toast(t(ns.explain ? 'explain.on' : 'explain.off'), 'info', 2200); });
  statusPill();
}
export function langSheet() {
  const s = sheet(sheetHead(t('lang.title')) + `<div class="choice">${LANGS.map(([k, l]) => `<button type="button" data-l="${k}" aria-pressed="${k === getLang()}"><span class="em">${k === 'en' ? 'Aa' : k === 'hi' ? 'अ' : 'Hi'}</span><div><b>${l}</b><span>${k === 'en' ? 'English' : k === 'hi' ? 'हिन्दी में' : 'Hindi + English mix'}</span></div></button>`).join('')}</div>`);
  s.el.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (!b) return; const ns = setSettings({lang: b.dataset.l}); applySettings(ns); s.close(); rerender(); });
}

function moreSheet() {
  const m = settings().mode, mine = [...MENU[m].slice(4), ...FOOT[m]], rest = Object.keys(ALL).filter(r => !MENU[m].includes(r) && !FOOT[m].includes(r));
  const row = r => `<a href="#/${r}" data-r="${r}"><span class="em">${icon(ALL[r][0])}</span><div><b>${esc(t(ALL[r][1]))}</b><span>${esc(t('more.' + r))}</span></div></a>`;
  const s = sheet(sheetHead(t('nav.more')) + `<nav aria-label="${esc(t('nav.more'))}"><div class="choice">${mine.map(row).join('')}</div>${rest.length ? `<h3 style="margin:20px 0 10px">${esc(t('more.above'))}</h3><div class="choice">${rest.map(row).join('')}</div>` : ''}</nav>`);
  s.el.addEventListener('click', e => { if (e.target.closest('a[data-r]')) s.close(); });
}
export function statusText() {
  const st = nseStatus(new Date(), newestStockDay() || null);
  const nse = st.open ? `<span class="dot on"></span>${esc(t('status.nseOpen'))}` : `<span class="dot"></span>${esc(t('status.nseClosed'))}${st.phase === 'holiday' ? ', ' + esc(st.holiday) : ''}`;
  const live = feed.state === 'live' || feed.state === 'rest';
  return {st, html: `${nse} <span class="sep" aria-hidden="true"></span> ${esc(fmtIST(new Date()))} IST <span class="sep" aria-hidden="true"></span> <span class="dot ${live ? 'cy' : feed.state === 'offline' ? 'rd' : ''}"></span>${esc(t(live ? 'status.cryptoLive' : 'status.crypto'))}`};
}
function statusPill() { const el = $('#statuspill'); if (el) el.innerHTML = statusText().html; }

// page-wide clicks, bound once (the shell is redrawn when the level or language changes)
document.addEventListener('click', e => {
  const b = e.target.closest('[data-term]'); if (b) { e.preventDefault(); explainTerm(b.dataset.term); return; }
  const l = e.target.closest('[data-level]'); if (l) { closeSheets(); setLevel(l.dataset.level); return; }
  const q = e.target.closest('[data-help]'); if (q) { openHelp(q.dataset.help); return; }
  if (e.target.closest('[data-tour]')) import('./ui/autotour.js').then(m => m.startTour());
});
setInterval(statusPill, 15000);
// the top bar turns solid once the page moves under it; on a phone the two round buttons step aside while reading down
let lastY = 0;
function onScroll() {
  const y = scrollY, c = document.documentElement.classList, f = document.querySelector('.flight:not(.flat)');
  c.toggle('scrolled', y > 16); c.toggle('past', y > 420); c.toggle('flying', !!f && y < f.offsetHeight - innerHeight * .6);
  if (Math.abs(y - lastY) > 10) { c.toggle('down', y > lastY && y > 160); lastY = y; }
}
addEventListener('scroll', onScroll, {passive: true});
// the edge of a card lights up where the pointer is
addEventListener('pointermove', e => {
  const c = e.pointerType === 'mouse' && e.target.closest?.('.card.link,.fcard,.level'); if (!c) return;
  const r = c.getBoundingClientRect(); c.style.setProperty('--mx', e.clientX - r.left + 'px'); c.style.setProperty('--my', e.clientY - r.top + 'px');
}, {passive: true});

async function route() {
  let h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  if (LEGACY[h]) { location.replace('#/' + LEGACY[h]); return; }
  if (h && !h.includes('/') && !ROUTES[h] && /^[A-Z0-9&^.\-]+$/i.test(h)) { location.replace('#/analysis/' + h); return; }   // old "#SYMBOL" links
  const [name, ...rest] = (h || 'home').split('/');
  closeSheets();
  const key = ROUTES[name] ? name : 'home', navKey = NAV_OF[key] || key;
  for (const a of document.querySelectorAll('.tabbar a')) { if (a.dataset.r === navKey) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  const mb = $('#morebtn'); if (mb) { if (!MENU[settings().mode].slice(0, 4).includes(navKey)) mb.setAttribute('aria-current', 'page'); else mb.removeAttribute('aria-current'); }
  const my = ++navSeq;
  let mod;
  try { mod = await ROUTES[key](); }
  catch (e) {
    if (my !== navSeq) return;
    view().innerHTML = `<div class="card" style="margin-top:20px"><h3>${icon('wifi')} This page could not load</h3><p class="muted">Check your connection, then try again. Your practice accounts are safe in this browser.</p><button class="btn" onclick="location.reload()">${icon('refresh')}Try again</button></div>`;
    return;
  }
  if (my !== navSeq) return;   // a newer navigation started while this page was loading
  const v = view(), same = current === key;
  // the old page is closed at the moment the new one is drawn; if two moves come close together, only the last draws
  const swap = () => {
    if (my !== navSeq) return;
    if (typeof cleanup === 'function') { try { cleanup(); } catch (e) {} } cleanup = null;
    v.innerHTML = ''; v.classList.remove('view-enter'); void v.offsetWidth; v.classList.add('view-enter'); cleanup = mod.render(v, rest); onScroll();
  };
  if (!same && current && document.startViewTransition && !document.hidden && settings().motion !== 'reduced' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const tr = document.startViewTransition(swap);
    tr.ready.catch(() => {}); tr.finished.catch(() => {}); tr.updateCallbackDone?.catch(() => {});
  } else swap();
  current = key; document.documentElement.dataset.page = key;
  if (!same) { scrollTo({top: 0, behavior: 'instant'}); v.focus({preventScroll: true}); }
  onScroll();
  document.title = t('nav.' + key) + ' · Tradomania';
}
export const rerender = () => { current = ''; shell(); helpBot?.restore(); route(); };

// A sign-in link from a cloud-accounts email (backend.js) lands with its tokens in the address:
// keep them out of the router and the address bar, and hand them to backend.js.
const CLOUD = (window.TRADOMANIA_CONFIG || {}).supabaseUrl && (window.TRADOMANIA_CONFIG || {}).supabaseAnonKey;
if (CLOUD && /(^#|&)(access_token|error_description|error)=/.test(location.hash)) {
  try { sessionStorage.setItem('t2:authHash', location.hash.slice(1)); } catch (e) { /* private mode: the code still works */ }
  history.replaceState(null, '', location.pathname + location.search + '#/settings');
}

async function boot() {
  applySettings();
  shell();
  onLang(() => {});
  on('data', () => { statusPill(); window.dispatchEvent(new CustomEvent('t2:data')); });
  on('feed', statusPill);
  addEventListener('hashchange', route);
  if (/^#?\/?(home|map|studio|$)/.test(location.hash)) loadHistory('india').catch(() => {});   // the 3D market waits on this file, so ask early
  await loadSnapshot();
  startPolling(); startCrypto(); startDemo();
  paperBoot();
  import('./core/apboot.js').then(m => m.pilot()).catch(e => console.warn('AutoPilot is unavailable:', e));
  if (CLOUD) import('./core/backend.js').then(b => b.boot()).catch(e => console.warn('Cloud accounts are unavailable:', e));
  route();
  if (D.error && !D.engine) toast(esc(t('data.failed', {e: D.error})), 'err', 8000);
  void engineAgeMs; void ago; void fmtDateIST;
}
boot();
