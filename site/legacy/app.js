// Tradomania market page. Plain script, no build step.
// Data: data/market.json and data/bars/SYMBOL.json, rebuilt by .github/workflows/live.yml.
// Crypto prices tick live from Binance's public WebSocket when the browser can reach it.
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dp = v => { const a = Math.abs(v); return a >= 1 ? 2 : a >= 0.01 ? 4 : 8; };
const fmt = (v, cur) => v == null || isNaN(v) ? '–' : (cur || '') + Number(v).toLocaleString('en-IN', {minimumFractionDigits: Math.min(dp(v), 4), maximumFractionDigits: dp(v)});
const pct = v => v == null || isNaN(v) ? '–' : (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2) + '%';
const cls = v => v >= 0 ? 'up' : 'dn';
const store = {get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
               set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
const hm = m => { const h = Math.floor(m / 60), mm = m % 60; return (h % 12 || 12) + ':' + String(mm).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); };
const toMin = s => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
const spark = (a, up, w = 110, h = 30) => {
  if (!a || a.length < 2) return '';
  const mn = Math.min(...a), mx = Math.max(...a), r = mx - mn || 1;
  const p = a.map((v, i) => (i / (a.length - 1) * w).toFixed(1) + ',' + (h - 2 - (v - mn) / r * (h - 4)).toFixed(1)).join(' ');
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${p}" fill="none" stroke="var(--${up ? 'up' : 'dn'})" stroke-width="1.6"/></svg>`;
};

let D = null, all = [], live = {}, wsState = 'off';

// ---------- repo link for the install box ----------
const repo = (() => {
  const m = location.hostname.match(/^([^.]+)\.github\.io$/);
  const p = location.pathname.split('/').filter(Boolean)[0];
  return m ? `https://github.com/${m[1]}/${p || m[1] + '.github.io'}` : 'https://github.com/YOUR-NAME/tradomania';
})();
$('install').textContent = `${repo}\n\ninstall skill\n\nThen, in Claude Code:\n/trader-budget set my rules\n/trader-scanner orb`;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-copy]'); if (!b) return;
  const t = $(b.dataset.copy).textContent;
  navigator.clipboard?.writeText(t).then(() => { b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Copy', 1500); }).catch(() => {});
});

// ---------- loading ----------
async function load() {
  try {
    const r = await fetch('../data/market.json?t=' + Date.now(), {cache: 'no-store'});
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    const fresh = !D || d.built_at !== D.built_at;
    D = d;
    if (fresh) { build(); if (plan.sym) planFor(plan.sym, true); }
  } catch (e) {
    if (!D) $('status').textContent = 'Could not load market data. Refresh in a minute.';
  }
  status();
}

function build() {
  all = [
    ...D.indices.map(x => ({...x, kind: 'Indices', group: 'Index', cur: ''})),
    ...D.stocks.map(x => ({...x, kind: 'Stocks', group: x.sector, cur: '₹'})),
    ...D.crypto.map(x => ({...x, kind: 'Crypto', group: 'Crypto', cur: '$'}))
  ];
  for (const x of all) if (live[x.sym] && x.kind === 'Crypto') Object.assign(x, live[x.sym]);
  $('syms').innerHTML = all.filter(x => x.kind !== 'Indices').map(x => `<option value="${esc(x.sym)}">${esc(x.name)}</option>`).join('');
  hero(); render(); sectors(); scanner();
  if (wsState === 'off') connect();
}

function ist() { const n = new Date(); return new Date(n.getTime() + (n.getTimezoneOffset() + 330) * 60000); }
function nseOpen() { const t = ist(), d = t.getDay(), m = t.getHours() * 60 + t.getMinutes(); return d > 0 && d < 6 && m >= 555 && m < 930; }
function status() {
  if (!D) return;
  const age = Math.round((Date.now() / 1000 - D.built_at) / 60);
  const ws = wsState === 'live' ? '<span class="dot live"></span>Crypto live' : 'Crypto from the last update';
  $('status').innerHTML = `<span class="dot"></span>NSE ${nseOpen() ? 'open' : 'closed'} · stocks updated ${age < 1 ? 'just now' : age + ' min ago'} (${esc(D.built_ist)}) · ${ws}`;
}

