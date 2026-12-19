// UI building blocks: sheets, toasts, confirm dialogs, animated numbers, segmented controls.
import {icon} from './icons.js';
import {esc} from '../core/util.js';
import {t} from '../core/i18n.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const reduced = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- sheet (bottom sheet on phones, dialog on desktop)
let sheetStack = [];
export function sheet(html, {wide = false, onClose, label = ''} = {}) {
  const scrim = document.createElement('div'); scrim.className = 'scrim';
  const el = document.createElement('div'); el.className = 'sheet' + (wide ? ' wide' : '');
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); if (label) el.setAttribute('aria-label', label);
  el.innerHTML = '<div class="grab" aria-hidden="true"></div>' + html;
  const prev = document.activeElement;
  document.body.append(scrim, el);
  document.body.style.overflow = 'hidden';
  const close = () => {
    if (!el.isConnected) return;
    scrim.remove(); el.remove(); sheetStack = sheetStack.filter(s => s !== api);
    if (!sheetStack.length) document.body.style.overflow = '';
    removeEventListener('keydown', key); onClose && onClose(); prev && prev.focus && prev.focus();
  };
  const key = e => { if (e.key === 'Escape' && sheetStack[sheetStack.length - 1] === api) close(); if (e.key === 'Tab') trap(e, el); };
  scrim.addEventListener('click', close);
  el.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  addEventListener('keydown', key);
  // swipe down to dismiss on touch screens
  let y0 = null;
  el.addEventListener('touchstart', e => { if (el.scrollTop <= 0) y0 = e.touches[0].clientY; }, {passive: true});
  el.addEventListener('touchmove', e => { if (y0 != null) { const dy = e.touches[0].clientY - y0; if (dy > 0) el.style.transform = `translateY(${dy}px)`; } }, {passive: true});
  el.addEventListener('touchend', e => { if (y0 == null) return; const dy = (e.changedTouches[0].clientY - y0); y0 = null; if (dy > 110) close(); else el.style.transform = ''; });
  const api = {el, close};
  sheetStack.push(api);
  requestAnimationFrame(() => (el.querySelector('[autofocus]') || el.querySelector('button,input,select,a,[tabindex]'))?.focus({preventScroll: true}));
  return api;
}
// Leaving a page closes its sheets, so a detail panel never sits over the next page.
export function closeSheets() { for (const s of [...sheetStack]) s.close(); }
function trap(e, root) {
  const f = $$('button:not([disabled]),input:not([disabled]),select,textarea,a[href],[tabindex]:not([tabindex="-1"])', root).filter(x => x.offsetParent !== null);
  if (!f.length) return;
  const a = f[0], z = f[f.length - 1];
  if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
  else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
}
export const sheetHead = (title, sub = '') => `<div class="sheethead"><div><h2>${esc(title)}</h2>${sub ? `<p class="muted small" style="margin:4px 0 0">${sub}</p>` : ''}</div><button class="iconbtn" data-close aria-label="${esc(t('c.close'))}">${icon('x')}</button></div>`;

export function confirmBox({title, body, ok = t('c.confirm'), cancel = t('c.cancel'), danger = false}) {
  return new Promise(res => {
    let done = false;
    const s = sheet(`${sheetHead(title)}<div class="muted" style="margin-bottom:16px">${body}</div><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-v="0">${esc(cancel)}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-v="1" autofocus>${esc(ok)}</button></div>`,
      {onClose: () => { if (!done) res(false); }});
    s.el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { done = true; res(b.dataset.v === '1'); s.close(); } });
  });
}

// ---------------------------------------------------------------- toasts
export function toast(msg, kind = 'info', ms = 4200) {
  let root = $('#toasts');
  if (!root) { root = document.createElement('div'); root.id = 'toasts'; root.className = 'toasts'; root.setAttribute('aria-live', 'polite'); document.body.append(root); }
  const el = document.createElement('div'); el.className = 'toast ' + kind;
  el.innerHTML = icon(kind === 'ok' ? 'check' : kind === 'err' ? 'x' : kind === 'warn' ? 'warn' : 'info') + `<div>${msg}</div>`;
  root.append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, ms);
}

// ---------------------------------------------------------------- numbers that count to their value
export function countUp(el, to, fmt = v => Math.round(v).toLocaleString('en-IN'), ms = 900, start) {
  if (!el) return;
  const from = start ?? (+el.dataset.v || 0); el.dataset.v = to;
  if (reduced() || document.hidden || !Number.isFinite(to) || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const step = now => { const k = Math.min(1, (now - t0) / ms), e = 1 - (1 - k) ** 3; el.textContent = fmt(from + (to - from) * e); if (k < 1 && el.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
  setTimeout(() => { if (el.isConnected && +el.dataset.v === to) el.textContent = fmt(to); }, ms + 150);   // frames pause in background tabs: always land on the true value
}
// numbers that are redrawn (a wallet on every price tick) animate from their last shown value, not from zero
const LAST = new Map();
export function animateNumbers(root) {
  for (const el of $$('[data-count]', root)) {
    const to = +el.dataset.count, key = el.dataset.key, fmt = el.dataset.fmt ? FMT[el.dataset.fmt] : undefined;
    countUp(el, to, fmt, 900, key ? (LAST.has(key) ? LAST.get(key) : 0) : undefined);
    if (key) LAST.set(key, to);
  }
}
const FMT = {
  int: v => Math.round(v).toLocaleString('en-IN'),
  inr: v => '₹' + Math.round(v).toLocaleString('en-IN'),
  inr2: v => '₹' + v.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2}),
  usdt: v => v.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' USDT',
  demo: v => 'Ð' + v.toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2}),
  pct1: v => v.toFixed(1) + '%', r2: v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2) + 'R'
};

// ---------------------------------------------------------------- small controls
export const seg = (name, opts, cur, cls = '') => `<div class="seg ${cls}" role="group" data-seg="${name}">${opts.map(([v, l]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${v === cur}">${l}</button>`).join('')}</div>`;
export function onSeg(root, name, fn) {
  root.addEventListener('click', e => {
    const b = e.target.closest(`[data-seg="${name}"] button`); if (!b) return;
    for (const x of b.parentElement.children) x.setAttribute('aria-pressed', x === b);
    fn(b.dataset.v, b);
  });
}
export const rangeFill = el => { const p = (el.value - el.min) / (el.max - el.min) * 100; el.style.setProperty('--p', p + '%'); };
export const info = term => `<button type="button" class="infobtn" data-term="${esc(term)}" aria-label="${esc(t('explain.btn'))}: ${esc(term)}">i</button>`;
export const skel = (h = 18, w = '100%') => `<div class="skeleton" style="height:${h}px;width:${w}"></div>`;
export const empty = (msg, ic = 'info') => `<div class="empty">${icon(ic)}<div>${msg}</div></div>`;
