// Tradomania 3.0: app shell, router, top bar, menu (with More on phones), settings toggles and the "Explain simply" layer.
import {t, setLang, getLang, onLang, LANGS} from './core/i18n.js';
import {settings, setSettings, on} from './core/store.js';
import {D, loadSnapshot, startPolling, startCrypto, startDemo, feed, newestStockDay, engineAgeMs} from './core/data.js';
import {nseStatus, fmtIST, fmtDateIST} from './core/clock.js';
import {icon} from './ui/icons.js';
import {sheet, sheetHead, toast, $, closeSheets} from './ui/dom.js';
import {ago, esc} from './core/util.js';
import {explainTerm} from './content/glossary.js';
import {paperBoot} from './core/paperctl.js';

const ROUTES = {
  home: () => import('./pages/home.js'), discover: () => import('./pages/discover.js'), intelligence: () => import('./pages/intelligence.js'),
  analysis: () => import('./pages/analysis.js'), autopilot: () => import('./pages/autopilot.js'), trade: () => import('./pages/trade.js'),
  lab: () => import('./pages/lab.js'), portfolio: () => import('./pages/portfolio.js'), learn: () => import('./pages/learn.js'),
  settings: () => import('./pages/settings.js'), health: () => import('./pages/health.js')
};
// The eight sections, then Settings and System health. On phones the first four sit in the tab bar and the
// rest open from More; on wider screens every one is in the side bar. [route, icon, label, on the phone bar]
const NAV = [['home', 'home', 'nav.home', 1], ['discover', 'discover', 'nav.discover', 1], ['intelligence', 'network', 'nav.intelligence', 1], ['autopilot', 'pilot', 'nav.autopilot', 0],
  ['trade', 'trade', 'nav.trade', 1, 'nav.trade.s'], ['lab', 'lab', 'nav.lab', 0], ['portfolio', 'portfolio', 'nav.portfolio', 0], ['learn', 'learn', 'nav.learn', 0]];
const NAV2 = [['settings', 'settings', 'nav.settings'], ['health', 'pulse', 'nav.health']];
const NAV_OF = {analysis: 'intelligence'};   // a page that belongs to a section shown under another name
// links from the old site and from 2.0 keep working
const LEGACY = {picks: 'home', book: 'portfolio/engine', desks: 'intelligence', market: 'discover', search: 'discover', planner: 'analysis', rules: 'settings', claude: 'intelligence',
  engine: 'intelligence', academy: 'learn', trust: 'health', system: 'health', strategy: 'lab'};

let cleanup = null, current = '', navSeq = 0;
const view = () => $('#view');

export function applySettings(s = settings()) {
  const r = document.documentElement;
  r.dataset.theme = s.theme; r.dataset.mode = s.mode; r.dataset.motion = s.motion === 'reduced' ? 'reduced' : 'full';
  r.dataset.explain = s.explain ? 'on' : 'off';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', s.theme === 'light' ? '#f4f6fb' : '#060a14');
  if (getLang() !== s.lang) setLang(s.lang);
}

