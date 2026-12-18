// Tradomania engine room: shows what the 11 desks did on the last run (data/engine.json).
// Plain script, no build step. Runs after app.js.
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dp = v => { const a = Math.abs(v); return a >= 1 ? 2 : a >= 0.01 ? 4 : 8; };
const fmt = (v, cur) => v == null || isNaN(v) ? '–' : (cur || '') + Number(v).toLocaleString('en-IN', {minimumFractionDigits: Math.min(dp(v), 2), maximumFractionDigits: dp(v)});
const int = v => Number(v || 0).toLocaleString('en-IN');
const pct = v => v == null || isNaN(v) ? '–' : (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2) + '%';
const sgn = (v, d = 2) => v == null ? '–' : (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d);
const cls = v => v >= 0 ? 'up' : 'dn';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
const hm = m => { const h = Math.floor(m / 60), mm = m % 60; return (h % 12 || 12) + ':' + String(mm).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); };
const setupName = {orb: 'Opening-range breakout', breakout_20d: '20-day breakout', bull_flag: 'Bull flag', reclaim_ma20: 'Reclaimed 20-day average', oversold: 'Oversold', oversold_bounce: 'Oversold bounce'};
const stopName = {or_mid: 'range midpoint', or_low: 'range low', pct: '% stop'};

// stacked table labels on phones
new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while (p = p.previousElementSibling) i += p.colSpan; c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || ''; } }).observe(document.body, {childList: true, subtree: true});

let E = null, M = null, pkind = store.get('tm-pkind', 'stock'), bkind = store.get('tm-bkind', 'india');

async function load() {
  try {
    const [e, m] = await Promise.all([fetch('../data/engine.json?t=' + Date.now(), {cache: 'no-store'}).then(r => r.json()), fetch('../data/market.json?t=' + Date.now(), {cache: 'no-store'}).then(r => r.json())]);
    const fresh = !E || e.built_at !== E.built_at;
    E = e; M = m;
    if (fresh) render();
  } catch (err) { if (!E) $('ehead').textContent = 'The engine has not published a run yet. Check back in a few minutes.'; }
}

function render() {
  hero(); picks(); book(); desks();
}

// ---------------------------------------------------------------- hero: counters, pipeline, log
const DESKS = [
  ['scanner', 'Scanner', 'trader-scanner'], ['news', 'News', 'trader-news'], ['entry', 'Entry', 'trader-entry'], ['exit', 'Exit', 'trader-exit'],
  ['timemachine', 'Time Machine', 'trader-timemachine'], ['budget', 'Budget', 'trader-budget'], ['risk', 'Risk', 'trader-risk'], ['broker', 'Broker (paper)', 'trader-broker'],
  ['alerts', 'Alerts', 'trader-alerts'], ['analyst', 'Analyst', 'trader-analyst'], ['bigmoney', 'Big money', 'stands in for trader-pelosi']
];
function deskStat(k) {
  const s = E.stats, d = E.desks;
  const allPicks = [...E.picks.stock, ...E.picks.crypto];
  return {
    scanner: `${int(s.scanned)} charts · ${d.scanner.hit_count} hits`,
    news: `${int(s.headlines)} headlines`,
    entry: `${int(s.symbols - 10)} ranges`,
    exit: `${int(s.variants)} plans`,
    timemachine: `${short(s.replays)} replays`,
    budget: `${d.budget.sized} sized`,
    risk: `${d.risk.pass} PASS · ${d.risk.block} BLOCK`,
    broker: `${E.books.india.open.length + E.books.crypto.open.length} open`,
    alerts: `${E.alerts.length} alerts`,
    analyst: `${d.analyst.count} scorecards`,
    bigmoney: `${(d.bigmoney.top || []).filter(x => x.ratio >= 1.5).length} spikes`
  }[k] + (allPicks.length ? '' : '');
}
function short(n) { return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n); }