// ---------- hero ----------
function hero() {
  const n = D.indices.find(x => x.sym === '^NSEI') || D.indices[0];
  if (!n) return;
  const sec = {}; D.stocks.forEach(s => (sec[s.sector] = sec[s.sector] || []).push(s.chg));
  const secs = Object.entries(sec).map(([k, v]) => ({k, v: v.reduce((a, b) => a + b, 0) / v.length, c: v.length})).sort((a, b) => b.v - a.v).filter(s => s.c >= 3);
  const lead = (n.chg >= 0 ? secs.slice(0, 2) : secs.slice(-2).reverse()).map(s => s.k.toLowerCase());
  const lag = (n.chg >= 0 ? secs.slice(-2).reverse() : secs.slice(0, 2)).map(s => s.k.toLowerCase());
  const cap = s => s.replace(/^./, c => c.toUpperCase());
  $('head').textContent = n.chg >= 0
    ? `${cap(lead.join(' and '))} lift the Nifty ${Math.abs(n.chg).toFixed(1)}%; ${lag.join(' and ')} lag`
    : `${cap(lead.join(' and '))} pull the Nifty down ${Math.abs(n.chg).toFixed(1)}%; ${lag.join(' and ')} hold up`;
  const ups = D.stocks.filter(s => s.chg > 0).length;
  $('sub').textContent = `${ups} of ${D.stocks.length} stocks here are up today`;
  $('nifty').innerHTML = `<span class="big">${esc(fmt(n.price))}</span> <b style="font-size:20px">${pct(n.chg)}</b><div class="meta">Nifty 50 today · dashed line is yesterday's close ${esc(fmt(n.prev))}</div>`;
  $('idx').innerHTML = D.indices.filter(x => x !== n).slice(0, 8).map(x => `<div><span>${esc(x.name)}</span><b>${esc(fmt(x.price))}</b><span>${pct(x.chg)}</span></div>`).join('');
  drawHero();
}
const hsvg = $('chart');
function drawHero() {
  const n = D && (D.indices.find(x => x.sym === '^NSEI') || D.indices[0]);
  const w = hsvg.clientWidth, h = hsvg.clientHeight; if (!w || !n || !n.spark || n.spark.length < 2) return;
  const a = n.spark, lo = Math.min(...a, n.prev), hi = Math.max(...a, n.prev), r = hi - lo || 1, pad = 24;
  const y = v => pad / 2 + (hi - v) / r * (h - pad * 1.5), x = i => i / (a.length - 1) * (w - 60);
  const pts = a.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ');
  hsvg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  hsvg.innerHTML = `<polygon points="0,${h} ${pts} ${x(a.length - 1)},${h}" fill="rgba(255,255,255,.18)"/>
  <line x1="0" x2="${w - 60}" y1="${y(n.prev)}" y2="${y(n.prev)}" stroke="#fff" stroke-dasharray="4 4" opacity=".7"/>
  <polyline points="${pts}" fill="none" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>
  <text x="${w - 56}" y="${y(hi) + 4}" fill="#fff" font-size="13">${Math.round(hi).toLocaleString('en-IN')}</text>
  <text x="${w - 56}" y="${y(lo) + 4}" fill="#fff" font-size="13">${Math.round(lo).toLocaleString('en-IN')}</text>
  <text x="0" y="${h - 4}" fill="#fff" font-size="13">9:15 AM</text><text x="${w - 60}" y="${h - 4}" fill="#fff" font-size="13" text-anchor="end">latest</text>`;
}
const heroObs = new ResizeObserver(drawHero); heroObs.observe(hsvg);