function shell() {
  const s = settings();
  document.body.innerHTML = `
  <a href="#view" class="sr" style="position:absolute;left:8px;top:8px;z-index:100">Skip to content</a>
  <div class="app">
    <header class="topbar">
      <a class="brand" href="#/home" aria-label="Tradomania home"><span class="logo">${icon('candle')}</span><span><b>Tradomania</b><i>3.0</i></span></a>
      <div class="statuspill" id="statuspill" aria-live="off"></div>
      <div class="modeswitch" role="group" aria-label="${esc(t('mode.label'))}" id="modesw">
        <button type="button" data-mode="beginner" aria-pressed="${s.mode === 'beginner'}">${esc(t('mode.beginner'))}</button>
        <button type="button" data-mode="advanced" aria-pressed="${s.mode === 'advanced'}">${esc(t('mode.advanced'))}</button>
      </div>
      <button class="iconbtn" id="langbtn" aria-label="Language">${icon('globe')}</button>
      <button class="iconbtn" id="themebtn" aria-label="Theme">${icon(s.theme === 'light' ? 'moon' : 'sun')}</button>
      <a class="iconbtn" href="#/settings" aria-label="${esc(t('nav.settings'))}">${icon('settings')}</a>
    </header>
    <nav class="tabbar" aria-label="Main">${NAV.map(([r, ic, k, ph, sk]) => `<a href="#/${r}" data-r="${r}" class="${ph ? '' : 'wide'}">${icon(ic)}${sk ? `<span class="full">${esc(t(k))}</span><span class="short">${esc(t(sk))}</span>` : `<span>${esc(t(k))}</span>`}</a>`).join('')}
      <span class="navsep wide" role="separator"></span>${NAV2.map(([r, ic, k]) => `<a href="#/${r}" data-r="${r}" class="wide">${icon(ic)}<span>${esc(t(k))}</span></a>`).join('')}
      <button type="button" class="morebtn" id="morebtn" aria-haspopup="dialog">${icon('more')}<span>${esc(t('nav.more'))}</span></button></nav>
    <main id="view" tabindex="-1"></main>
  </div>
  <button class="explainfab" id="explainfab" aria-pressed="${s.explain}" aria-label="${esc(t('explain.btn'))}">${icon('bulb')}<span>${esc(t('explain.btn'))}</span></button>`;
  $('#modesw').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (!b) return; const ns = setSettings({mode: b.dataset.mode}); applySettings(ns); for (const x of $('#modesw').children) x.setAttribute('aria-pressed', x.dataset.mode === ns.mode); toast(t(ns.mode === 'advanced' ? 'toast.adv' : 'toast.beg'), 'info', 2600); });
  $('#themebtn').addEventListener('click', () => { const ns = setSettings({theme: settings().theme === 'light' ? 'dark' : 'light'}); applySettings(ns); $('#themebtn').innerHTML = icon(ns.theme === 'light' ? 'moon' : 'sun'); });
  $('#langbtn').addEventListener('click', langSheet);
  $('#morebtn').addEventListener('click', moreSheet);
  $('#explainfab').addEventListener('click', () => { const ns = setSettings({explain: !settings().explain}); applySettings(ns); $('#explainfab').setAttribute('aria-pressed', ns.explain); toast(t(ns.explain ? 'explain.on' : 'explain.off'), 'info', 2200); });
  document.addEventListener('click', e => { const b = e.target.closest('[data-term]'); if (b) { e.preventDefault(); explainTerm(b.dataset.term); } });
  statusPill(); setInterval(statusPill, 15000);
}
export function langSheet() {
  const s = sheet(sheetHead(t('lang.title')) + `<div class="choice">${LANGS.map(([k, l]) => `<button type="button" data-l="${k}" aria-pressed="${k === getLang()}"><span class="em">${k === 'en' ? 'Aa' : k === 'hi' ? 'अ' : 'Hi'}</span><div><b>${l}</b><span>${k === 'en' ? 'English' : k === 'hi' ? 'हिन्दी में' : 'Hindi + English mix'}</span></div></button>`).join('')}</div>`);
  s.el.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (!b) return; const ns = setSettings({lang: b.dataset.l}); applySettings(ns); s.close(); rerender(); });
}

