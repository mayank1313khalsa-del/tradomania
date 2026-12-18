// Home: where the market is today, your practice wallet, and one clear next step.
import {t, add, tri} from '../core/i18n.js';
import {settings, setSettings, on} from '../core/store.js';
import {D, quote, newestStockDay, engineAgeMs, feed} from '../core/data.js';
import {nseStatus, fmtIST, fmtDateIST, istParts} from '../core/clock.js';
import {esc, pct, cls, ago, money, num} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {animateNumbers, seg, onSeg, info, empty} from '../ui/dom.js';
import {gaugeSVG, ringSVG, fillRings, sparkSVG} from '../ui/charts.js';
import {symRow, onRowClick, bindLive, fmtMoney, quoteLabel, quoteDot} from '../ui/common.js';
import {account, marksFor, dayKey, MARKETS} from '../core/paperctl.js';
import * as P from '../core/paper.js';
import {LESSONS, learnState} from '../content/lessons.js';

add({
  'home.cta': ['Begin a market analysis', 'बाज़ार का विश्लेषण शुरू करें', 'Market analysis shuru karo'],
  'home.cta.s': ['Pick any stock or coin. Watch 11 real checks run, step by step, with every number explained.', 'कोई भी शेयर या कॉइन चुनें। 11 असली जाँचें कदम-दर-कदम चलती देखें, हर अंक की व्याख्या के साथ।', 'Koi bhi stock ya coin chuno. 11 real checks step-by-step chalte dekho, har number explain hoga.'],
  'home.wallet': ['Your practice wallet', 'आपका अभ्यास वॉलेट', 'Aapka practice wallet'],
  'home.today': ['Today', 'आज', 'Aaj'], 'home.openTrade': ['Open paper trading', 'पेपर ट्रेडिंग खोलें', 'Paper trading kholo'],
  'home.positions': ['{n} open positions', '{n} खुली पोज़िशन', '{n} open positions'],
  'home.overview': ['Market overview', 'बाज़ार एक नज़र में', 'Market overview'],
  'home.mood': ['How the market feels today', 'आज बाज़ार का मूड', 'Aaj market ka mood'],
  'home.breadth': ['{up} of {n} stocks are up today', 'आज {n} में से {up} शेयर ऊपर हैं', 'Aaj {n} mein se {up} stocks upar hain'],
  'home.breadthC': ['{up} of {n} coins are up in the last 24 hours', 'पिछले 24 घंटों में {n} में से {up} कॉइन ऊपर हैं', 'Pichhle 24 ghante mein {n} mein se {up} coins upar hain'],
  'home.moodNote': ['A quick picture, not a forecast. Most days are a mix.', 'एक झलक, भविष्यवाणी नहीं। ज़्यादातर दिन मिले-जुले होते हैं।', 'Ek jhalak, forecast nahi. Zyada tar din mixed hote hain.'],
  'home.vix': ['India VIX (expected volatility): {v}', 'इंडिया VIX (अनुमानित उतार-चढ़ाव): {v}', 'India VIX (expected volatility): {v}'],
  'home.biggest': ['Biggest moves', 'सबसे बड़ी चाल', 'Sabse badi chaal'],
  'home.ideas': ['Research ideas from the engine', 'इंजन से रिसर्च के विचार', 'Engine se research ideas'],
  'home.ideas.s': ['Ranked by the engine\'s last run. A place to start learning, not a list of things to buy.', 'इंजन के पिछले रन की रैंकिंग। सीखने की शुरुआत, ख़रीदने की सूची नहीं।', 'Engine ke last run ki ranking. Seekhne ki shuruaat, kharidne ki list nahi.'],
  'home.seeAnalysis': ['See how it was checked', 'देखें कैसे जाँचा गया', 'Dekho kaise check hua'],
  'home.learn': ['Continue learning', 'सीखना जारी रखें', 'Seekhna jaari rakho'],
  'home.learnDone': ['{d} of {n} lessons done', '{n} में से {d} पाठ पूरे', '{n} mein se {d} lessons done'],
  'home.engine': ['The engine room', 'इंजन रूम', 'Engine room'],
  'home.engine.s': ['Last run {when}: {n} symbols, {r} simulated sessions, {c} risk checks.', 'पिछला रन {when}: {n} सिंबल, {r} सिमुलेटेड सत्र, {c} जोखिम जाँच।', 'Last run {when}: {n} symbols, {r} simulated sessions, {c} risk checks.'],
  'home.nextOpen': ['Opens {when}', '{when} खुलेगा', '{when} khulega'],
  'home.closesIn': ['Closes 3:30 PM IST', '3:30 PM IST पर बंद', '3:30 PM IST pe band'],
  'home.dataStale': ['Prices may be old: the last update was {ago}.', 'भाव पुराने हो सकते हैं: पिछला अपडेट {ago} हुआ।', 'Prices purane ho sakte hain: last update {ago} hua.'],
  'home.ideaLine': ['In {n} replays the stop came first {sf}% of the time and the target {tf}%. The target is {tR}× as far as the stop, so the average was {ev} times the risk, before costs.', '{n} रीप्ले में स्टॉप {sf}% बार पहले आया और टारगेट {tf}% बार। टारगेट स्टॉप से {tR} गुना दूर है, इसलिए औसत जोखिम का {ev} गुना रहा, लागत से पहले।', '{n} replays mein stop {sf}% baar pehle aaya aur target {tf}% baar. Target stop se {tR} guna door hai, isliye average risk ka {ev} guna raha, costs se pehle.'],
  'home.scoreTag': ['Score {s}/100 · ranking only', 'स्कोर {s}/100 · सिर्फ़ रैंकिंग', 'Score {s}/100 · sirf ranking'],
  'home.plannedFor': ['Planned for the next session', 'अगले सत्र के लिए योजना', 'Next session ke liye plan'],
  'home.plannedNow': ['Planned from the latest bars', 'ताज़ा बार से योजना', 'Latest bars se plan'],
  'home.sessionNote': ['NSE is closed. Practice orders placed now wait for the next session.', 'NSE बंद है। अभी दिए गए अभ्यास ऑर्डर अगले सत्र का इंतज़ार करेंगे।', 'NSE band hai. Abhi diye practice orders next session ka wait karenge.'],
  'home.cryptoNote': ['Crypto trades all day, every day. Prices move fast.', 'क्रिप्टो हर दिन, हर समय चलता है। भाव तेज़ी से बदलते हैं।', 'Crypto har din, har waqt chalta hai. Prices tezi se badalte hain.']
});