// ---------- search table ----------
const kinds = ['All', 'Stocks', 'Crypto', 'Indices'];
let kind = store.get('tm-kind', 'All');
const paintChips = () => $('chips').innerHTML = kinds.map(k => `<button type="button" data-k="${k}" aria-pressed="${k === kind}">${k}</button>`).join('');
paintChips();
$('chips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; kind = b.dataset.k; store.set('tm-kind', kind); paintChips(); render(); });
let showAll = false;
$('count').addEventListener('click', e => { if (e.target.id === 'more') { showAll = true; render(); } });
$('q').addEventListener('input', render); $('sort').addEventListener('change', render);
function row(x) {
  const plan = x.kind === 'Indices' ? '' : `<button type="button" class="small ghost" data-plan="${esc(x.sym)}">Plan</button>`;
  return `<tr data-s="${esc(x.sym)}"><td><b>${esc(x.name)}</b><small>${esc(x.sym.replace('^', ''))}</small></td><td>${esc(x.group)}</td><td class="r" data-f="p">${esc(fmt(x.price, x.cur))}</td><td class="r" data-f="c"><span class="pill ${cls(x.chg)}">${pct(x.chg)}</span></td><td>${spark(x.spark, x.price >= x.prev)}</td><td class="r">${esc(fmt(x.low, x.cur))} – ${esc(fmt(x.high, x.cur))}</td><td>${plan}</td></tr>`;
}
function render() {
  if (!D) return;
  const q = $('q').value.trim().toLowerCase(), so = $('sort').value;
  const shown = all.filter(x => (kind === 'All' || x.kind === kind) && (!q || [x.sym, x.name, x.group].join(' ').toLowerCase().includes(q)));
  shown.sort(so === 'chg-d' ? (a, b) => b.chg - a.chg : so === 'chg-a' ? (a, b) => a.chg - b.chg : so === 'val' ? (a, b) => b.vol * b.price - a.vol * a.price : (a, b) => a.name.localeCompare(b.name));
  const cut = !q && !showAll && shown.length > 15;
  $('rows').innerHTML = (cut ? shown.slice(0, 15) : shown).map(row).join('');
  $('count').innerHTML = cut ? `Top 15 of ${shown.length} · <button type="button" class="small ghost" id="more">Show all</button>` : `${shown.length} of ${all.length} shown`;
  $('empty').hidden = shown.length > 0;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-plan]'); if (!b) return; $('psym').value = b.dataset.plan; planFor(b.dataset.plan); $('planner').scrollIntoView({behavior: 'smooth'}); });

// ---------- sectors and movers ----------
function sectors() {
  const sec = {}; D.stocks.forEach(s => (sec[s.sector] = sec[s.sector] || []).push(s.chg));
  const secs = Object.entries(sec).map(([k, v]) => ({k, v: v.reduce((a, b) => a + b, 0) / v.length})).sort((a, b) => b.v - a.v);
  const mx = Math.max(...secs.map(s => Math.abs(s.v))) || 1;
  $('sec').innerHTML = secs.map(s => `<div class="bar"><span>${esc(s.k)}</span><div class="track"><i style="background:var(--${s.v >= 0 ? 'up' : 'dn'});${s.v >= 0 ? 'left:50%' : 'right:50%'};width:${Math.abs(s.v) / mx * 50}%"></i></div><span class="num ${cls(s.v)}">${pct(s.v)}</span></div>`).join('');
  const st = [...D.stocks].sort((a, b) => b.chg - a.chg);
  const li = x => `<li><span>${esc(x.name)}</span><span class="num ${cls(x.chg)}">${pct(x.chg)}</span></li>`;
  $('gain').innerHTML = st.slice(0, 5).map(li).join('');
  $('lose').innerHTML = st.slice(-5).reverse().map(li).join('');
}

// ---------- scanner ----------
const setupName = {orb: 'Opening-range breakout', breakout_20d: '20-day breakout', bull_flag: 'Bull flag', reclaim_ma20: 'Reclaimed 20-day average', oversold: 'Oversold', oversold_bounce: 'Oversold bounce'};
function scanner() {
  const S = D.scanner || {};
  const nm = sym => (all.find(x => x.sym === sym) || {}).name || sym;
  const box = (title, doc, sub) => {
    const hits = (doc && doc.hits) || [];
    const body = !doc ? '<p class="empty">The scanner did not run on this update.</p>'
      : !hits.length ? `<p class="empty">No hits${doc.note && /open|closed|before/i.test(doc.note) ? ': ' + esc(doc.note) : ' on this update'}.</p>`
      : '<ol>' + hits.slice(0, 8).map(h => `<li><span><b>${esc(nm(h.symbol))}</b><br><small class="meta">${esc(h.setups.map(s => setupName[s] || s).join(', '))}${h.at ? ' · ' + esc(h.at) : ''}</small></span><span class="num">${esc(fmt(h.price))}</span><button type="button" class="small ghost" data-plan="${esc(h.symbol)}">Plan</button></li>`).join('') + '</ol>'
        + (hits.length > 8 ? `<p class="meta">and ${hits.length - 8} more</p>` : '');
    return `<div><h3>${title}</h3><p class="meta">${esc(sub)}${doc && doc.as_of ? ' · as of ' + esc(doc.as_of) : ''}</p>${body}</div>`;
  };
  $('scan').innerHTML = box('NSE opening-range breakouts', S.india_orb, 'Closed above the first 15 minutes\' high')
    + box('NSE daily setups', S.india_daily, 'From yesterday\'s close')
    + box('Crypto opening-range breakouts', S.crypto_orb, 'UTC day, first 15 minutes');
}

// ---------- live crypto ----------
let ws, wsTimer;
function connect() {
  const coins = D.crypto.map(c => c.sym.toLowerCase() + 'usdt@miniTicker');
  if (!coins.length || !('WebSocket' in window)) return;
  wsState = 'trying';
  try { ws = new WebSocket('wss://stream.binance.com:9443/stream?streams=' + coins.join('/')); } catch (e) { wsState = 'failed'; return; }
  wsTimer = setTimeout(() => { if (wsState !== 'live') { wsState = 'failed'; try { ws.close(); } catch (e) {} status(); } }, 10000);
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data).data; if (!m || !m.s) return;
    const sym = m.s.replace(/USDT$/, ''), c = +m.c, o = +m.o;
    if (wsState !== 'live') { wsState = 'live'; status(); }
    live[sym] = {price: c, chg: (c - o) / o * 100, prev: o, high: +m.h, low: +m.l};
    const x = all.find(a => a.kind === 'Crypto' && a.sym === sym); if (!x) return;
    Object.assign(x, live[sym]);
    const tr = document.querySelector(`#rows tr[data-s="${CSS.escape(sym)}"]`);
    if (tr) {
      const p = tr.querySelector('[data-f=p]'), t = esc(fmt(c, '$'));
      if (p.innerHTML !== t) { p.innerHTML = t; p.classList.remove('flash'); void p.offsetWidth; p.classList.add('flash'); }
      tr.querySelector('[data-f=c]').innerHTML = `<span class="pill ${cls(x.chg)}">${pct(x.chg)}</span>`;
    }
    if (plan.sym === sym && plan.kind === 'Crypto') { const el = $('plive'); if (el) el.textContent = fmt(c, '$'); }
  };
  ws.onclose = () => { clearTimeout(wsTimer); const was = wsState; wsState = was === 'live' ? 'off' : 'failed'; status(); if (was === 'live') setTimeout(connect, 5000); };
  ws.onerror = () => {};
}