const MORE_SUB = {autopilot: 'more.autopilot', lab: 'more.lab', portfolio: 'more.portfolio', learn: 'more.learn', settings: 'more.settings', health: 'more.health'};
function moreSheet() {
  const items = [...NAV.filter(n => !n[3]), ...NAV2];
  const s = sheet(sheetHead(t('nav.more')) + `<nav class="choice" aria-label="${esc(t('nav.more'))}">${items.map(([r, ic, k]) => `<a href="#/${r}" data-r="${r}"><span class="em">${icon(ic)}</span><div><b>${esc(t(k))}</b><span>${esc(t(MORE_SUB[r]))}</span></div></a>`).join('')}</nav>`);
  s.el.addEventListener('click', e => { if (e.target.closest('a[data-r]')) s.close(); });
}
export function statusText() {
  const st = nseStatus(new Date(), newestStockDay() || null);
  const nse = st.open ? `<span class="dot on"></span>${esc(t('status.nseOpen'))}` : `<span class="dot"></span>${esc(t('status.nseClosed'))}${st.phase === 'holiday' ? ', ' + esc(st.holiday) : ''}`;
  const live = feed.state === 'live' || feed.state === 'rest';
  return {st, html: `${nse} <span class="sep" aria-hidden="true"></span> ${esc(fmtIST(new Date()))} IST <span class="sep" aria-hidden="true"></span> <span class="dot ${live ? 'cy' : feed.state === 'offline' ? 'rd' : ''}"></span>${esc(t(live ? 'status.cryptoLive' : 'status.crypto'))}`};
}
function statusPill() { const el = $('#statuspill'); if (el) el.innerHTML = statusText().html; }

async function route() {
  let h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  if (LEGACY[h]) { location.replace('#/' + LEGACY[h]); return; }
  if (h && !h.includes('/') && !ROUTES[h] && /^[A-Z0-9&^.\-]+$/i.test(h)) { location.replace('#/analysis/' + h); return; }   // old "#SYMBOL" links
  const [name, ...rest] = (h || 'home').split('/');
  closeSheets();
  const key = ROUTES[name] ? name : 'home', navKey = NAV_OF[key] || key;
  for (const a of document.querySelectorAll('.tabbar a')) { if (a.dataset.r === navKey) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  const mb = $('#morebtn'); if (mb) { if (NAV.some(n => n[0] === navKey && !n[3]) || NAV2.some(n => n[0] === navKey)) mb.setAttribute('aria-current', 'page'); else mb.removeAttribute('aria-current'); }
  const my = ++navSeq;
  let mod;
  try { mod = await ROUTES[key](); }
  catch (e) {
    if (my !== navSeq) return;
    view().innerHTML = `<div class="card" style="margin-top:20px"><h3>${icon('wifi')} This page could not load</h3><p class="muted">Check your connection, then try again. Your practice accounts are safe in this browser.</p><button class="btn" onclick="location.reload()">${icon('refresh')}Try again</button></div>`;
    return;
  }
  if (my !== navSeq) return;   // a newer navigation started while this page was loading
  if (typeof cleanup === 'function') { try { cleanup(); } catch (e) {} }
  const v = view(), same = current === key;
  const swap = () => { v.innerHTML = ''; v.classList.remove('view-enter'); void v.offsetWidth; v.classList.add('view-enter'); cleanup = mod.render(v, rest); };
  if (!same && document.startViewTransition && !document.hidden && settings().motion !== 'reduced' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const tr = document.startViewTransition(swap);
    tr.ready.catch(() => {}); tr.finished.catch(() => {}); tr.updateCallbackDone?.catch(() => {});
  } else swap();
  current = key;
  if (!same) { scrollTo({top: 0, behavior: 'instant'}); v.focus({preventScroll: true}); }
  document.title = t([...NAV, ...NAV2].find(n => n[0] === key)?.[2] || 'nav.' + key) + ' · Tradomania';
}
export const rerender = () => { current = ''; shell(); route(); };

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
  await loadSnapshot();
  startPolling(); startCrypto(); startDemo();
  paperBoot();
  import('./core/apboot.js').then(m => m.pilot()).catch(e => console.warn('AutoPilot is unavailable:', e));
  if (CLOUD) import('./core/backend.js').then(b => b.boot()).catch(e => console.warn('Cloud accounts are unavailable:', e));
  if (!settings().onboarded) { const m = await import('./pages/onboarding.js'); m.start(); }
  route();
  if (D.error && !D.engine) toast(esc(t('data.failed', {e: D.error})), 'err', 8000);
  void engineAgeMs; void ago; void fmtDateIST;
}
boot();
