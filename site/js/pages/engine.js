// Engine room: what the 11 desks did on the engine's last run on GitHub Actions. Everything
// here is a record of that run (a replay), not live activity, and the page says so.
import {t, add} from '../core/i18n.js';
import {store, on} from '../core/store.js';
import {D} from '../core/data.js';
import {esc, num, pct, money, cls, shortIntl, hm, ago, dp} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {info, empty, toast, countUp, reduced} from '../ui/dom.js';
import {sparkSVG} from '../ui/charts.js';

add({
  'en.title': ['Engine room', 'इंजन रूम', 'Engine room'],
  'en.sub': ['Every few minutes a GitHub Action runs eleven desks on free market data and publishes what they found. This page shows that record.', 'हर कुछ मिनट में एक GitHub Action मुफ़्त बाज़ार डेटा पर ग्यारह डेस्क चलाता है और नतीजे प्रकाशित करता है। यह पेज वही रिकॉर्ड दिखाता है।', 'Har kuch minute mein ek GitHub Action free market data pe gyarah desks chalata hai aur results publish karta hai. Ye page wahi record dikhata hai.'],
  'en.replay': ['Replay of the run at {t}', '{t} के रन का रीप्ले', '{t} ke run ka replay'], 'en.age': ['{a} ago · took {s} s', '{a} पहले · {s} सेकंड लगे', '{a} pehle · {s} second lage'],
  'en.cadence': ['Scheduled every 5 minutes in NSE hours and hourly otherwise. GitHub can start scheduled runs late, sometimes by many minutes.', 'NSE समय में हर 5 मिनट और बाक़ी समय हर घंटे निर्धारित। GitHub निर्धारित रन देर से, कभी-कभी कई मिनट बाद, शुरू कर सकता है।', 'NSE time mein har 5 minute aur baaki time har ghante scheduled. GitHub scheduled runs late, kabhi kai minute baad, shuru kar sakta hai.'],
  'en.log': ['Run log', 'रन लॉग', 'Run log'], 'en.logNote': ['The lines the engine wrote during that run, played back at their recorded pace.', 'उस रन में इंजन की लिखी पंक्तियाँ, उनकी दर्ज गति से दोहराई गईं।', 'Us run mein engine ki likhi lines, unki recorded speed se replay.'],
  'en.play': ['Play the log again', 'लॉग फिर चलाएँ', 'Log phir chalao'], 'en.desks': ['The eleven desks', 'ग्यारह डेस्क', 'Gyarah desks'],
  'en.c.symbols': ['symbols', 'सिंबल', 'symbols'], 'en.c.bars': ['5-minute bars', '5-मिनट बार', '5-minute bars'], 'en.c.replays': ['replays', 'रीप्ले', 'replays'], 'en.c.sessions': ['past sessions re-run', 'पिछले सत्र दोबारा', 'past sessions re-run'], 'en.c.headlines': ['headlines', 'सुर्खियाँ', 'headlines'], 'en.c.checks': ['risk checks', 'जोखिम जाँच', 'risk checks'],
  'en.claude': ['Use it with Claude', 'Claude के साथ इस्तेमाल करें', 'Claude ke saath use karo'],
  'en.claudeTxt': ['This repository is also the Day Trader skill pack, set up for India and crypto. Paste the repository link into Claude Code and say "install skill", then run the same desks yourself. Orders only ever go through /trader-broker, after a risk PASS and your typed yes, on paper by default.', 'यह रिपॉज़िटरी भारत और क्रिप्टो के लिए तैयार Day Trader स्किल पैक भी है। Claude Code में लिंक पेस्ट करें और "install skill" कहें, फिर यही डेस्क ख़ुद चलाएँ। ऑर्डर सिर्फ़ /trader-broker से जाते हैं, रिस्क PASS और आपकी लिखी हाँ के बाद, डिफ़ॉल्ट रूप से पेपर पर।', 'Ye repository India aur crypto ke liye set Day Trader skill pack bhi hai. Claude Code mein link paste karo aur "install skill" bolo, phir yahi desks khud chalao. Orders sirf /trader-broker se jaate hain, risk PASS aur aapki typed yes ke baad, default paper pe.'],
  'en.copy': ['Copy', 'कॉपी', 'Copy'], 'en.copied': ['Copied', 'कॉपी हुआ', 'Copy ho gaya'],
  'en.how': ['How it works: prices are free, delayed Yahoo Finance data; crypto ticks live from Binance in your browser when it can reach it. The Time Machine draws past 5-minute bars from the same time of day to replay the rest of the session; it is a simulation, not a prediction. The paper portfolio is simulated. Educational only. Not investment advice. Not a SEBI-registered adviser. Most people who day trade lose money.', 'कैसे काम करता है: भाव मुफ़्त, देरी वाले Yahoo Finance डेटा से हैं; क्रिप्टो आपके ब्राउज़र में Binance से लाइव आता है जब पहुँच हो। टाइम मशीन बाकी सत्र दोहराने के लिए दिन के उसी समय के पुराने 5-मिनट बार लेती है; यह सिमुलेशन है, भविष्यवाणी नहीं। पेपर पोर्टफ़ोलियो सिमुलेटेड है। सिर्फ़ शिक्षा के लिए। निवेश सलाह नहीं। SEBI-पंजीकृत सलाहकार नहीं। ज़्यादातर डे ट्रेडर पैसा खोते हैं।', 'Kaise kaam karta hai: prices free, delayed Yahoo Finance data se hain; crypto aapke browser mein Binance se live aata hai jab pahunch ho. Time Machine baaki session replay karne ke liye din ke same time ke purane 5-minute bars leti hai; ye simulation hai, prediction nahi. Paper portfolio simulated hai. Sirf education ke liye. Investment advice nahi. SEBI-registered adviser nahi. Zyadatar day traders paisa khote hain.'],
  'en.sectors': ['Sectors today', 'आज के सेक्टर', 'Aaj ke sectors'], 'en.scan': ['Scanner results', 'स्कैनर नतीजे', 'Scanner results'],
  'en.scan.india_orb': ['NSE opening-range breakouts', 'NSE ओपनिंग-रेंज ब्रेकआउट', 'NSE opening-range breakouts'], 'en.scan.india_daily': ['NSE daily setups', 'NSE दैनिक सेटअप', 'NSE daily setups'], 'en.scan.crypto_orb': ['Crypto opening-range breakouts', 'क्रिप्टो ओपनिंग-रेंज ब्रेकआउट', 'Crypto opening-range breakouts'],
  'en.scan.none': ['The scanner did not run on this update.', 'इस अपडेट में स्कैनर नहीं चला।', 'Is update mein scanner nahi chala.'], 'en.scan.nohits': ['No hits on this update.', 'इस अपडेट में कोई हिट नहीं।', 'Is update mein koi hit nahi.'],
  'en.scan.note': ['A hit matched a rule. It is not a recommendation.', 'हिट ने एक नियम से मेल खाया। यह सलाह नहीं है।', 'Hit ne ek rule se match kiya. Ye recommendation nahi hai.'],
  'en.more': ['and {n} more', 'और {n}', 'aur {n}'], 'en.leader': ['Time Machine leaderboard', 'टाइम मशीन लीडरबोर्ड', 'Time Machine leaderboard'],
  'en.leaderNote': ['Score ranks ideas from 0 to 100; it is not a probability. Odds are from in-sample replays of the best of up to 9 stop and target variants.', 'स्कोर विचारों को 0 से 100 में क्रम देता है; यह संभावना नहीं। ऑड्स 9 तक स्टॉप-टारगेट विकल्पों में सबसे अच्छे के इन-सैंपल रीप्ले से हैं।', 'Score ideas ko 0 se 100 mein rank karta hai; ye probability nahi. Odds 9 tak stop-target variants mein best ke in-sample replays se hain.'],
  'en.analyst': ['Analyst scorecards', 'एनालिस्ट स्कोरकार्ड', 'Analyst scorecards'], 'en.sort': ['Select a column to sort', 'क्रम के लिए कॉलम चुनें', 'Sort ke liye column chuno'],
  'en.alerts': ['Alerts', 'अलर्ट', 'Alerts'], 'en.bigmoney': ['Unusual volume', 'असामान्य वॉल्यूम', 'Unusual volume'], 'en.news': ['Headlines checked', 'जाँची सुर्खियाँ', 'Headlines check hui']
});
const DESKS = [
  ['scanner', 'Scanner', 'trader-scanner', 'data'], ['news', 'News', 'trader-news', 'news'], ['entry', 'Entry', 'trader-entry', 'entry'], ['exit', 'Exit', 'trader-exit', 'exit'],
  ['timemachine', 'Time Machine', 'trader-timemachine', 'dice'], ['budget', 'Budget', 'trader-budget', 'wallet'], ['risk', 'Risk', 'trader-risk', 'shield'], ['broker', 'Broker (paper)', 'trader-broker', 'trade'],
  ['alerts', 'Alerts', 'trader-alerts', 'bolt'], ['analyst', 'Analyst', 'trader-analyst', 'trend'], ['bigmoney', 'Big money', 'stands in for trader-pelosi', 'volume']
];
const SETUP = {orb: 'Opening-range breakout', breakout_20d: '20-day breakout', bull_flag: 'Bull flag', reclaim_ma20: 'Reclaimed 20-day average', oversold: 'Oversold', oversold_bounce: 'Oversold bounce'};
const AN_COLS = [['name', 'Name'], ['price', 'Price'], ['chg', 'Day %'], ['trend', 'Trend /3'], ['rsi', 'RSI'], ['atr_pct', 'ATR %'], ['ret_1m', '1M %'], ['ret_3m', '3M %'], ['ret_1y', '1Y %'], ['from_hi52', 'From 52w high %']];