function hero() {
  const s = E.stats, top = E.picks.stock[0];
  const nse = E.session && E.session.nse_open;
  $('ehead').textContent = `${short(s.replays)} replays of ${s.symbols} charts in ${Math.round(E.seconds)} seconds${top ? `. ${top.name} leads the desk.` : '.'}`;
  const C = [[s.symbols, 'symbols read'], [s.bars + s.daily_bars, 'price bars'], [s.replays, 'Time Machine replays'], [s.sessions_backtested, 'past sessions re-run by rule'], [s.headlines, 'headlines read'], [s.checks, 'risk checks']];
  $('counters').innerHTML = C.map(([v, l]) => `<div><b data-n="${v}">0</b><span>${l}</span></div>`).join('');
  for (const b of document.querySelectorAll('#counters b')) countUp(b, +b.dataset.n);
  pipe(); term();
}
function countUp(el, to) {
  if (reduce) { el.textContent = int(to); return; }
  const t0 = performance.now(), d = 1600;
  const step = t => { const k = Math.min(1, (t - t0) / d), e = 1 - (1 - k) ** 3; el.textContent = int(Math.round(to * e)); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const svg = $('pipe');
function pipe() {
  const w = Math.max(svg.clientWidth, 760), h = 250, cols = 6, nw = (w - 40) / cols - 14, nh = 62;
  const pos = DESKS.map((d, i) => { const row = i < 6 ? 0 : 1, col = row ? 10 - i : i; return {x: 20 + col * ((w - 40) / cols) + 7, y: row ? 160 : 24}; });
  // wire: along row 1, down on the right, back along row 2
  const pts = pos.map(p => [p.x + nw / 2, p.y + nh / 2]);
  let dPath = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    if (i === 6) dPath += ` C${pts[5][0] + nw},${pts[5][1]} ${pts[6][0] + nw},${pts[6][1]} ${pts[6][0]},${pts[6][1]}`;
    else dPath += ` L${pts[i][0]},${pts[i][1]}`;
  }
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.innerHTML = `<path class="wire" d="${dPath}"/><path class="flow" d="${dPath}"/>` + DESKS.map((d, i) => `<g class="node" data-d="${d[0]}" transform="translate(${pos[i].x},${pos[i].y})" tabindex="0" role="button" aria-label="${esc(d[1])} desk">
    <rect width="${nw}" height="${nh}" rx="10"/><text x="12" y="24">${i + 1}. ${esc(d[1])}</text><text class="s" x="12" y="46">${esc(deskStat(d[0]))}</text></g>`).join('');
  const nodes = [...svg.querySelectorAll('.node')];
  nodes.forEach((n, i) => setTimeout(() => n.classList.add('on'), reduce ? 0 : 250 + i * 260));
  svg.onclick = e => { const g = e.target.closest('.node'); if (g) openDesk(g.dataset.d); };
  svg.onkeydown = e => { const g = e.target.closest('.node'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openDesk(g.dataset.d); } };
}
const pipeObs = new ResizeObserver(() => E && pipe()); pipeObs.observe(svg);
function openDesk(k) { const el = document.querySelector(`.desk[data-d="${k}"]`); if (!el) return; el.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block: 'center'}); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1800); }
let termTimer;
function term() {
  const t = $('term'); clearInterval(termTimer); t.innerHTML = '';
  const lines = E.log.map(l => `<div><i>[${l.t.toFixed(1).padStart(5)}s]</i> <b>${esc(l.desk.padEnd(12))}</b> ${esc(l.msg)}</div>`);
  if (reduce) { t.innerHTML = lines.join(''); return; }
  let i = 0; termTimer = setInterval(() => { if (i >= lines.length) return clearInterval(termTimer); t.insertAdjacentHTML('beforeend', lines[i++]); t.scrollTop = t.scrollHeight; }, 280);
}