// ---------- rules ----------
const RKEYS = [['budget', 'Budget'], ['max_loss_per_trade_usd', 'Max loss a trade'], ['max_daily_loss_usd', 'Daily loss limit'], ['max_trades_per_day', 'Trades a day'],
  ['min_reward_risk', 'Min reward to risk'], ['max_order_usd', 'Max order size'], ['max_position_pct', 'Max position %'], ['cash_buffer_pct', 'Cash buffer %'],
  ['no_entries_before', 'No entries before'], ['no_entries_after', 'No entries after'], ['flat_by', 'Flat by'],
  ['today_trades', 'Trades taken today'], ['today_loss', 'Loss so far today']];
let rmkt = 'india';
const rules = m => Object.assign({today_trades: 0, today_loss: 0}, (D && D.rules && D.rules[m]) || {}, store.get('tm-rules-' + m, {}));
function rulesForm() {
  $('rmkt').innerHTML = [['india', 'India (₹, IST)'], ['crypto', 'Crypto ($, UTC)']].map(([k, l]) => `<button type="button" data-m="${k}" aria-pressed="${k === rmkt}">${l}</button>`).join('');
  const r = rules(rmkt);
  $('rform').innerHTML = RKEYS.map(([k, l]) => `<label for="r-${k}">${l}<input id="r-${k}" name="${k}" ${/^(no_|flat)/.test(k) ? 'type="time"' : 'type="number" step="any" min="0"'} value="${esc(r[k] ?? '')}"></label>`).join('');
}
$('rmkt').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; rmkt = b.dataset.m; rulesForm(); });
$('rform').addEventListener('input', () => {
  const o = {}; for (const el of $('rform').elements) o[el.name] = el.type === 'time' ? el.value : +el.value;
  store.set('tm-rules-' + rmkt, o); $('rsaved').textContent = 'Saved in this browser.';
  if (plan.sym) planFor(plan.sym, true);
});
$('rreset').addEventListener('click', () => { try { localStorage.removeItem('tm-rules-' + rmkt); } catch (e) {} rulesForm(); $('rsaved').textContent = 'Back to the defaults.'; if (plan.sym) planFor(plan.sym, true); });
$('rform').addEventListener('submit', e => e.preventDefault());

