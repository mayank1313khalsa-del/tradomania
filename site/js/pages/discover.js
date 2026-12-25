// Discover: every stock, index, coin and demo instrument, with a simple detail page each.
import {t, add, tri} from '../core/i18n.js';
import {D, DEMO, quote, getBars, binanceDays, demoHistory, findSym, ruleStatus, education} from '../core/data.js';
import {tradable} from '../core/paperctl.js';
import {openAsk} from '../ui/askbar.js';
import {settings} from '../core/store.js';
import {esc, pct, cls, num, short, shortIntl, ago, fmtR} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {seg, onSeg, info, empty, skel} from '../ui/dom.js';
import {Candles} from '../ui/charts.js';
import {symRow, onRowClick, bindLive, fmtPx, fmtLevel, quoteLabel, quoteDot, marketOf, symBadge, todayLink} from '../ui/common.js';
import {nseStatus, fmtIST} from '../core/clock.js';

add({
  'disc.moves': ['The latest one-day move of every name here, best to worst', 'यहाँ हर नाम की ताज़ा एक दिन की चाल, सबसे अच्छी से सबसे बुरी', 'Yahan har naam ki latest one-day move, best se worst'], 'disc.updn': ['{u} up, {d} down', '{u} ऊपर, {d} नीचे', '{u} upar, {d} neeche'],
  'disc.title': ['Discover', 'खोजें', 'Discover'], 'disc.sub': ['Every stock, index and coin we follow. Tap one to see its chart and the basics.', 'हर शेयर, इंडेक्स और कॉइन जिन्हें हम देखते हैं। चार्ट और बुनियादी बातें देखने के लिए टैप करें।', 'Har stock, index aur coin jo hum follow karte hain. Chart aur basics dekhne ke liye tap karo.'],
  'disc.all': ['All', 'सभी', 'Sab'], 'disc.stocks': ['Stocks', 'शेयर', 'Stocks'], 'disc.indices': ['Indices', 'इंडेक्स', 'Indices'], 'disc.crypto': ['Crypto', 'क्रिप्टो', 'Crypto'], 'disc.demo': ['Demo', 'डेमो', 'Demo'],
  'disc.sort': ['Sort', 'क्रम', 'Sort'], 'disc.movers': ['Biggest moves', 'सबसे बड़ी चाल', 'Sabse badi chaal'], 'disc.name': ['Name', 'नाम', 'Naam'], 'disc.gainers': ['Up most', 'सबसे ज़्यादा ऊपर', 'Sabse zyada upar'], 'disc.losers': ['Down most', 'सबसे ज़्यादा नीचे', 'Sabse zyada neeche'],
  'disc.count': ['{n} shown', '{n} दिख रहे', '{n} dikh rahe'],
  'disc.analyse': ['Analyse step by step', 'कदम-दर-कदम विश्लेषण', 'Step-by-step analysis'], 'disc.practise': ['Practise a trade', 'ट्रेड का अभ्यास', 'Trade practice karo'],
  'disc.chart': ['Latest session, 5-minute candles', 'ताज़ा सत्र, 5-मिनट कैंडल', 'Latest session, 5-minute candles'],
  'disc.chartC': ['Last 24 hours, 5-minute candles (Binance, UTC)', 'पिछले 24 घंटे, 5-मिनट कैंडल (Binance, UTC)', 'Last 24 ghante, 5-minute candles (Binance, UTC)'],
  'disc.chartD': ['Fictional demo chart', 'काल्पनिक डेमो चार्ट', 'Fictional demo chart'],
  'disc.noChart': ['No chart data for this symbol right now.', 'अभी इस सिंबल का चार्ट डेटा नहीं है।', 'Abhi is symbol ka chart data nahi hai.'],
  'disc.facts': ['The basics', 'बुनियादी बातें', 'Basics'], 'disc.dayRange': ['Day range', 'दिन की रेंज', 'Din ki range'], 'disc.yearRange': ['52-week range', '52 हफ़्ते की रेंज', '52-week range'],
  'disc.trend': ['Trend checks up', 'ऊपर वाले ट्रेंड चेक', 'Trend checks up'], 'disc.ret': ['Returns', 'रिटर्न', 'Returns'], 'disc.vol': ['Volume today', 'आज का वॉल्यूम', 'Aaj ka volume'], 'disc.vol1': ['Volume that day', 'उस दिन का वॉल्यूम', 'Us din ka volume'],
  'disc.engine': ['What the engine noticed', 'इंजन ने क्या देखा', 'Engine ne kya dekha'], 'disc.record': ['The engine\'s record for this symbol', 'इस सिंबल पर इंजन का रिकॉर्ड', 'Is symbol pe engine ka record'],
  'disc.recordTxt': ['{n} past breakouts tested walk-forward, after costs: target first {t}, stop first {s}, neither {e}; average {r} a trade. Now: {now}.', '{n} पुराने ब्रेकआउट वॉक-फ़ॉरवर्ड, लागत के बाद: टारगेट पहले {t}, स्टॉप पहले {s}, कोई नहीं {e}; औसत {r} प्रति ट्रेड। अभी: {now}।', '{n} purane breakouts walk-forward, costs ke baad: target pehle {t}, stop pehle {s}, koi nahi {e}; average {r} per trade. Abhi: {now}.'],
  'disc.recordFew': ['Fewer than 30 trades: treat this as a diary, not as proof.', '30 से कम ट्रेड: इसे डायरी मानें, सबूत नहीं।', '30 se kam trades: ise diary maano, proof nahi.'],
  'disc.recordRule': ['Market-wide, the breakout rule is {why}', 'पूरे बाज़ार में ब्रेकआउट नियम की स्थिति: {why}', 'Poore market mein breakout rule ki sthiti: {why}'],
  'disc.newsNote': ['Collected by the engine from Google News and Yahoo. Tone is a simple keyword count, not a judgement.', 'इंजन ने Google News और Yahoo से जुटाईं। टोन सिर्फ़ शब्दों की गिनती है, फ़ैसला नहीं।', 'Engine ne Google News aur Yahoo se collect ki. Tone sirf keyword count hai, judgement nahi.'],
  'disc.fictional': ['Fictional instrument. Its prices are generated in your browser for practice and are not real market data.', 'काल्पनिक इंस्ट्रूमेंट। इसके भाव अभ्यास के लिए आपके ब्राउज़र में बनते हैं, असली बाज़ार डेटा नहीं।', 'Fictional instrument. Iske prices practice ke liye aapke browser mein bante hain, real market data nahi.'],
  'disc.trendTxt': ['{n} of 3: price above its 20-, 50- and 200-day averages', '3 में से {n}: भाव अपने 20, 50 और 200-दिन औसत से ऊपर', '3 mein se {n}: price apne 20, 50 aur 200-day average se upar'],
  'disc.back': ['All instruments', 'सभी इंस्ट्रूमेंट', 'Saare instruments']
});