export function render(v) {
  let timer = null, anSort = store.get('ansort', 'trend'), anDir = -1, lbKind = 'all';
  const fp = (x, crypto) => x == null ? '–' : (crypto ? '$' : '₹') + Number(x).toLocaleString('en-IN', {minimumFractionDigits: Math.min(dp(x), 2), maximumFractionDigits: dp(x)});
  function draw() {
    const E = D.engine, M = D.market;
    if (!E) { v.innerHTML = `<div class="pagehead"><div><h1>${esc(t('en.title'))}</h1></div></div><div class="card">${empty(esc(t('home.noData')))}</div>`; return; }
    const s = E.stats, d = E.desks, all = [...E.picks.stock, ...E.picks.crypto], isC = p => p.kind === 'crypto';
    const stat = {
      scanner: `${num(s.scanned)} charts · ${d.scanner.hit_count} hits`, news: `${num(s.headlines)} headlines`, entry: `${all.length} entry plans`, exit: `${num(s.variants)} plans tested`,
      timemachine: `${shortIntl(s.replays)} replays`, budget: `${d.budget.sized} sized`, risk: `${d.risk.pass} PASS · ${d.risk.block} BLOCK`, broker: `${E.books.india.open.length + E.books.crypto.open.length} open`,
      alerts: `${E.alerts.length} alerts`, analyst: `${d.analyst.count} scorecards`, bigmoney: `${(d.bigmoney.top || []).filter(x => x.ratio >= 1.5).length} spikes`};
    const scan = M?.scanner || {};
    const sectors = (M?.indices || []).filter(x => x.sym.startsWith('^CNX') || x.sym.includes('MIDCAP'));
    v.innerHTML = `<div class="pagehead"><div><div class="eyebrow vi">${icon('engine')} ${esc(t('nav.engine') === 'nav.engine' ? 'Engine' : t('nav.engine'))}</div><h1>${esc(t('en.title'))}</h1><p>${esc(t('en.sub'))}</p></div>
        <div class="right"><span class="runbadge replay">${esc(t('en.replay', {t: E.built_ist}))}</span><div class="small faint" style="margin-top:4px">${esc(t('en.age', {a: ago(Date.now() - E.built_at * 1000, t), s: E.seconds}))}</div></div></div>
      <p class="small muted">${icon('clock')} ${esc(t('en.cadence'))}</p>
      <div class="tiles section">${[['symbols', s.symbols], ['bars', s.bars], ['replays', s.replays], ['sessions', s.sessions_backtested], ['headlines', s.headlines], ['checks', s.checks]].map(([k, x]) => `<div class="tile"><div class="v num" data-n="${x}">0</div><div class="small faint">${esc(t('en.c.' + k))}</div></div>`).join('')}</div>
      <div class="grid g2 section">
        <div class="card"><div class="cardhead"><h3>${icon('summary')} ${esc(t('en.log'))}</h3><button class="btn sm ghost" id="replay">${icon('play')}${esc(t('en.play'))}</button></div><p class="small faint" style="margin-top:-6px">${esc(t('en.logNote'))}</p><pre class="code term" id="log" aria-live="off" style="max-height:340px;overflow:auto"></pre></div>
        <div class="card"><h3>${icon('engine')} ${esc(t('en.desks'))}</h3><ol class="pipeline" style="margin-top:10px">${DESKS.map(([k, n, code, ic], i) => `<li class="done"><span class="wire"></span><div class="node">${icon(ic)}</div><div class="stepcard"><button type="button" data-desk="${k}"><div class="grow"><div class="st">${i + 1}. ${esc(n)}</div><div class="res">${esc(stat[k])}</div><div class="small faint"><code>${esc(code)}</code></div></div>${icon('right', 'chev')}</button></div></li>`).join('')}</ol></div>
      </div>
      ${sectors.length ? `<div class="card section"><h3>${icon('volume')} ${esc(t('en.sectors'))}</h3><div class="grid g4" style="margin-top:8px">${sectors.map(x => `<div class="tile"><div class="small muted ellipsis">${esc(x.name)}</div><div class="v num ${cls(x.chg)}">${pct(x.chg)}</div>${x.spark ? sparkSVG(x.spark.filter((_, i) => i % 2 === 0), x.chg >= 0, 120, 30) : ''}</div>`).join('')}</div></div>` : ''}
      <div class="card section" id="d-scanner"><div class="cardhead"><h3>${icon('data')} ${esc(t('en.scan'))}</h3><span class="small faint">${esc(t('en.scan.note'))}</span></div><div class="grid g3">${['india_orb', 'india_daily', 'crypto_orb'].map(k => { const doc = scan[k], hits = doc?.hits || [];
        return `<div><h4>${esc(t('en.scan.' + k))}</h4><p class="small faint">${doc?.as_of ? 'as of ' + esc(doc.as_of) : ''}</p>${!doc ? `<p class="small muted">${esc(t('en.scan.none'))}</p>` : !hits.length ? `<p class="small muted">${esc(t('en.scan.nohits'))}${doc.note ? ' ' + esc(doc.note) : ''}</p>` : `<ul class="list">${hits.slice(0, 8).map(h => `<li class="btnrow" data-go="${esc(h.symbol)}" tabindex="0"><div class="grow"><b>${esc(h.symbol)}</b><div class="small faint">${esc((h.setups || []).map(x => SETUP[x] || x).join(', '))}${h.at ? ' · ' + esc(h.at) : ''}</div></div><span class="num small">${h.price != null ? esc(String(h.price)) : ''}</span></li>`).join('')}</ul>${hits.length > 8 ? `<p class="small faint">${esc(t('en.more', {n: hits.length - 8}))}</p>` : ''}`}</div>`; }).join('')}</div></div>
      <div class="grid g2 section">
        <div class="card" id="d-news"><h3>${icon('news')} ${esc(t('en.news'))}</h3><p class="small faint">${num(s.headlines)} · tone is keyword-based</p><ul class="list" style="max-height:360px;overflow:auto">${(d.news.items || []).slice(0, 30).map(n => `<li><span class="dot ${n.sent > 0 ? 'on' : n.sent < 0 ? 'rd' : ''}"></span><div class="grow"><b>${esc(n.sym)}</b> <a href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a><div class="small faint">${esc(n.source || '')}${n.time ? ' · ' + esc(String(n.time).slice(0, 16)) : ''}</div></div></li>`).join('') || `<li class="muted">–</li>`}</ul></div>
        <div class="card" id="d-entry"><h3>${icon('entry')} Entry, exit, budget and risk</h3><div class="tablewrap"><table class="t"><thead><tr><th></th><th>Entry</th><th class="r">Stop</th><th class="r">Target</th><th class="r">Size</th><th class="r">Risk</th><th>Verdict</th></tr></thead><tbody>${all.map(p => `<tr class="btnrow" data-go="${esc(p.sym)}" tabindex="0"><td><b>${esc(p.sym)}</b></td><td class="small">${p.plan.mode === 'next' ? 'next session from ' : 'now at '}${esc(p.plan.entry_time || '')}${isC(p) ? ' UTC' : ''}<div class="num">${fp(p.plan.entry, isC(p))}</div></td><td class="r num">${fp(p.plan.stop, isC(p))}</td><td class="r num">${fp(p.plan.target, isC(p))}<div class="small faint">${p.plan.tR}R</div></td><td class="r num">${p.plan.qty}</td><td class="r num">${fp(p.plan.loss, isC(p))}</td><td><span class="tag ${p.risk.verdict === 'PASS' ? 'em' : 'rd'}">${esc(p.risk.verdict)}</span><div class="small faint">${esc((p.risk.checks.find(c => !c.ok) || {}).text || 'all checks passed')}</div></td></tr>`).join('')}</tbody></table></div></div>
      </div>
      <div class="card section" id="d-timemachine"><div class="cardhead"><h3>${icon('dice')} ${esc(t('en.leader'))}</h3><div class="chips">${[['all', 'All'], ['stock', 'NSE'], ['crypto', 'Crypto']].map(([k, l]) => `<button class="chip" data-lb="${k}" aria-pressed="${k === lbKind}">${l}</button>`).join('')}</div></div><p class="small faint" style="margin-top:-6px">${esc(t('en.leaderNote'))}</p><div id="lb"></div></div>
      <div class="grid g2 section">
        <div class="card" id="d-broker"><h3>${icon('trade')} Broker (paper)</h3><p class="small faint">trader-broker, paper-local · no real orders, ever</p><ul class="list">${[...E.books.india.open, ...E.books.crypto.open].map(o => `<li><div class="grow"><b>${esc(o.sym)}</b> <span class="small faint">${o.qty} at ${esc(String(o.entry))}</span></div><span class="small faint">${esc((o.opened_at || '').slice(11, 16))}</span></li>`).join('') || `<li class="muted">Nothing open.</li>`}</ul><a class="linkbtn small" href="#/portfolio/engine">${icon('portfolio')} Engine paper book</a></div>
        <div class="card" id="d-alerts"><h3>${icon('bolt')} ${esc(t('en.alerts'))}</h3><ul class="list" style="max-height:300px;overflow:auto">${E.alerts.slice(0, 30).map(a => `<li><div class="grow small">${esc(a.text)}</div><span class="small faint">${esc((a.at || '').slice(11, 16))}</span></li>`).join('') || `<li class="muted">–</li>`}</ul></div>
      </div>
      <div class="card section" id="d-analyst"><div class="cardhead"><h3>${icon('trend')} ${esc(t('en.analyst'))}</h3><span class="small faint">${esc(t('en.sort'))}</span></div><div id="an"></div></div>
      <div class="card section" id="d-bigmoney"><h3>${icon('volume')} ${esc(t('en.bigmoney'))}</h3><p class="small faint">Symbols trading at least 1.5× their usual volume for this time of day. Stands in for the US-only Pelosi desk.</p><div class="grid g3">${(d.bigmoney.top || []).map(x => `<div class="tile btnrow" data-go="${esc(x.sym)}" tabindex="0"><div class="row between"><b class="ellipsis">${esc(x.name)}</b><span class="num">${x.ratio}×</span></div><div class="small num ${cls(x.chg)}">${pct(x.chg)}</div></div>`).join('')}</div></div>
      <div class="card section accent-vi" id="claude"><h3>${icon('ai')} ${esc(t('en.claude'))}</h3><p>${esc(t('en.claudeTxt'))}</p><pre class="code" id="install"></pre><button class="btn sm ghost" id="copy">${icon('book')}${esc(t('en.copy'))}</button></div>
      <p class="footnote">${esc(t('en.how'))}</p>`;
    for (const el of v.querySelectorAll('[data-n]')) countUp(el, +el.dataset.n, x => num(x), 1200);
    const repo = (() => { const m = location.hostname.match(/^([^.]+)\.github\.io$/); const p = location.pathname.split('/').filter(Boolean)[0]; return m ? `https://github.com/${m[1]}/${p || m[1] + '.github.io'}` : 'https://github.com/mayank1313khalsa-del/tradomania'; })();
    v.querySelector('#install').textContent = `${repo}\n\ninstall skill\n\nThen, in Claude Code:\n/trader-budget set my rules\n/trader-scanner orb`;
    drawLb(); drawAn(); playLog();
  }
  function drawLb() {
    const E = D.engine, rows = E.leader.filter(x => lbKind === 'all' || x.kind === lbKind).slice(0, 40);
    v.querySelector('#lb').innerHTML = `<div class="tablewrap"><table class="t"><thead><tr><th>#</th><th></th><th class="r">Score</th><th>Best pattern</th><th class="r">Target first</th><th class="r">Stop first</th><th class="r adv-only">Avg R</th><th class="adv-only">Verdict</th><th class="r">Past sessions</th></tr></thead><tbody>${rows.map((x, i) => `<tr class="btnrow" data-go="${esc(x.sym)}" tabindex="0"><td class="faint">${i + 1}</td><td><b>${esc(x.sym)}</b> <span class="small faint">${esc(x.name || '')}</span></td><td class="r num">${Math.round(x.score)}</td><td class="small">${esc(x.stop || '')} · ${x.tR}R</td><td class="r num up">${x.tf != null ? (x.tf * 100).toFixed(0) + '%' : '–'}</td><td class="r num dn">${x.sf != null ? (x.sf * 100).toFixed(0) + '%' : '–'}</td><td class="r num adv-only ${cls(x.ev)}">${x.ev != null ? (x.ev >= 0 ? '+' : '−') + Math.abs(x.ev).toFixed(2) : '–'}</td><td class="small adv-only">${esc(x.verdict || '')}</td><td class="r num">${x.hist ? `${x.hist.fired} <span class="small faint">(${x.hist.t}/${x.hist.s}/${x.hist.n})</span>` : '–'}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function drawAn() {
    const rows = [...D.engine.analyst].sort((a, b) => { const x = a[anSort], y = b[anSort]; return typeof x === 'string' ? anDir * -x.localeCompare(y) : anDir * ((x ?? -1e9) - (y ?? -1e9)); });
    v.querySelector('#an').innerHTML = `<div class="tablewrap" style="max-height:480px"><table class="t"><thead><tr>${AN_COLS.map(([k, l]) => `<th class="${k === 'name' ? '' : 'r'}"><button class="linkbtn small" data-sort="${k}" aria-sort="${anSort === k ? (anDir < 0 ? 'descending' : 'ascending') : 'none'}">${esc(l)}${anSort === k ? (anDir < 0 ? ' ↓' : ' ↑') : ''}</button></th>`).join('')}</tr></thead><tbody>${rows.map(a => `<tr class="btnrow" data-go="${esc(a.sym)}" tabindex="0"><td><b>${esc(a.name)}</b> <span class="small faint">${esc(a.sym)}</span></td><td class="r num">${fp(a.price, a.kind === 'crypto')}</td><td class="r num ${cls(a.chg)}">${pct(a.chg)}</td><td class="r num">${a.trend}</td><td class="r num">${a.rsi != null ? Math.round(a.rsi) : '–'}</td><td class="r num">${a.atr_pct != null ? (+a.atr_pct).toFixed(1) : '–'}</td>${['ret_1m', 'ret_3m', 'ret_1y', 'from_hi52'].map(k => `<td class="r num ${cls(a[k])}">${a[k] != null ? pct(a[k], 1) : '–'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function playLog() {
    clearTimeout(timer);
    const el = v.querySelector('#log'); if (!el) return;
    const log = D.engine.log || []; el.textContent = '';
    if (reduced()) { el.textContent = log.map(l => `${l.t ?? ''}  [${l.desk}] ${l.msg}`).join('\n'); return; }
    let i = 0;
    const step = () => { if (!el.isConnected || i >= log.length) return; const l = log[i++]; el.textContent += `${typeof l.t === 'number' ? l.t.toFixed(1) + 's' : (l.t ?? '')}  [${l.desk}] ${l.msg}\n`; el.scrollTop = el.scrollHeight; const next = log[i]; const gap = next && typeof next.t === 'number' && typeof l.t === 'number' ? Math.min(900, Math.max(60, (next.t - l.t) * 120)) : 160; timer = setTimeout(step, gap); };
    step();
  }
  v.addEventListener('click', e => {
    const desk = e.target.closest('[data-desk]'); if (desk) { const k = desk.dataset.desk, id = {entry: 'd-entry', exit: 'd-entry', budget: 'd-entry', risk: 'd-entry'}[k] || 'd-' + k; v.querySelector('#' + id)?.scrollIntoView({behavior: reduced() ? 'auto' : 'smooth', block: 'start'}); return; }
    const lb = e.target.closest('[data-lb]'); if (lb) { lbKind = lb.dataset.lb; for (const b of v.querySelectorAll('[data-lb]')) b.setAttribute('aria-pressed', b === lb); drawLb(); return; }
    const so = e.target.closest('[data-sort]'); if (so) { const k = so.dataset.sort; anDir = anSort === k ? -anDir : -1; anSort = k; store.set('ansort', k); drawAn(); return; }
    if (e.target.closest('#replay')) { playLog(); return; }
    if (e.target.closest('#copy')) { navigator.clipboard?.writeText(v.querySelector('#install').textContent).then(() => toast(esc(t('en.copied')), 'ok'), () => {}); return; }
    if (e.target.closest('a')) return;
    const go = e.target.closest('[data-go]'); if (go) location.hash = '#/discover/' + encodeURIComponent(go.dataset.go);
  });
  v.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-go]')) { e.preventDefault(); location.hash = '#/discover/' + encodeURIComponent(e.target.dataset.go); } });
  const off = on('data', draw);
  draw();
  return () => { off(); clearTimeout(timer); };
}
void info; void money; void hm;