// ---------- planner: entry, exit, time machine, size, risk ----------
const plan = {sym: null, kind: null, bars: null};
const barsCache = {};
for (const id of ['pstop', 'ppct', 'pr', 'pentry']) $(id).addEventListener('input', () => plan.sym && planFor(plan.sym, true));
$('psym').addEventListener('change', () => { const v = $('psym').value.trim().toUpperCase(); if (v) planFor(v); });

function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

async function planFor(symIn, keep) {
  if (!D) return;
  const x = all.find(a => a.kind !== 'Indices' && a.sym.toUpperCase() === symIn.toUpperCase());
  if (!x) { $('plan').innerHTML = `<p class="empty">${esc(symIn)} is not on this page. Try a symbol from the search list.</p>`; return; }
  plan.sym = x.sym; plan.kind = x.kind;
  if (!keep) $('pentry').value = '';
  try { if (location.hash.slice(1) !== x.sym) history.replaceState(null, '', '#' + encodeURIComponent(x.sym)); } catch (e) {}
  const key = x.sym + '@' + D.built_at;
  if (!barsCache[key]) {
    $('plan').innerHTML = '<p class="empty">Loading 5-minute bars…</p>';
    try { const r = await fetch('../data/bars/' + encodeURIComponent(x.sym.replace(/&/g, '_')) + '.json?t=' + D.built_at); barsCache[key] = await r.json(); }
    catch (e) { $('plan').innerHTML = '<p class="empty">Could not load the bars for this symbol.</p>'; return; }
  }
  if (plan.sym !== x.sym) return;
  renderPlan(x, barsCache[key]);
}