export function render(v, [sym]) {
  if (sym) return detail(v, decodeURIComponent(sym));
  let filter = 'all', sort = 'movers', q = '';
  const offs = [];
  v.innerHTML = `<div class="pagehead"><div><h1>${esc(t('disc.title'))}</h1><p>${esc(t('disc.sub'))}${education() ? ' ' + esc(t('data.eduNote')) : ''}</p></div></div>
    <figure class="moves" id="moves"></figure><div class="stack" style="gap:12px"><div class="inputwrap">${icon('search')}<input class="input" id="dq" placeholder="${esc(t('pick.ph'))}" autocomplete="off" aria-label="${esc(t('c.search'))}"></div>
    <div class="row between">${seg('df', [['all', t('disc.all')], ['stock', t('disc.stocks')], ['index', t('disc.indices')], ['crypto', t('disc.crypto')], ['demo', t('disc.demo')]], filter)}
    <label class="row small muted" style="gap:8px">${esc(t('disc.sort'))}<select class="input" id="ds" style="min-height:38px;width:auto;font-size:14px"><option value="movers">${esc(t('disc.movers'))}</option><option value="gainers">${esc(t('disc.gainers'))}</option><option value="losers">${esc(t('disc.losers'))}</option><option value="name">${esc(t('disc.name'))}</option></select></label></div></div>
    <div class="card" style="margin-top:14px;padding:6px 12px"><ul class="list" id="dl"></ul></div><p class="small faint" id="dc"></p>
    ${education() ? '' : `<p class="footnote">${esc(t('data.delayedNote'))}</p>`}`;
  const chg = r => { const qq = quote(r.sym); const b = qq?.open24 || r.prev; return b && qq?.price ? (qq.price / b - 1) * 100 : (r.chg ?? 0); };
  const draw = () => {
    let rows = [...D.universe, ...DEMO].filter(r => filter === 'all' ? r.kind !== 'demo' : r.kind === filter);
    if (q) rows = rows.filter(r => r.sym.toLowerCase().includes(q) || (r.name || '').toLowerCase().includes(q) || (r.sector || '').toLowerCase().includes(q));
    rows.sort(sort === 'name' ? (a, b) => (a.name || a.sym).localeCompare(b.name || b.sym) : sort === 'gainers' ? (a, b) => chg(b) - chg(a) : sort === 'losers' ? (a, b) => chg(a) - chg(b) : (a, b) => Math.abs(chg(b)) - Math.abs(chg(a)));
    v.querySelector('#dl').innerHTML = rows.length ? rows.map(r => symRow(r)).join('') : `<li>${empty(esc(t('pick.none', {q})))}</li>`;
    v.querySelector('#dc').textContent = t('disc.count', {n: rows.length});
    const by = rows.map(r => [r, chg(r)]).filter(x => Number.isFinite(x[1])).sort((a, b) => b[1] - a[1]), top = Math.max(1, ...by.map(x => Math.abs(x[1]))), box = v.querySelector('#moves');
    box.innerHTML = by.length > 7 ? `<div class="bars" role="img" aria-label="${esc(t('disc.moves'))}">${by.map(([r, c], i) => `<a href="#/discover/${encodeURIComponent(r.sym)}" tabindex="-1" data-tip="${esc((r.name || r.sym) + '  ' + pct(c))}" class="${cls(c)}" style="--h:${(Math.abs(c) / top).toFixed(3)};--i:${i}"><i></i></a>`).join('')}</div><figcaption><span>${esc(t('disc.moves'))}</span><b id="movetip">${esc(t('disc.updn', {u: by.filter(x => x[1] > 0).length, d: by.filter(x => x[1] < 0).length}))}</b></figcaption>` : '';
  };
  v.querySelector('#moves').addEventListener('pointerover', e => { const a = e.target.closest('[data-tip]'); if (a) v.querySelector('#movetip').textContent = a.dataset.tip; });
  v.querySelector('#dq').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); draw(); });
  v.querySelector('#ds').addEventListener('change', e => { sort = e.target.value; draw(); });
  onSeg(v, 'df', val => { filter = val; draw(); });
  onRowClick(v.querySelector('#dl'), s => location.hash = '#/discover/' + encodeURIComponent(s));
  draw(); offs.push(bindLive(v));
  const re = () => draw(); addEventListener('t2:data', re);
  return () => { offs.forEach(f => f()); removeEventListener('t2:data', re); };
}