// ---------------------------------------------------------------- top picks
function chipBar(el, opts, cur, onPick) {
  el.innerHTML = opts.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${k === cur}">${l}</button>`).join('');
  el.onclick = e => { const b = e.target.closest('button'); if (b) onPick(b.dataset.k); };
}
function picks() {
  chipBar($('pkind'), [['stock', 'India (NSE)'], ['crypto', 'Crypto']], pkind, k => { pkind = k; store.set('tm-pkind', k); picks(); });
  const list = (E.picks[pkind] || []).slice(0, 5), crypto = pkind === 'crypto', cur = crypto ? '$' : '₹';
  const pass = list.filter(p => p.risk.verdict === 'PASS').length;
  const mode = list[0] && list[0].plan.mode === 'next' ? 'NSE is closed, so these are plans for the next session\'s first entry window.' : 'Plans for an entry at the latest bar.';
  $('pmeta').textContent = `${list.length} picks from ${E.leader.filter(x => x.kind === pkind).length} ${crypto ? 'coins' : 'stocks'} replayed · ${pass} PASS risk · ${mode} Ranked by a score out of 100; every point is explained.`;
  $('pcards').innerHTML = list.length ? list.map((p, i) => card(p, i, cur)).join('') : '<p class="empty">No picks on this run.</p>';
  const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in-view'); animateCard(en.target); io.unobserve(en.target); } }), {threshold: 0.15});
  document.querySelectorAll('.pc').forEach(c => io.observe(c));
}
function card(p, i, cur) {
  const b = p.tm.best, pl = p.plan, circ = 2 * Math.PI * 30;
  const parts = [...p.parts].sort((a, c) => Math.abs(c.pts) - Math.abs(a.pts));
  const claude = [`/trader-news ${p.sym}`, `/trader-entry ${p.sym} --setup orb`, `/trader-exit --stop ${b.stop_kind === 'pct' ? b.stop_pct + '%' : b.stop_kind.replace('_', '-')} --target ${b.tR}R`, `/trader-timemachine ${p.sym}`, `/trader-budget size it`, `/trader-risk check my order`, `/trader-broker (paper, needs your yes)`].join('\n');
  return `<article class="pc" data-i="${i}">
  <div>
    <div class="pc-top">
      <svg class="ring" width="76" height="76" viewBox="0 0 76 76" aria-label="Score ${p.score} out of 100"><circle class="bg" cx="38" cy="38" r="30"/><circle class="fg" cx="38" cy="38" r="30" stroke-dasharray="${circ}" stroke-dashoffset="${circ}" data-to="${circ * (1 - p.score / 100)}" transform="rotate(-90 38 38)"/><text x="38" y="45" text-anchor="middle">${Math.round(p.score)}</text></svg>
      <div><span class="rank">#${i + 1}</span> <span class="tag ${p.risk.verdict === "PASS" ? "tpass" : "tblock"}">Risk ${p.risk.verdict}</span><h3>${esc(p.name)}</h3><div class="sub">${esc(p.sym)} · ${esc(p.sector)} · ${esc(fmt(p.price, cur))} <span class="${cls(p.chg)}">${pct(p.chg)}</span></div></div>
    </div>
    <div class="verdict">${esc(b.verdict)}: ${sgn(b.ev)}R a trade on average</div>
    <div class="odds" aria-label="Replay odds"><i style="background:var(--up)" data-w="${b.tf * 100}"></i><i style="background:var(--dn)" data-w="${b.sf * 100}"></i><i style="background:var(--mute)" data-w="${b.nei * 100}"></i></div>
    <div class="legend"><span><b>${(b.tf * 100).toFixed(1)}%</b> target first</span><span><b>${(b.sf * 100).toFixed(1)}%</b> stop first</span><span><b>${(b.nei * 100).toFixed(1)}%</b> still open at ${esc(pl.flat_by)}</span><span>${int(p.tm.replays)} replays · seed 19</span></div>
    <div class="plan"><div><span>Entry ${esc(pl.entry_time)}</span><b>${esc(fmt(pl.entry, cur))}</b></div><div><span>Stop (${pl.stop_rule === 'pct' ? b.stop_pct + '% below' : esc(stopName[pl.stop_rule])})</span><b class="dn">${esc(fmt(pl.stop, cur))}</b></div><div><span>Target ${pl.tR}R</span><b class="up">${esc(fmt(pl.target, cur))}</b></div><div><span>Size</span><b>${pl.qty} ${p.kind === 'crypto' ? 'coins' : 'shares'}</b></div></div>
    <p class="meta" style="margin:0">Risk ${esc(fmt(pl.loss, cur))} to make ${esc(fmt(pl.gain, cur))} · order ${esc(fmt(pl.cost, cur))}</p>
    <h3 style="margin-top:14px">Why it's here</h3>
    <ul class="why">${parts.map(x => `<li><b>${esc(x.name)}</b><span>${esc(x.text)}</span><span class="pts ${x.pts >= 0 ? 'up' : 'dn'}">${x.pts >= 0 ? '+' : '−'}${Math.abs(x.pts).toFixed(1)}</span></li>`).join('')}</ul>
  </div>
  <div>
    <canvas class="fan" data-i="${i}" aria-label="40 of the replayed paths for the rest of the session, with the 5 to 95 percent band, entry, stop and target"></canvas>
    <div class="legend" style="margin-top:6px"><span>40 of the replayed paths. Each one stops where the trade would: a green dot at the target, a pink dot at the stop. The shaded band is where the price itself may go.</span></div>
    <canvas class="histo" data-i="${i}" aria-label="How the replays ended, in R"></canvas>
    <div class="legend"><span>Where the ${int(p.tm.replays)} replays ended, in R. Left of 0 is a loss.</span></div>
    <details><summary>Every pattern tested (${p.tm.variants_tested})</summary><div class="scroll"><table><thead><tr><th>Stop</th><th class="r">Target</th><th class="r">Target first</th><th class="r">Stop first</th><th class="r">Avg R</th><th class="r">Past days</th></tr></thead><tbody>${p.tm.table.sort((a, c) => c.ev - a.ev).map(v => `<tr><td>${esc(v.stop)}</td><td class="r">${v.tR}R</td><td class="r">${(v.tf * 100).toFixed(1)}%</td><td class="r">${(v.sf * 100).toFixed(1)}%</td><td class="r ${cls(v.ev)}">${sgn(v.ev)}</td><td class="r">${v.hist_fired ? v.hist_fired + ' · ' + sgn(v.hist_avgR) + 'R' : '–'}</td></tr>`).join('')}</tbody></table></div></details>
    <details><summary>Risk check: ${p.risk.verdict}</summary><ul class="checks">${p.risk.checks.map(c => `<li class="${c.ok ? 'up' : 'dn'}">${c.ok ? '✓' : '✗'} ${esc(c.text)}</li>`).join('')}</ul></details>
    ${p.news.length ? `<details><summary>News (${p.news.length})</summary><ul class="news">${p.news.map(n => `<li><span class="tone ${n.sent > 0 ? 'p' : n.sent < 0 ? 'n' : ''}"></span><a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.title)}</a></li>`).join('')}</ul></details>` : ''}
    ${p.an ? `<details><summary>Analyst scorecard</summary><div class="legend" style="margin-top:6px"><span>RSI <b>${p.an.rsi}</b></span><span>1 month <b class="${cls(p.an.ret_1m)}">${pct(p.an.ret_1m)}</b></span><span>3 months <b class="${cls(p.an.ret_3m)}">${pct(p.an.ret_3m)}</b></span><span>1 year <b class="${cls(p.an.ret_1y)}">${pct(p.an.ret_1y)}</b></span><span>From 52-week high <b>${pct(p.an.from_hi52)}</b></span><span>Daily range <b>${p.an.atr_pct}%</b></span></div></details>` : ''}
    <details><summary>Do it yourself in Claude</summary><pre id="cc${i}">${esc(claude)}</pre><button type="button" class="small ghost" data-copy="cc${i}">Copy</button></details>
  </div></article>`;
}
function animateCard(el) {
  const ring = el.querySelector('.ring .fg'); if (ring) requestAnimationFrame(() => ring.style.strokeDashoffset = ring.dataset.to);
  el.querySelectorAll('.odds i').forEach(x => requestAnimationFrame(() => x.style.width = x.dataset.w + '%'));
  const i = +el.dataset.i, p = E.picks[pkind][i];
  drawFan(el.querySelector('canvas.fan'), p); drawHisto(el.querySelector('canvas.histo'), p);
}
function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
function drawFan(cv, p) {
  const f = p.tm.fan; if (!cv || !f) return;
  const dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  cv.width = w * dpr; cv.height = h * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const b = p.tm.best, risk = b.entry - b.stop;
  const lo = Math.min(b.stop - risk * 1.2, Math.min(...f.p25)), hi = Math.max(b.target + risk * 0.8, Math.max(...f.p75)), pad = 18, padR = 92;
  const n = f.minutes.length, X = i => 8 + i / (n - 1) * (w - padR - 8), Y = v => pad + (hi - v) / (hi - lo || 1) * (h - pad * 2);
  const up = css('--up'), dn = css('--dn'), ink = css('--ink'), em = css('--em2'), mute = css('--mute');
  const base = () => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,209,139,.10)'; g.beginPath(); f.p95.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](X(i), Y(v))); for (let i = n - 1; i >= 0; i--) g.lineTo(X(i), Y(f.p5[i])); g.fill();
    g.fillStyle = 'rgba(0,209,139,.16)'; g.beginPath(); f.p75.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](X(i), Y(v))); for (let i = n - 1; i >= 0; i--) g.lineTo(X(i), Y(f.p25[i])); g.fill();
    const line = (v, c, l) => { g.strokeStyle = c; g.setLineDash([5, 4]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, Y(v)); g.lineTo(w - padR, Y(v)); g.stroke(); g.setLineDash([]); g.fillStyle = c; g.font = '12px system-ui'; g.fillText(l + ' ' + fmt(v), w - padR + 6, Y(v) + 4); };
    line(b.target, up, 'Target'); line(b.entry, ink, 'Entry'); line(b.stop, dn, 'Stop');
    g.fillStyle = mute; g.font = '12px system-ui'; g.fillText(hm(f.minutes[0]), 4, h - 4); g.textAlign = 'right'; g.fillText(hm(f.minutes[n - 1]), w - padR, h - 4); g.textAlign = 'left';
  };
  base();
  const paths = f.paths; let k = reduce ? n : 1;
  const frame = () => {
    base();
    g.save(); g.beginPath(); g.rect(0, 0, w - padR, h); g.clip();
    for (const pth of paths) {
      let i = 0, hit = 0;
      g.lineWidth = 1; g.beginPath(); g.moveTo(X(0), Y(b.entry));
      for (; i < Math.min(k, n); i++) { const v = Math.min(Math.max(pth[i], b.stop), b.target); g.lineTo(X(i), Y(v)); if (pth[i] <= b.stop) { hit = -1; break; } if (pth[i] >= b.target) { hit = 1; break; } }
      g.strokeStyle = hit > 0 ? 'rgba(61,220,151,.55)' : hit < 0 ? 'rgba(255,138,168,.5)' : 'rgba(238,246,241,.25)'; g.stroke();
      if (hit) { g.fillStyle = hit > 0 ? up : dn; g.beginPath(); g.arc(X(i), Y(hit > 0 ? b.target : b.stop), 2.5, 0, 7); g.fill(); }
    }
    g.restore();
    g.strokeStyle = em; g.lineWidth = 2.2; g.beginPath(); for (let i = 0; i < Math.min(k, n); i++) g[i ? 'lineTo' : 'moveTo'](X(i), Y(f.p50[i])); g.stroke();
    if (k < n) { k++; requestAnimationFrame(frame); }
  };
  requestAnimationFrame(frame);
}
function drawHisto(cv, p) {
  const H = p.tm.hist_R; if (!cv || !H) return;
  const dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  cv.width = w * dpr; cv.height = h * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const mx = Math.max(...H.counts), n = H.counts.length, bw = w / n;
  H.counts.forEach((c, i) => { const mid = (H.edges[i] + H.edges[i + 1]) / 2, bh = c / mx * (h - 14); g.fillStyle = mid < 0 ? css('--dn') : css('--up'); g.globalAlpha = .85; g.fillRect(i * bw + 1, h - 14 - bh, bw - 2, bh); });
  g.globalAlpha = 1; g.fillStyle = css('--mute'); g.font = '11px system-ui';
  g.fillText(H.edges[0].toFixed(1) + 'R', 0, h - 2); g.textAlign = 'right'; g.fillText('+' + H.edges[n].toFixed(1) + 'R', w, h - 2); g.textAlign = 'left';
}
let fanTimer; addEventListener('resize', () => { clearTimeout(fanTimer); fanTimer = setTimeout(() => document.querySelectorAll('.pc.in-view').forEach(c => { const p = E.picks[pkind][+c.dataset.i]; drawFan(c.querySelector('canvas.fan'), p); drawHisto(c.querySelector('canvas.histo'), p); }), 200); });