function renderPlan(x, B) {
  const crypto = x.kind === 'Crypto', cur = crypto ? '$' : '₹', R = rules(crypto ? 'crypto' : 'india');
  const start = crypto ? 0 : 555, full = crypto ? 288 : 75, orMin = 15;
  const days = B.days || [], today = days[days.length - 1];
  if (!today || !today.b.length) { $('plan').innerHTML = '<p class="empty">No bars yet today.</p>'; return; }
  const pool = days.slice(0, -1).filter(d => d.b.length >= full - 1);
  const winA = toMin(R.no_entries_before), winB = toMin(R.no_entries_after), until = toMin(R.flat_by) || (crypto ? 1440 : 930);
  const stopRule = $('pstop').value, sp = +$('ppct').value || 1, tR = +$('pr').value || 1;

  // 1. opening range and entry (first 5-minute close above the range)
  const rng = d => { const o = d.b.filter((b, i) => d.t[i] < start + orMin); return o.length ? {hi: Math.max(...o.map(b => b[1])), lo: Math.min(...o.map(b => b[2]))} : null; };
  const trig = (d, or) => { for (let i = 0; i < d.b.length; i++) { const end = d.t[i] + 5; if (d.t[i] < start + orMin) continue; if (end > winB) break; if (end >= winA && d.b[i][3] > or.hi) return i; } return -1; };
  const OR = rng(today);
  if (!OR) { $('plan').innerHTML = '<p class="empty">The opening range is not complete yet.</p>'; return; }
  let ei = trig(today, OR), entry, eNote, eMin;
  const manual = parseFloat($('pentry').value);
  if (manual > 0) { entry = manual; ei = today.b.length - 1; eMin = today.t[ei] + 5; eNote = 'Your entry price, from the latest bar'; }
  else if (ei >= 0) { entry = today.b[ei][3]; eMin = today.t[ei] + 5; eNote = `Triggered: first 5-minute close above the range, at ${hm(eMin)}`; }
  else { ei = today.b.length - 1; entry = today.b[ei][3]; eMin = today.t[ei] + 5; eNote = 'No breakout today. Planned at the latest price instead'; }

  // 2. exit plan
  const stop = stopRule === 'or_mid' ? (OR.hi + OR.lo) / 2 : stopRule === 'or_low' ? OR.lo : entry * (1 - sp / 100);
  const risk = entry - stop, target = entry + tR * risk;
  const sane = risk > 0;

  // 3. size (trader-budget)
  const avail = R.budget * (1 - (R.cash_buffer_pct || 0) / 100);
  const capUnits = Math.min(R.max_loss_per_trade_usd / risk, R.budget * (R.max_position_pct || 100) / 100 / entry, (R.max_order_usd || Infinity) / entry, avail / entry);
  const qty = !sane ? 0 : crypto ? Math.floor(capUnits * 1e6) / 1e6 : Math.floor(capUnits);
  const cost = qty * entry, lossAt = qty * risk, gainAt = qty * (target - entry);

  // 4. risk check (trader-risk)
  const checks = [];
  const ck = (ok, text) => checks.push([ok, text]);
  ck(sane, sane ? 'Stop is below the entry' : 'The stop must be below the entry for a buy');
  ck(qty > 0, qty > 0 ? `Size: ${qty} ${crypto ? 'coins' : 'shares'}` : 'Size is zero: the risk per unit is bigger than your max loss');
  ck(lossAt <= R.max_loss_per_trade_usd + 1e-9, `Loss at the stop ${fmt(lossAt, cur)} vs max ${fmt(R.max_loss_per_trade_usd, cur)} a trade`);
  ck(cost >= (R.min_order_usd || 0), `Order ${fmt(cost, cur)} vs minimum ${fmt(R.min_order_usd || 0, cur)}`);
  ck(tR >= (R.min_reward_risk || 0), `Reward to risk ${tR} vs minimum ${R.min_reward_risk}`);
  ck(eMin >= winA && eMin <= winB, `Entry at ${hm(eMin)} inside your window ${hm(winA)}–${hm(winB)}`);
  ck((R.today_trades || 0) < R.max_trades_per_day, `Trades today ${R.today_trades || 0} of ${R.max_trades_per_day}`);
  ck((R.today_loss || 0) + lossAt <= R.max_daily_loss_usd, `Loss today ${fmt(R.today_loss || 0, cur)} + this stop vs daily limit ${fmt(R.max_daily_loss_usd, cur)}`);
  ck(!(R.blocked || []).includes(x.sym), 'Not on your blocked list');
  const pass = checks.every(c => c[0]);

  // 5. time machine
  const tm = sane ? timeMachine(pool, entry, stop, target, eMin, until, tR, stopRule, sp, start, orMin, winA, winB, rng, trig) : null;

  const tag = crypto ? 'UTC' : 'IST';
  const cmd = [`/trader-news ${x.sym}`, `/trader-entry ${x.sym} --setup orb`, `/trader-exit --stop ${stopRule === 'pct' ? sp + '%' : stopRule.replace('_', '-')} --target ${tR}R`,
    `/trader-timemachine ${x.sym}`, `/trader-budget size it`, `/trader-risk check my order`, `/trader-broker (paper, needs your yes)`, `/trader-alerts ${x.sym} ${+stop.toFixed(2)}`].join('\n');

  $('plan').innerHTML = `
  <p><b style="font-size:22px">${esc(x.name)}</b> <span class="meta">${esc(x.sym)} · latest <span id="plive">${esc(fmt(x.price, cur))}</span> · times in ${tag}</span></p>
  <svg id="pchart" role="img" aria-label="Today's 5-minute chart with the opening range, entry, stop and target"></svg>
  <div class="steps">
    <div class="step"><h3><b>1</b>Entry</h3><p class="meta">${esc(eNote)}</p><dl class="kv"><dt>Opening range</dt><dd>${esc(fmt(OR.lo))} – ${esc(fmt(OR.hi))}</dd><dt>Entry</dt><dd>${esc(fmt(entry, cur))}</dd></dl></div>
    <div class="step"><h3><b>2</b>Exit plan</h3><dl class="kv"><dt>Stop</dt><dd class="dn">${esc(fmt(stop, cur))}</dd><dt>Target (${tR}R)</dt><dd class="up">${esc(fmt(target, cur))}</dd><dt>Risk a ${crypto ? 'coin' : 'share'}</dt><dd>${esc(fmt(risk, cur))}</dd><dt>Flat by</dt><dd>${hm(until)}</dd></dl></div>
    <div class="step"><h3><b>3</b>Time Machine</h3>${tmHtml(tm)}</div>
    <div class="step"><h3><b>4</b>Size</h3><dl class="kv"><dt>${crypto ? 'Coins' : 'Shares'}</dt><dd>${qty}</dd><dt>Order</dt><dd>${esc(fmt(cost, cur))}</dd><dt>Loss at stop</dt><dd class="dn">${esc(fmt(lossAt, cur))}</dd><dt>Gain at target</dt><dd class="up">${esc(fmt(gainAt, cur))}</dd></dl><p class="meta" style="margin-top:8px">Max loss ${esc(fmt(R.max_loss_per_trade_usd, cur))} ÷ risk ${esc(fmt(risk, cur))}, capped by budget and max order.</p></div>
    <div class="step"><h3><b>5</b>Risk check</h3><div class="${pass ? 'pass' : 'block'}">${pass ? 'PASS' : 'BLOCK'}</div><ul class="checks">${checks.map(c => `<li class="${c[0] ? 'up' : 'dn'}">${c[0] ? '✓' : '✗'} ${esc(c[1])}</li>`).join('')}</ul></div>
    <div class="step"><h3><b>6</b>Do it in Claude</h3><p class="meta">Paper only. No order without your yes.</p><pre id="pcmd">${esc(cmd)}</pre><button type="button" class="small ghost" data-copy="pcmd">Copy</button></div>
  </div>`;
  const svg = $('pchart');
  const draw = () => candles(svg, today, OR, entry, stop, target, ei);
  draw(); if (plan.obs) plan.obs.disconnect(); plan.obs = new ResizeObserver(draw); plan.obs.observe(svg);
}