export function render(v) {
  const s = settings();
  let market = s.homeMarket === 'crypto' ? 'crypto' : 'india';
  const offs = [];
  const draw = () => {
    const now = new Date(), st = nseStatus(now, newestStockDay() || null), h = istParts(now).min / 60;
    const greet = h < 12 ? 'greet.morning' : h < 17 ? 'greet.afternoon' : h < 22 ? 'greet.evening' : 'greet.night';
    const age = engineAgeMs();
    v.innerHTML = `
    <section class="hero stack" style="gap:14px">
      <div class="row between" style="align-items:flex-start">
        <div><div class="eyebrow">${esc(fmtDateIST(now))}</div><h1 style="margin-top:6px">${esc(t(greet))}${s.name ? ', ' + esc(s.name) : ''}</h1></div>
        ${seg('hm', [['india', '🇮🇳 ' + esc(t('market.india'))], ['crypto', '₿ ' + esc(t('market.crypto'))]], market)}
      </div>
      <div class="row small muted" style="gap:14px" id="clockrow">${clockRow(st, age)}</div>
      ${!D.engine ? `<div class="banner risk">${icon('warn')}<div>${esc(t('home.noData'))}</div></div>` : age > 3 * 3600e3 && st.open ? `<div class="banner warn">${icon('clock')}<div>${esc(t('home.dataStale', {ago: ago(age, t)}))}</div></div>` : ''}
      <div class="row" style="margin-top:4px"><a class="btn ai" href="#/analysis" style="min-height:52px;font-size:16px">${icon('ai')}${esc(t('home.cta'))}</a></div>
      <p class="small muted" style="margin:0">${esc(t('home.cta.s'))}</p>
    </section>
    <div class="grid g2 section" style="margin-top:16px">${walletCard(market)}${overviewCard(market)}</div>
    <div class="grid g2" style="margin-top:16px">${moodCard(market)}${learnCard()}</div>
    <section class="section"><div class="row between"><div><h2>${esc(t('home.ideas'))}</h2><p class="small muted" style="margin:4px 0 0">${esc(t('home.ideas.s'))}</p></div></div>
      <div class="grid g3" style="margin-top:12px">${ideas(market)}</div></section>
    <section class="section">${engineCard()}</section>
    <p class="footnote">${esc(t('c.notAdvice'))} ${esc(t('data.delayedNote'))}</p>`;
    animateNumbers(v); fillRings(v);
    onRowClick(v, sym => location.hash = '#/discover/' + encodeURIComponent(sym));
  };
  draw();
  onSeg(v, 'hm', val => { market = val; setSettings({homeMarket: val}); draw(); });
  offs.push(bindLive(v));
  const tick = setInterval(() => { const el = v.querySelector('#clockrow'); if (el) el.innerHTML = clockRow(nseStatus(new Date(), newestStockDay() || null), engineAgeMs()); }, 15000);
  const redraw = () => draw();
  addEventListener('t2:data', redraw);
  offs.push(on('paper:changed', () => { const el = v.querySelector('#wallet'); if (el) { el.outerHTML = walletCard(market); animateNumbers(v); } }));
  return () => { clearInterval(tick); removeEventListener('t2:data', redraw); offs.forEach(f => f()); };
}