// ---------------------------------------------------------------- paper book
function book() {
  chipBar($('bkind'), [['india', 'India (₹)'], ['crypto', 'Crypto ($)']], bkind, k => { bkind = k; store.set('tm-bkind', k); book(); });
  const B = E.books[bkind], cur = bkind === 'crypto' ? '$' : '₹', st = B.stats || {};
  const money = v => cur + Math.round(v).toLocaleString('en-IN');
  const tiles = [[money(B.equity), 'Equity, started at ' + money(B.start)], [pct(st.return_pct), 'Return'], [st.trades || 0, 'Closed trades'], [st.win_rate == null ? '–' : st.win_rate + '%', 'Win rate'], [st.avgR == null ? '–' : sgn(st.avgR) + 'R', 'Average R'], [B.open.length, 'Open now']];
  $('bookv').innerHTML = `<div class="tiles">${tiles.map(t => `<div><b>${esc(t[0])}</b><span>${esc(t[1])}</span></div>`).join('')}</div>
  <svg id="eq" role="img" aria-label="Paper equity over time"></svg>
  <h3 style="margin-top:20px">Open paper trades</h3>
  ${B.open.length ? `<div class="journal">${B.open.map(o => `<div class="trade"><div class="row"><b>${esc(o.name)} (${esc(o.sym)})</b><span>${o.qty} at ${esc(fmt(o.entry, cur))} · stop ${esc(fmt(o.stop, cur))} · target ${esc(fmt(o.target, cur))}</span><span class="${cls(o.upnl || 0)}">${o.upnl == null ? 'just opened' : (o.upnl >= 0 ? '+' : '−') + fmt(Math.abs(o.upnl), cur)}</span></div><ul>${(o.why || []).map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>`).join('')}</div>` : '<p class="empty">No open paper trades. New ones open only inside your entry window, when a pick PASSes risk and the replays average above 0R.</p>'}
  <h3 style="margin-top:20px">Journal</h3>
  ${B.closed.length ? `<div class="journal">${[...B.closed].reverse().slice(0, 30).map(c => `<div class="trade"><div class="row"><b>${esc(c.name)} (${esc(c.sym)})</b><span>${esc(c.day)} · ${c.qty} at ${esc(fmt(c.entry, cur))} → ${esc(fmt(c.exit, cur))}</span><span class="${cls(c.pnl)}"><b>${c.pnl >= 0 ? '+' : '−'}${esc(fmt(Math.abs(c.pnl), cur))}</b> (${sgn(c.R)}R)</span></div><ul><li>Exit: ${esc(c.why_exit)}</li>${(c.why || []).slice(0, 3).map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>`).join('')}</div>` : '<p class="empty">No closed trades yet. Every paper trade will be listed here with why it was opened and how it ended, wins and losses alike.</p>'}`;
  drawEq();
}
function drawEq() {
  const s = $('eq'); if (!s || !E) return;
  const B = E.books[bkind], pts = (B.curve || []).map(c => c[1]); const w = s.clientWidth, h = s.clientHeight; if (!w) return;
  s.setAttribute('viewBox', `0 0 ${w} ${h}`);
  if (pts.length < 2) { s.innerHTML = `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="var(--mute)" font-size="14">The equity line starts drawing after a few runs.</text>`; return; }
  let lo = Math.min(...pts, B.start), hi = Math.max(...pts, B.start); if (hi - lo < B.start * 0.002) { lo -= B.start * 0.002; hi += B.start * 0.002; } const r = hi - lo, X = i => 10 + i / (pts.length - 1) * (w - 80), Y = v => 14 + (hi - v) / r * (h - 34);
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
  const last = pts[pts.length - 1], col = last >= B.start ? 'var(--up)' : 'var(--dn)';
  s.innerHTML = `<line x1="10" x2="${w - 80}" y1="${Y(B.start)}" y2="${Y(B.start)}" stroke="var(--mute)" stroke-dasharray="4 4"/><text x="${w - 74}" y="${Y(B.start) + 4}" fill="var(--mute)" font-size="12">start</text>
  <path d="${d}" fill="none" stroke="${col}" stroke-width="2.4" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${reduce ? 0 : 1}"><animate attributeName="stroke-dashoffset" from="1" to="0" dur="1.4s" fill="freeze"/></path>
  <text x="${w - 74}" y="${Y(last) + 4}" fill="${col}" font-size="13" font-weight="700">${esc(fmt(last))}</text>`;
}
const eqObs = new ResizeObserver(drawEq); eqObs.observe(document.body);