function timeMachine(pool, entry, stop, target, eMin, until, tR, stopRule, sp, start, orMin, winA, winB, rng, trig) {
  if (pool.length < 20) return {err: `Only ${pool.length} full sessions in the data; the Time Machine needs 20.`};
  // ratios by minute of day: [o,h,l,c] over the previous close, from the same day
  const byMin = new Map();
  for (const d of pool) for (let i = 1; i < d.b.length; i++) {
    const pc = d.b[i - 1][3], b = d.b[i]; if (!pc) continue;
    const k = d.t[i]; if (!byMin.has(k)) byMin.set(k, []); byMin.get(k).push([b[0] / pc, b[1] / pc, b[2] / pc, b[3] / pc]);
  }
  const mins = []; for (let m = eMin; m + 5 <= until; m += 5) mins.push(m);
  const cand = mins.map(m => { let c = []; for (let k = m - 10; k <= m + 10; k += 5) c = c.concat(byMin.get(k) || []); return c; });
  const rnd = mulberry32(19), N = 10000; let tf = 0, sf = 0, nei = 0, green = 0, rSum = 0;
  for (let n = 0; n < N; n++) {
    let p = entry, out = 0;
    for (const c of cand) {
      if (!c.length) continue;
      const r = c[Math.floor(rnd() * c.length)];
      const lo = p * r[2], hi = p * r[1];
      if (lo <= stop) { out = -1; break; }
      if (hi >= target) { out = 1; break; }
      p = p * r[3];
    }
    if (out === -1) { sf++; rSum -= 1; } else if (out === 1) { tf++; green++; rSum += tR; } else { nei++; const rr = (p - entry) / (entry - stop); rSum += rr; if (p > entry) green++; }
  }
  // history: the same rule on every past session
  let fired = 0, hT = 0, hS = 0, hN = 0;
  for (const d of pool) {
    const or = rng(d); if (!or) continue;
    const i = trig(d, or); if (i < 0) continue;
    fired++;
    const e = d.b[i][3], s = stopRule === 'or_mid' ? (or.hi + or.lo) / 2 : stopRule === 'or_low' ? or.lo : e * (1 - sp / 100);
    if (e - s <= 0) { fired--; continue; }
    const t = e + tR * (e - s); let res = 0;
    for (let j = i + 1; j < d.b.length && d.t[j] + 5 <= until; j++) { if (d.b[j][2] <= s) { res = -1; break; } if (d.b[j][1] >= t) { res = 1; break; } }
    res === 1 ? hT++ : res === -1 ? hS++ : hN++;
  }
  const side = tf + sf, be = 100 / (1 + tR);
  let verdict = 'Too few replays hit either side to call it';
  if (side) { const share = tf / side * 100, diff = share - be, a = Math.abs(diff);
    verdict = a < 5 ? (tR === 1 ? 'Close to a coin flip' : 'Close to break-even') : (a < 15 ? 'Leans toward the ' : 'Strongly toward the ') + (diff > 0 ? 'target' : 'stop'); }
  return {N, tf, sf, nei, green, avgR: rSum / N, fired, hT, hS, hN, sessions: pool.length, verdict, manyNeither: nei / N > 0.4};
}
function tmHtml(tm) {
  if (!tm) return '<p class="meta">Needs a stop below the entry.</p>';
  if (tm.err) return `<p class="meta">${esc(tm.err)}</p>`;
  const b = (l, v, c) => `<div class="bar"><span>${l}</span><div class="track"><i style="left:0;width:${v / tm.N * 100}%;background:var(--${c})"></i></div><span class="num">${(v / tm.N * 100).toFixed(1)}%</span></div>`;
  return `<p class="meta">10,000 replays of the rest of the day from ${tm.sessions} past sessions · seed 19</p>
  <div class="odds">${b('Target first', tm.tf, 'up')}${b('Stop first', tm.sf, 'dn')}${b('Still open', tm.nei, 'mute')}</div>
  <div class="verdict">${esc(tm.verdict)}.</div>
  <p class="meta">Same rule on ${tm.sessions} real sessions: fired ${tm.fired} times. ${tm.hT} hit the target, ${tm.hS} the stop, ${tm.hN} neither.${tm.manyNeither ? ' Over 40% of replays hit neither side, so the price at the close decides many of them.' : ''} Average ${tm.avgR >= 0 ? '+' : ''}${tm.avgR.toFixed(2)}R. A simulation, not a prediction.</p>`;
}