function clockRow(st, age) {
  const nse = st.open ? `<span class="row" style="gap:6px"><span class="dot on"></span><b>${esc(t('status.nseOpen'))}</b> · ${esc(t('home.closesIn'))}</span>`
    : `<span class="row" style="gap:6px"><span class="dot"></span><b>${esc(t('status.nseClosed'))}</b>${st.phase === 'holiday' ? ' (' + esc(st.holiday) + ')' : st.phase === 'weekend' ? ' (' + esc(t('status.weekend')) + ')' : ''}${st.nextOpen ? ' · ' + esc(t('home.nextOpen', {when: fmtIST(st.nextOpen, {date: true})})) : ''}</span>`;
  const live = feed.state === 'live' || feed.state === 'rest';
  return `${nse}<span class="row" style="gap:6px">${icon('clock', '')}${esc(fmtIST(new Date()))} IST</span>
    <span class="row" style="gap:6px"><span class="dot ${live ? 'cy' : ''}"></span>${esc(t(live ? 'status.cryptoLive' : 'status.cryptoDelayed'))}</span>
    ${D.engine ? `<span>${esc(t('data.stocksUpdated', {ago: ago(age, t)}))}</span>` : ''}`;
}
function walletCard(market) {
  const acc = account(market), mk = marksFor(acc), eq = P.equity(acc, mk), k = dayKey(market);
  const start = acc.dayStart[k] ?? P.lastEquity(acc), today = eq - start, n = Object.keys(acc.positions).length;
  const fmt = market === 'india' ? 'inr2' : 'usdt';
  return `<a class="card link accent-em" id="wallet" href="#/trade/${market}" style="text-decoration:none;color:inherit">
    <div class="cardhead"><h3>${icon('wallet')} ${esc(t('home.wallet'))}</h3><span class="tag em">${esc(t('market.' + market))}</span></div>
    <div class="big" data-count="${eq}" data-key="home-eq-${market}" data-fmt="${fmt}">${fmtMoney(eq, market)}</div>
    <div class="row small" style="margin-top:6px"><span class="muted">${esc(t('home.today'))}:</span><b class="num ${cls(today)}">${fmtMoney(today, market, {sign: true})}</b><span class="faint">· ${esc(t('home.positions', {n}))}</span></div>
    <div class="row" style="margin-top:14px"><span class="btn sm primary">${icon('trade')}${esc(t('home.openTrade'))}</span></div>
    <p class="small faint" style="margin:10px 0 0">${esc(t(market === 'india' && !nseStatus(new Date(), newestStockDay() || null).open ? 'home.sessionNote' : market === 'crypto' ? 'home.cryptoNote' : 'c.paperOnly'))}</p></a>`;
}
function overviewCard(market) {
  const rows = market === 'india' ? (D.market?.indices || []).filter(x => ['^NSEI', '^BSESN', '^NSEBANK'].includes(x.sym)).map(x => ({...x, kind: 'index', market: 'india'}))
    : (D.market?.crypto || []).slice(0, 4).map(x => ({...x, kind: 'crypto', market: 'crypto'}));
  const vix = market === 'india' ? (D.market?.indices || []).find(x => x.sym === '^INDIAVIX') : null;
  return `<div class="card"><div class="cardhead"><h3>${icon('data')} ${esc(t('home.overview'))}</h3>${market === 'crypto' ? `<span class="small faint" data-qlabel="BTC">${quoteDot(quoteLabel('BTC').kind)}${esc(quoteLabel('BTC').text)}</span>` : ''}</div>
    ${rows.length ? `<ul class="list">${rows.map(r => symRow(r)).join('')}</ul>` : empty(esc(t('home.noData')))}
    ${vix ? `<p class="small muted" style="margin:10px 0 0">${esc(t('home.vix', {v: num(vix.price, 2)}))} ${info('volatility')}</p>` : ''}</div>`;
}
function moodCard(market) {
  const list = market === 'india' ? (D.market?.stocks || []) : (D.market?.crypto || []);
  const chg = r => market === 'crypto' && quote(r.sym)?.open24 ? (quote(r.sym).price / quote(r.sym).open24 - 1) * 100 : r.chg;
  if (!list.length) return `<div class="card">${empty(esc(t('home.noData')))}</div>`;
  const up = list.filter(r => chg(r) > 0).length, frac = up / list.length;
  const sorted = [...list].sort((a, b) => chg(b) - chg(a)), best = sorted[0], worst = sorted[sorted.length - 1];
  return `<div class="card"><div class="cardhead"><h3>${icon('trend')} ${esc(t('home.mood'))}</h3></div>
    <div class="row" style="gap:18px;align-items:center">${gaugeSVG(frac, 150)}
      <div class="grow"><div class="mid">${Math.round(frac * 100)}%</div><div class="small muted">${esc(t(market === 'india' ? 'home.breadth' : 'home.breadthC', {up, n: list.length}))}</div></div></div>
    <div class="divider"></div><div class="small muted" style="margin-bottom:6px">${esc(t('home.biggest'))}</div>
    <div class="row between small"><span>${esc(best.name)} <b class="up num">${pct(chg(best))}</b></span><span>${esc(worst.name)} <b class="dn num">${pct(chg(worst))}</b></span></div>
    <p class="small faint" style="margin:10px 0 0">${esc(t('home.moodNote'))}</p></div>`;
}
function learnCard() {
  const st = learnState(), done = LESSONS.filter(l => st.done[l.id]).length, next = LESSONS.find(l => !st.done[l.id]) || LESSONS[0];
  return `<a class="card link accent-vi" href="#/learn/${next.id}" style="text-decoration:none;color:inherit"><div class="cardhead"><h3>${icon('learn')} ${esc(t('home.learn'))}</h3></div>
    <div class="row" style="gap:16px">${ringSVG(done / LESSONS.length, 72, 'var(--vi)', done + '/' + LESSONS.length)}
      <div class="grow"><div class="lesson"><div class="ico">${next.icon}</div><div><b>${esc(tri(next.title))}</b><div class="small muted">${esc(tri(next.blurb))}</div></div></div></div></div>
    <p class="small faint" style="margin:10px 0 0">${esc(t('home.learnDone', {d: done, n: LESSONS.length}))}</p></a>`;
}
function ideas(market) {
  const picks = (D.engine?.picks?.[market === 'india' ? 'stock' : 'crypto'] || []).slice(0, 3);
  if (!picks.length) return `<div class="card">${empty(esc(t('home.noData')))}</div>`;
  return picks.map(p => `<a class="card link" href="#/analysis/${encodeURIComponent(p.sym)}" style="text-decoration:none;color:inherit">
    <div class="row" style="gap:10px">${symRowBadge(p)}<div class="grow"><b class="ellipsis" style="display:block">${esc(p.name)}</b><span class="small faint">${esc(p.sym)} · ${esc(p.sector || '')}</span></div></div>
    <div class="row" style="margin-top:12px;gap:8px"><span class="tag vi">${esc(t('home.scoreTag', {s: Math.round(p.score)}))}</span>${info('score')}<span class="tag">${esc(t(p.plan?.mode === 'next' ? 'home.plannedFor' : 'home.plannedNow'))}</span></div>
    <p class="small muted" style="margin:10px 0 0">${esc(ideaLine(p))}</p>
    <span class="linkbtn" style="margin-top:8px">${esc(t('home.seeAnalysis'))} ${icon('right')}</span></a>`).join('');
}
// One plain sentence from the engine's replay numbers. The engine's own wording ("leans toward the
// target") confuses beginners when the stop came first more often, so it is spelled out here.
function ideaLine(p) {
  const b = p.tm?.best;
  if (!b || b.tf == null) return p.why?.[0] || '';
  const r = x => Math.round(x * 100);
  return t('home.ideaLine', {n: num(p.tm.replays), sf: r(b.sf), tf: r(b.tf), tR: b.tR, ev: (b.ev >= 0 ? '+' : '−') + Math.abs(b.ev).toFixed(2)});
}
const symRowBadge = p => `<div class="sym ${p.kind === 'crypto' ? 'c' : 's'}" aria-hidden="true">${esc(p.sym.slice(0, 4))}</div>`;
function engineCard() {
  const e = D.engine; if (!e) return '';
  return `<a class="card link" href="#/engine" style="text-decoration:none;color:inherit"><div class="cardhead"><h3>${icon('engine')} ${esc(t('home.engine'))}</h3><span class="tag vi">${esc(e.built_ist || '')}</span></div>
    <p class="muted" style="margin:0">${esc(t('home.engine.s', {when: ago(engineAgeMs(), t), n: e.stats?.symbols ?? '–', r: num(e.stats?.replays), c: num(e.stats?.checks)}))}</p></a>`;
}
void MARKETS; void money;