function detail(v, sym) {
  const row = findSym(sym);
  if (!row) { v.innerHTML = `<a class="linkbtn" href="#/discover">${icon('left')}${esc(t('disc.back'))}</a>${empty(esc(t('disc.notFound', {s: sym})))}`; return; }
  const m = marketOf(row), q = quote(sym), an = (D.engine?.analyst || []).find(a => a.sym === sym) || row.card, pick = [...(D.engine?.picks?.stock || []), ...(D.engine?.picks?.crypto || [])].find(p => p.sym === sym);
  const lead = (D.engine?.leader || []).find(x => x.sym === sym), rs = ruleStatus(m), pc0 = x => x == null ? '–' : Math.round(x * 100) + '%';
  const news = (D.engine?.desks?.news?.items || []).filter(n => n.sym === sym).concat(pick?.news || []).filter((n, i, a) => a.findIndex(x => x.title === n.title) === i).slice(0, 6);
  const base = q?.open24 || row.prev, c = base && q?.price ? (q.price / base - 1) * 100 : row.chg;
  const ql = quoteLabel(sym);
  v.addEventListener('click', e => { if (e.target.closest('#askit')) openAsk({label: t('edu.ask', {n: row.name || sym}), do: {kind: 'about', who: {sym, market: m, name: row.name || sym}}}); });
  v.innerHTML = `<a class="linkbtn" href="#/discover">${icon('left')}${esc(t('disc.back'))}</a>
  <div class="pagehead" style="margin-top:8px"><div class="row" style="gap:14px">${symBadge(row)}<div><h1 style="font-size:clamp(24px,5vw,32px)">${esc(row.name || sym)}</h1><div class="small muted">${esc(sym)} · ${esc(row.sector || t('kind.' + row.kind))}</div></div></div>
    <div class="right"><div class="big" data-px="${esc(sym)}">${q ? fmtLevel(q.price, row) : '–'}</div><div class="num ${cls(c)}" data-chg="${esc(sym)}">${c != null ? pct(c) : ''}</div><div class="small faint" data-qlabel="${esc(sym)}">${quoteDot(ql.kind)}${esc(ql.text)}</div></div></div>
  ${row.kind === 'demo' ? `<div class="banner vi">${icon('info')}<div>${esc(t('disc.fictional'))}</div></div>` : ''}
  <div class="row" style="margin:14px 0">${row.kind !== 'index' && row.kind !== 'demo' ? `<a class="btn ai" href="#/analysis/${encodeURIComponent(sym)}">${icon('ai')}${esc(t('disc.analyse'))}</a>` : ''}${row.kind !== 'index' && tradable(m) ? `<a class="btn primary" href="#/trade/${m}/${encodeURIComponent(sym)}">${icon('trade')}${esc(t('disc.practise'))}</a>` : ''}${row.kind !== 'demo' && row.kind !== 'index' ? `<button type="button" class="btn" id="askit">${icon('search')}${esc(t('edu.ask', {n: row.name || sym}))}</button>` : ''}${todayLink(sym)}</div>
  <div class="cols wide-left"><div class="stack">
    <div class="card"><div class="cardhead"><h3>${icon('candle')} <span id="ct">${esc(t(row.kind === 'demo' ? 'disc.chartD' : m === 'crypto' ? 'disc.chartC' : 'disc.chart'))}</span></h3></div><div id="ch" class="chart h300">${skel(300)}</div></div>
    ${pick ? `<div class="card accent-vi"><div class="cardhead"><h3>${icon('engine')} ${esc(t('disc.engine'))}</h3><span class="tag vi">${esc(t('home.scoreTag', {s: Math.round(pick.score)}))}</span></div><ul style="margin:0;padding-left:18px" class="small">${pick.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul><p class="small faint" style="margin:8px 0 0">${esc(t('score.note'))} ${info('score')}</p></div>` : ''}
    ${!pick && lead && lead.oos?.n ? `<div class="card"><div class="cardhead"><h3>${icon('history')} ${esc(t('disc.record'))}</h3><span class="tag vi">${esc(t('home.scoreTag', {s: Math.round(lead.score)}))}</span></div>
      <p class="small" style="margin:0">${esc(t('disc.recordTxt', {n: lead.oos.n, t: pc0(lead.oos.tf), s: pc0(lead.oos.sf), e: pc0(lead.oos.nei), r: fmtR(lead.oos.mean), now: lead.state_text || '–'}))}</p>
      ${lead.oos.n < 30 ? `<p class="small faint" style="margin:6px 0 0">${esc(t('disc.recordFew'))}</p>` : ''}${rs ? `<p class="small muted" style="margin:6px 0 0">${esc(t('disc.recordRule', {why: rs.why || rs.status}))}</p>` : ''}</div>` : ''}
  </div><div class="stack">
    ${an || row.high ? `<div class="card"><div class="cardhead"><h3>${icon('data')} ${esc(t('disc.facts'))}</h3></div><dl class="kv">
      ${row.high ? `<dt>${esc(t('disc.dayRange'))}</dt><dd>${fmtLevel(row.low, row)} – ${fmtLevel(row.high, row)}</dd>` : ''}
      ${an ? `<dt>${esc(t('disc.yearRange'))}</dt><dd>${fmtPx(an.lo52, m)} – ${fmtPx(an.hi52, m)}</dd>
      <dt>RSI (14) ${info('rsi')}</dt><dd>${num(an.rsi, 0)}</dd><dt>ATR % ${info('atr')}</dt><dd>${num(an.atr_pct, 2)}%</dd>
      <dt>${esc(t('disc.trend'))} ${info('sma')}</dt><dd>${an.trend}/3</dd>
      <dt>${esc(t('disc.ret'))} 1W · 1M</dt><dd><span class="${cls(an.ret_1w)}">${pct(an.ret_1w, 1)}</span> · <span class="${cls(an.ret_1m)}">${pct(an.ret_1m, 1)}</span></dd>
      <dt>${esc(t('disc.ret'))} 3M · 1Y</dt><dd><span class="${cls(an.ret_3m)}">${pct(an.ret_3m, 1)}</span> · <span class="${cls(an.ret_1y)}">${pct(an.ret_1y, 1)}</span></dd>` : ''}
      ${row.vol ? `<dt>${esc(t(m === 'india' && education() ? 'disc.vol1' : 'disc.vol'))} ${info('volume')}</dt><dd>${m === 'crypto' ? shortIntl(row.vol) : short(row.vol)}</dd>` : ''}</dl>
      ${an ? `<p class="simple small">${esc(t('disc.trendTxt', {n: an.trend}))}</p>` : ''}</div>` : ''}
    ${news.length ? `<div class="card"><div class="cardhead"><h3>${icon('news')} ${esc(t('disc.news'))}</h3></div><ul class="list">${news.map(n => `<li style="align-items:flex-start"><span class="tag ${n.sent > 0 ? 'em' : n.sent < 0 ? 'rd' : ''}">${n.sent > 0 ? '+' : n.sent < 0 ? '−' : '·'}</span><div class="grow"><a href="${esc(n.link)}" target="_blank" rel="noopener noreferrer" class="small" style="color:var(--text)">${esc(n.title)}</a><div class="small faint">${esc(n.source || '')} · ${esc(n.time ? ago(Date.now() - Date.parse(n.time), t) : '')}</div></div></li>`).join('')}</ul><p class="small faint" style="margin:8px 0 0">${esc(t('disc.newsNote'))}</p></div>` : ''}
  </div></div>`;
  let chart = null;
  (async () => {
    const box = v.querySelector('#ch'); if (!box) return;
    try {
      let bars, times, vols = null, cur = row.kind === 'index' ? 'PTS' : row.cur, tz = 'IST';
      if (row.kind === 'demo') { bars = demoHistory(sym, 90); const now = new Date(); const mm = now.getHours() * 60 + now.getMinutes(); times = bars.map((_, i) => ((mm - (bars.length - i) * 5) % 1440 + 1440) % 1440); tz = ''; }
      else if (m === 'crypto') { const B = await binanceDays(sym, 2); const flat = B.days.flatMap(d => d.b.map((b, i) => ({b, t: d.t[i], v: d.v[i]}))).slice(-288); bars = flat.map(x => x.b); times = flat.map(x => x.t); vols = flat.map(x => x.v); tz = 'UTC'; cur = 'USDT'; }
      else if (row.kind === 'index') { const sp = row.spark || []; bars = sp.map((p, i) => { const o = i ? sp[i - 1] : p; return [o, Math.max(o, p), Math.min(o, p), p]; }); times = sp.map((_, i) => 555 + i * 5); }
      else { const B = await getBars(sym); const d = B.days[B.days.length - 1]; bars = d.b; times = d.t; vols = d.v || null; v.querySelector('#ct').textContent = t('disc.chart') + ' · ' + d.d; }
      if (!bars?.length) throw new Error('empty');
      box.innerHTML = '';
      chart = new Candles(box, {bars, times, vols, cur, tz});
    } catch (e) { box.innerHTML = empty(esc(t('disc.noChart'))); box.classList.remove('h300'); }
  })();
  const off = bindLive(v);
  return () => { off(); chart && chart.destroy(); };
}
void settings; void nseStatus; void fmtIST; void tri;