function candles(svg, d, OR, entry, stop, target, ei) {
  const w = svg.clientWidth, h = svg.clientHeight; if (!w) return;
  const b = d.b, vals = b.flatMap(x => [x[1], x[2]]).concat([stop, target]);
  const lo = Math.min(...vals), hi = Math.max(...vals), r = hi - lo || 1, padR = 120;
  const y = v => 8 + (hi - v) / r * (h - 30), cw = (w - padR) / Math.max(b.length, 20), x = i => i * cw + cw / 2;
  const ink = getComputedStyle(document.body).color;
  const line = (v, c, l) => `<line x1="0" x2="${w - padR}" y1="${y(v)}" y2="${y(v)}" stroke="${c}" stroke-dasharray="5 4"/><text x="${w - padR + 4}" y="${y(v) + 4}" font-size="13" fill="${c}">${l} ${fmt(v)}</text>`;
  const nOR = b.filter((_, i) => d.t[i] < d.t[0] + 15).length;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.innerHTML = `<rect x="0" width="${w - padR}" y="${y(OR.hi)}" height="${Math.max(1, y(OR.lo) - y(OR.hi))}" fill="var(--pkd)" opacity=".9"/>
  <text x="4" y="${y(OR.hi) - 4}" font-size="13" fill="${ink}">Opening range</text>
  ${b.map((c, i) => { const up = c[3] >= c[0]; const col = up ? 'var(--up)' : 'var(--dn)'; return `<line x1="${x(i)}" x2="${x(i)}" y1="${y(c[1])}" y2="${y(c[2])}" stroke="${col}"/><rect x="${x(i) - cw * 0.35}" width="${Math.max(1, cw * 0.7)}" y="${y(Math.max(c[0], c[3]))}" height="${Math.max(1, Math.abs(y(c[0]) - y(c[3])))}" fill="${col}"/>`; }).join('')}
  ${line(target, 'var(--up)', 'Target')}${line(entry, ink, 'Entry')}${line(stop, 'var(--dn)', 'Stop')}
  ${ei >= 0 ? `<circle cx="${x(ei)}" cy="${y(entry)}" r="5" fill="none" stroke="${ink}" stroke-width="2"/>` : ''}
  <text x="0" y="${h - 4}" font-size="13" fill="${ink}">${hm(d.t[0])}</text><text x="${w - padR}" y="${h - 4}" font-size="13" fill="${ink}" text-anchor="end">${hm(d.t[b.length - 1] + 5)}</text>`;
  void nOR;
}

// ---------- start ----------
load().then(() => {
  rulesForm();
  const h = decodeURIComponent(location.hash.slice(1));
  if (h && D && all.some(a => a.sym === h)) { $('psym').value = h; planFor(h); }
});
setInterval(load, 60000);
setInterval(status, 30000);
}