// ---------------------------------------------------------------- the 11 desks
const anCols = [['name', 'Name'], ['rsi', 'RSI'], ['ret_1m', '1 month'], ['ret_3m', '3 months'], ['ret_1y', '1 year'], ['from_hi52', 'From 52w high'], ['atr_pct', 'Daily range %'], ['trend', 'Trend /3']];
let anSort = store.get('tm-ansort', 'ret_1m'), anDir = -1, lbKind = 'all';
function desks() {
  const d = E.desks, s = E.stats, scan = (M && M.scanner) || {};
  const nm = sym => (E.leader.find(x => x.sym === sym) || {}).name || sym;
  const hitsList = ['india_orb', 'india_daily', 'crypto_orb'].flatMap(k => ((scan[k] || {}).hits || []).map(h => ({...h, src: k})));
  const all = [...E.picks.stock, ...E.picks.crypto];
  const box = (k, n, title, code, big, bigLabel, body, wide) => `<div class="desk${wide ? ' wide' : ''}" data-d="${k}"><h3><em>${n}</em>${esc(title)}</h3><code>${esc(code)}</code><div class="big">${big}</div><div class="meta" style="margin:0">${esc(bigLabel)}</div>${body}</div>`;
  const html = [
    box('scanner', 1, 'Scanner', 'trader-scanner orb + daily', int(s.scanned), `charts scanned · ${d.scanner.hit_count} symbols with a setup`,
      `<div class="scroll"><ol>${hitsList.slice(0, 30).map(h => `<li><span><b>${esc(nm(h.symbol))}</b> <small class="meta">${esc((h.setups || []).map(x => setupName[x] || x).join(', '))}${h.at ? ' · ' + esc(h.at) : ''}</small></span><span class="num">${esc(fmt(h.price))}</span></li>`).join('') || '<li>No hits this run.</li>'}</ol></div>`),
    box('news', 2, 'News', 'trader-news (Google News, Yahoo)', int(s.headlines), `headlines for the ${d.news.symbols} strongest candidates · tone is keyword-based`,
      `<div class="scroll"><ul class="news">${(d.news.items || []).slice(0, 25).map(n => `<li><span class="tone ${n.sent > 0 ? 'p' : n.sent < 0 ? 'n' : ''}"></span><b>${esc(n.sym)}</b> <a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.title)}</a></li>`).join('') || '<li>No headlines this run.</li>'}</ul></div>`),
    box('entry', 3, 'Entry', 'trader-entry', all.length, 'finalists with an entry plan',
      `<ol>${all.map(p => `<li><span><b>${esc(p.sym)}</b> ${p.plan.mode === 'next' ? 'next session, from' : 'now, at'} ${esc(p.plan.entry_time)}${p.kind === 'crypto' ? ' UTC' : ''}</span><span class="num">${esc(fmt(p.plan.entry))}</span></li>`).join('')}</ol>`),
    box('exit', 4, 'Exit', 'trader-exit', int(s.variants), 'stop and target plans tested (range midpoint, range low, 0.5%, 1%, 1.5% stops × 1R, 1.5R, 2R)',
      `<ol>${all.map(p => `<li><span><b>${esc(p.sym)}</b> stop ${esc(fmt(p.plan.stop))}, target ${esc(fmt(p.plan.target))}</span><span>${p.plan.tR}R</span></li>`).join('')}</ol>`),
    box('timemachine', 5, 'Time Machine', 'trader-timemachine', int(s.replays), `replays · ${int(s.sessions_backtested)} past sessions re-run by the same rules`, leaderboard(), true),
    box('budget', 6, 'Budget', 'trader-budget', d.budget.sized, `finalists sized to max loss ₹${int(M.rules.india.max_loss_per_trade_usd)} / $${M.rules.crypto.max_loss_per_trade_usd} a trade`,
      `<ol>${all.map(p => `<li><span><b>${esc(p.sym)}</b> ${p.plan.qty} ${p.kind === 'crypto' ? 'coins' : 'shares'}</span><span class="num">risk ${esc(fmt(p.plan.loss))}</span></li>`).join('')}</ol>`),
    box('risk', 7, 'Risk', 'trader-risk', `${d.risk.pass} <span style="font-size:18px;color:var(--mute)">PASS</span> · ${d.risk.block} <span style="font-size:18px;color:var(--mute)">BLOCK</span>`, `${int(s.checks)} checks against your config`,
      `<ol>${all.map(p => `<li><span><b>${esc(p.sym)}</b> ${esc((p.risk.checks.find(c => !c.ok) || {}).text || 'all checks passed')}</span><span class="tag ${p.risk.verdict === "PASS" ? "tpass" : "tblock"}">${p.risk.verdict}</span></li>`).join('')}</ol>`),
    box('broker', 8, 'Broker (paper)', 'trader-broker, paper-local', E.books.india.open.length + E.books.crypto.open.length, 'open paper trades · no real orders, ever, without your yes in Claude',
      `<ol>${[...E.books.india.open, ...E.books.crypto.open].map(o => `<li><span><b>${esc(o.sym)}</b> ${o.qty} at ${esc(fmt(o.entry))}</span><span>${esc(o.opened_at.slice(11, 16))}</span></li>`).join('') || '<li>Nothing open.</li>'}</ol><p class="meta" style="margin:8px 0 0"><a href="#book">See the full journal</a></p>`),
    box('alerts', 9, 'Alerts', 'trader-alerts', E.alerts.length, 'recent alerts: entries, stops, targets, flat-by, scanner hits, volume spikes',
      `<div class="scroll"><ol>${E.alerts.slice(0, 30).map(a => `<li><span>${esc(a.text)}</span><span class="meta" style="margin:0">${esc((a.at || '').slice(11, 16))}</span></li>`).join('')}</ol></div>`),
    box('analyst', 10, 'Analyst', 'trend, momentum and range from a year of daily bars', d.analyst.count, 'scorecards · click a column to sort', analystTable(), true),
    box('bigmoney', 11, 'Big money', 'unusual volume; stands in for the US-only Pelosi desk', (d.bigmoney.top || []).filter(x => x.ratio >= 1.5).length, 'symbols trading 1.5x their usual volume for this time of day',
      `<ol>${(d.bigmoney.top || []).map(x => `<li><span><b>${esc(x.name)}</b> <span class="${cls(x.chg)}">${pct(x.chg)}</span></span><span class="num">${x.ratio}x</span></li>`).join('')}</ol>`)
  ];
  $('deskgrid').innerHTML = html.join('');
  $('deskgrid').onclick = e => {
    const th = e.target.closest('th[data-k]'); if (th) { const k = th.dataset.k; anDir = anSort === k ? -anDir : -1; anSort = k; store.set('tm-ansort', k); document.querySelector('.desk[data-d="analyst"] .scroll').outerHTML = analystTable(); return; }
    const lb = e.target.closest('[data-lb]'); if (lb) { lbKind = lb.dataset.lb; document.querySelector('.desk[data-d="timemachine"] .lbw').outerHTML = leaderboard(true); }
  };
}
function leaderboard(inner) {
  const rows = E.leader.filter(x => lbKind === 'all' || x.kind === lbKind).slice(0, 40);
  const t = `<div class="lbw"><div class="chips" style="margin:10px 0">${[['all', 'All'], ['stock', 'NSE'], ['crypto', 'Crypto']].map(([k, l]) => `<button type="button" class="small" data-lb="${k}" aria-pressed="${k === lbKind}">${l}</button>`).join('')}</div>
  <div class="scroll"><table><thead><tr><th>#</th><th>Symbol</th><th class="r">Score</th><th>Best pattern</th><th class="r">Target first</th><th class="r">Stop first</th><th class="r">Avg R</th><th>Verdict</th><th class="r">Past days</th></tr></thead><tbody>${rows.map((x, i) => `<tr><td>${i + 1}</td><td><b>${esc(x.sym)}</b><small>${esc(x.name)}</small></td><td class="r">${x.score}</td><td>${x.stop === 'pct' ? x.stop_pct + '% stop' : esc(stopName[x.stop])}, ${x.tR}R</td><td class="r">${(x.tf * 100).toFixed(1)}%</td><td class="r">${(x.sf * 100).toFixed(1)}%</td><td class="r ${cls(x.ev)}">${sgn(x.ev)}</td><td>${esc(x.verdict)}</td><td class="r">${x.hist.fired ? x.hist.t + '/' + x.hist.s + '/' + x.hist.n : '–'}</td></tr>`).join('')}</tbody></table></div><p class="meta" style="margin:8px 0 0">Past days = target / stop / neither when the same rule ran on each of the last ~60 sessions.</p></div>`;
  return t;
}
function analystTable() {
  const rows = [...E.analyst].sort((a, b) => { const x = a[anSort], y = b[anSort]; return typeof x === 'string' ? anDir * -x.localeCompare(y) : anDir * ((x ?? -1e9) - (y ?? -1e9)); });
  return `<div class="scroll"><table><thead><tr>${anCols.map(([k, l]) => `<th data-k="${k}" class="${k === 'name' ? '' : 'r'}">${l}${anSort === k ? (anDir < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}</tr></thead><tbody>${rows.map(a => `<tr><td><b>${esc(a.name)}</b><small>${esc(a.sym)}</small></td><td class="r">${a.rsi ?? '–'}</td><td class="r ${cls(a.ret_1m)}">${pct(a.ret_1m)}</td><td class="r ${cls(a.ret_3m)}">${pct(a.ret_3m)}</td><td class="r ${cls(a.ret_1y)}">${pct(a.ret_1y)}</td><td class="r">${pct(a.from_hi52)}</td><td class="r">${a.atr_pct ?? '–'}</td><td class="r">${a.trend}</td></tr>`).join('')}</tbody></table></div>`;
}

load();
setInterval(load, 60000);
}
