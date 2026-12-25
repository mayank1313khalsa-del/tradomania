// Portfolio: how practice has gone, with losses shown as plainly as gains. Four kinds of
// result are kept apart because they mean different things: your own paper trades, the
// engine's automated paper trades, the engine's backtests, and saved simulations.
import {t, add} from '../core/i18n.js';
import {store, on, settings} from '../core/store.js';
import {D} from '../core/data.js';
import {fmtIST, fmtUTC} from '../core/clock.js';
import {esc, num, pct, money, cls, mean, round, fmtR} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {seg, onSeg, info, empty, sheet, sheetHead, animateNumbers} from '../ui/dom.js';
import {Area} from '../ui/charts.js';
import {fmtPx, fmtMoney, marketName} from '../ui/common.js';
import * as PC from '../core/paperctl.js';
import {tradeStats, maxDrawdown, roundTripCosts} from '../core/fin.js';

add({
  'pf.start': ['Your line starts here', 'आपकी रेखा यहाँ से शुरू होती है', 'Aapki line yahan se shuru hoti hai'],
  'pf.start.s': ['You have {c} of practice money and no closed trades yet. Close your first one and this page fills with your wins, losses, costs and worst day.', 'आपके पास {c} अभ्यास का पैसा है और अभी कोई बंद ट्रेड नहीं। पहला ट्रेड बंद करते ही यहाँ आपकी जीत, हार, लागत और सबसे बुरा दिन दिखेगा।', 'Aapke paas {c} practice ka paisa hai aur abhi koi closed trade nahi. Pehla trade close karte hi yahan aapki jeet, haar, costs aur sabse bura din dikhega.'],
  'pf.start.b': ['Make a practice trade', 'अभ्यास ट्रेड करें', 'Practice trade karo']
});
add({
  'pf.title': ['Portfolio and results', 'पोर्टफ़ोलियो और नतीजे', 'Portfolio aur results'],
  'pf.sub': ['Wins and losses, side by side. Four kinds of result are kept apart because they mean different things.', 'जीत और हार साथ-साथ। चार तरह के नतीजे अलग रखे हैं क्योंकि उनका मतलब अलग है।', 'Jeet aur haar saath-saath. Chaar tarah ke results alag rakhe hain kyunki unka matlab alag hai.'],
  'pf.t.mine': ['My paper trades', 'मेरे पेपर ट्रेड', 'Mere paper trades'], 'pf.t.engine': ['Engine paper book', 'इंजन पेपर बुक', 'Engine paper book'], 'pf.t.backtests': ['Backtests', 'बैकटेस्ट', 'Backtests'], 'pf.t.sims': ['Saved simulations', 'सहेजे सिमुलेशन', 'Saved simulations'],
  'pf.k.mine': ['Trades you placed yourself with virtual money, with estimated costs included.', 'वर्चुअल पैसे से आपके ख़ुद के ट्रेड, अनुमानित लागत सहित।', 'Virtual paise se aapke khud ke trades, estimated costs ke saath.'],
  'pf.k.engine': ['Trades the engine placed on its own paper account on GitHub Actions, every few minutes. Trades it closed after 18 Dec 2026 carry its own cost estimate; for older ones this page estimates the costs.', 'GitHub Actions पर इंजन ने अपने पेपर खाते में जो ट्रेड किए। 18 दिसंबर 2026 के बाद बंद ट्रेडों में इंजन का अपना लागत अनुमान है; पुराने ट्रेडों के लिए यह पेज लागत का अनुमान लगाता है।', 'GitHub Actions pe engine ne apne paper account mein jo trades kiye. 18 Dec 2026 ke baad band trades mein engine ka apna cost estimate hai; purane trades ke liye ye page costs ka estimate lagata hai.'],
  'pf.k.backtests': ['What the engine\'s breakout rule did on the last ~60 sessions of each symbol, tested walk-forward: each session\'s stop and target were chosen on earlier sessions only, and every trade is counted after costs. One symbol has only a handful of trades, so a good record on one name is often luck.', 'इंजन का ब्रेकआउट नियम हर सिंबल के पिछले ~60 सत्रों पर वॉक-फ़ॉरवर्ड जाँचा गया: हर सत्र का स्टॉप और टारगेट केवल पहले के सत्रों पर चुना गया, और हर ट्रेड लागत के बाद गिना गया। एक सिंबल के कुछ ही ट्रेड होते हैं, इसलिए एक नाम का अच्छा रिकॉर्ड अक्सर संयोग होता है।', 'Engine ka breakout rule har symbol ke last ~60 sessions pe walk-forward test hua: har session ka stop aur target sirf pehle ke sessions pe chuna gaya, aur har trade costs ke baad gina gaya. Ek symbol ke kuch hi trades hote hain, isliye ek naam ka achha record aksar luck hota hai.'],
  'pf.k.sims': ['Analyses you ran on this device. These are models of possible outcomes, not trades.', 'इस डिवाइस पर आपके चलाए विश्लेषण। ये संभावित नतीजों के मॉडल हैं, ट्रेड नहीं।', 'Is device pe aapke chalaye analyses. Ye possible results ke models hain, trades nahi.'],
  'pf.trades': ['Closed trades', 'बंद ट्रेड', 'Closed trades'], 'pf.winsLosses': ['Wins / losses', 'जीत / हार', 'Jeet / haar'], 'pf.net': ['Net after costs', 'लागत के बाद शुद्ध', 'Costs ke baad net'], 'pf.gross': ['Before costs', 'लागत से पहले', 'Costs se pehle'],
  'pf.costs': ['Costs paid', 'चुकाई लागत', 'Costs bhare'], 'pf.dd': ['Largest drop from a peak', 'शिखर से सबसे बड़ी गिरावट', 'Peak se sabse badi girawat'], 'pf.avgWin': ['Average win', 'औसत जीत', 'Average jeet'], 'pf.avgLoss': ['Average loss', 'औसत हार', 'Average haar'],
  'pf.pf': ['Profit factor', 'प्रॉफ़िट फ़ैक्टर', 'Profit factor'], 'pf.exp': ['Average per trade', 'प्रति ट्रेड औसत', 'Per trade average'], 'pf.avgR': ['Average R', 'औसत R', 'Average R'], 'pf.sharpe': ['Sharpe ratio', 'शार्प अनुपात', 'Sharpe ratio'],
  'pf.sharpeNa': ['needs 20+ trading days ({n} so far)', '20+ ट्रेडिंग दिन चाहिए (अभी {n})', '20+ trading din chahiye (abhi {n})'], 'pf.worst': ['Worst trade', 'सबसे बुरा ट्रेड', 'Sabse bura trade'], 'pf.best': ['Best trade', 'सबसे अच्छा ट्रेड', 'Sabse achha trade'],
  'pf.worstDay': ['Worst day', 'सबसे बुरा दिन', 'Sabse bura din'], 'pf.bestDay': ['Best day', 'सबसे अच्छा दिन', 'Sabse achha din'], 'pf.winRate': ['Win rate', 'जीत दर', 'Win rate'],
  'pf.fewNote': ['With fewer than 30 trades these numbers swing a lot with each new trade. Treat them as a diary, not as proof of skill.', '30 से कम ट्रेड पर ये अंक हर नए ट्रेड से बहुत बदलते हैं। इन्हें डायरी मानें, हुनर का सबूत नहीं।', '30 se kam trades pe ye numbers har naye trade se bahut badalte hain. Inhe diary maano, skill ka proof nahi.'],
  'pf.cal': ['Calendar', 'कैलेंडर', 'Calendar'], 'pf.calNote': ['Each square is a day with closed trades: green made money after costs, red lost.', 'हर खाना एक दिन है जिसमें ट्रेड बंद हुए: हरा = लागत के बाद फ़ायदा, लाल = नुकसान।', 'Har khana ek din hai jisme trades band hue: hara = costs ke baad fayda, laal = loss.'],
  'pf.byStrategy': ['By how the trade started', 'ट्रेड कैसे शुरू हुआ', 'Trade kaise shuru hua'], 'pf.byTag': ['By your journal tags', 'आपके जर्नल टैग से', 'Aapke journal tags se'],
  'pf.s.manual': ['Your own idea', 'आपका अपना विचार', 'Aapka apna idea'], 'pf.s.analysis': ['From an analysis', 'विश्लेषण से', 'Analysis se'], 'pf.s.auto': ['Automatic (square-off)', 'स्वचालित (स्क्वेयर-ऑफ़)', 'Automatic (square-off)'],
  'pf.list': ['Every closed trade', 'हर बंद ट्रेड', 'Har closed trade'], 'pf.none': ['No closed trades yet. Results appear here after you sell something in Paper trading.', 'अभी कोई बंद ट्रेड नहीं। पेपर ट्रेडिंग में कुछ बेचने के बाद नतीजे यहाँ दिखेंगे।', 'Abhi koi closed trade nahi. Paper trading mein kuch bechne ke baad results yahan dikhenge.'],
  'pf.open': ['Open now', 'अभी खुले', 'Abhi open'], 'pf.engineNone': ['The engine has not closed any paper trades in the current record yet.', 'मौजूदा रिकॉर्ड में इंजन ने अभी कोई पेपर ट्रेड बंद नहीं किया।', 'Current record mein engine ne abhi koi paper trade band nahi kiya.'],
  'pf.estCosts': ['Estimated costs', 'अनुमानित लागत', 'Estimated costs'], 'pf.engineUsd': ['Crypto amounts are in USDT, priced on Binance like your practice account. Trades the engine closed before 19 December 2026 were priced on Yahoo\'s US dollar quotes, which can differ slightly.', 'क्रिप्टो राशि USDT में है, आपके अभ्यास खाते की तरह Binance भाव पर। 19 दिसंबर 2026 से पहले इंजन के बंद ट्रेड Yahoo के अमेरिकी डॉलर भाव पर थे, जो थोड़े अलग हो सकते हैं।', 'Crypto amounts USDT mein hain, aapke practice account ki tarah Binance prices pe. 19 December 2026 se pehle engine ke closed trades Yahoo ke US dollar prices pe the, jo thode alag ho sakte hain.'],
  'pf.engineGap': ['The engine checks its stops and targets on 5-minute bars, stop first. A bar that opens below the stop fills at that open, so a gap costs more than the planned loss. It only acts when its scheduled run happens, and GitHub can run it late.', 'इंजन 5-मिनट बार पर स्टॉप और टारगेट जाँचता है, पहले स्टॉप। जो बार स्टॉप से नीचे खुले, वह उसी भाव पर भरता है, इसलिए गैप में नुकसान योजना से ज़्यादा हो सकता है। यह तभी काम करता है जब इसका तय रन चले, और GitHub देर से चला सकता है।', 'Engine 5-minute bars pe stop aur target check karta hai, pehle stop. Jo bar stop se neeche khule, wo usi open pe fill hota hai, isliye gap mein loss plan se zyada ho sakta hai. Ye tabhi chalta hai jab iska scheduled run ho, aur GitHub late chala sakta hai.'],
  'pf.bt.fired': ['Sessions fired', 'सत्र जिनमें नियम लगा', 'Sessions jinme rule laga'], 'pf.bt.out': ['Target / stop / neither', 'टारगेट / स्टॉप / कोई नहीं', 'Target / stop / neither'], 'pf.bt.avgR': ['Average after costs (R)', 'लागत के बाद औसत (R)', 'Costs ke baad average (R)'], 'pf.bt.rule': ['Stop and target it would use next', 'अगली बार का स्टॉप और टारगेट', 'Agli baar ka stop aur target'], 'pf.bt.pf': ['Profit factor · worst 5%', 'प्रॉफ़िट फ़ैक्टर · सबसे बुरे 5%', 'Profit factor · sabse bure 5%'],
  'pf.bt.total': ['All symbols together', 'सभी सिंबल मिलाकर', 'Sabhi symbols milake'], 'pf.bt.note': ['A ranking score is shown next to each name. It orders ideas; it is not a chance of winning.', 'हर नाम के साथ रैंकिंग स्कोर है। यह विचारों का क्रम है; जीतने की संभावना नहीं।', 'Har naam ke saath ranking score hai. Ye ideas ka order hai; jeetne ka chance nahi.'],
  'pf.sim.none': ['No saved simulations yet. Run an analysis and its summary is saved here.', 'अभी कोई सहेजा सिमुलेशन नहीं। विश्लेषण चलाएँ, उसका सार यहाँ सहेजा जाएगा।', 'Abhi koi saved simulation nahi. Analysis chalao, uska summary yahan save hoga.'],
  'pf.sim.check': ['Did the simulations match reality?', 'क्या सिमुलेशन असलियत से मिले?', 'Kya simulations reality se mile?'], 'pf.sim.checkTxt': ['Across {n} analyses with an out-of-sample check, the model expected the target first {e} of the time on recent sessions; it happened {g}.', '{n} विश्लेषणों में (आउट-ऑफ़-सैंपल जाँच सहित) मॉडल ने हाल के सत्रों में {e} बार टारगेट पहले की उम्मीद की; असल में {g} हुआ।', '{n} analyses mein (out-of-sample check ke saath) model ne recent sessions pe {e} baar target pehle ki ummeed ki; asal mein {g} hua.'],
  'pf.clear': ['Clear saved simulations', 'सहेजे सिमुलेशन हटाएँ', 'Saved simulations hatao'], 'pf.detail': ['Trade details', 'ट्रेड विवरण', 'Trade details']
});

const accCur = {india: 'INR', crypto: 'USDT', demo: 'DEMO'};
const fmtT = (ms, m) => m === 'india' ? fmtIST(new Date(ms), {date: true}) + ' IST' : fmtUTC(new Date(ms), {date: true});
const Rf = x => fmtR(x);
// engine timestamps are ISO strings in the market's own clock; show them the way the rest of the app does
const whenEng = (iso, m) => { const d = Date.parse(iso); if (!Number.isFinite(d)) return iso || ''; return m === 'crypto' ? fmtUTC(new Date(d), {date: true}) : fmtIST(new Date(d), {date: true}) + ' IST'; };

export function render(v, [tabArg]) {
  let tab = ['mine', 'engine', 'backtests', 'sims'].includes(tabArg) ? tabArg : 'mine';
  // open on the account that has something in it, else the one chosen at the welcome step
  const busy = PC.MARKETS.find(m => { const a = PC.account(m); return a && (a.trades.length || Object.keys(a.positions).length); });
  let market = busy || (settings().homeMarket === 'crypto' || !PC.tradable('india') ? 'crypto' : 'india'), charts = [], offs = [];
  v.innerHTML = `<div class="pagehead"><div><h1>${esc(t('pf.title'))}</h1><p>${esc(t('pf.sub'))}</p></div></div>
    <div class="chips scroll" role="tablist">${['mine', 'engine', 'backtests', 'sims'].map(k => `<button class="chip" role="tab" data-tab="${k}" aria-selected="${k === tab}" aria-pressed="${k === tab}">${esc(t('pf.t.' + k))}</button>`).join('')}</div>
    <div id="pbody" class="section"></div>`;
  const body = v.querySelector('#pbody');
  let closedNow = [];
  onSeg(body, 'pm', m => { market = m; draw(); });
  onSeg(body, 'pe', m => { market = m; draw(); });
  body.addEventListener('click', e => { const r = e.target.closest('[data-tr]'); if (r) detail(closedNow.find(x => x.id === r.dataset.tr)); });
  body.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-tr]')) { e.preventDefault(); detail(closedNow.find(x => x.id === e.target.dataset.tr)); } });
  const clearCharts = () => { charts.forEach(c => c.destroy()); charts = []; };
  function draw() {
    clearCharts();
    for (const b of v.querySelectorAll('[data-tab]')) { b.setAttribute('aria-selected', b.dataset.tab === tab); b.setAttribute('aria-pressed', b.dataset.tab === tab); }
    if (tab === 'mine') mine(); else if (tab === 'engine') engine(); else if (tab === 'backtests') backtests(); else sims();
    animateNumbers(body);
  }
  v.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; history.replaceState(null, '', '#/portfolio/' + tab); draw(); } });

  // ---------------------------------------------------------------- shared blocks
  function statTiles(S, m, curFmt) {
    const f = x => curFmt(x);
    return `<div class="tiles">
      <div class="tile"><div class="small muted">${esc(t('pf.trades'))}</div><div class="v num">${S.n}</div></div>
      <div class="tile"><div class="small muted">${esc(t('pf.winsLosses'))} ${info('winRate')}</div><div class="v num"><span class="up">${S.wins}</span> / <span class="dn">${S.losses}</span></div><div class="small faint">${S.winRate != null ? esc(t('pf.winRate')) + ' ' + S.winRate.toFixed(0) + '%' : ''}</div></div>
      <div class="tile"><div class="small muted">${esc(t('pf.net'))}</div><div class="v num ${cls(S.net)}">${f(S.net)}</div><div class="small faint">${esc(t('pf.gross'))} ${f(S.gross)}</div></div>
      <div class="tile"><div class="small muted">${esc(t('pf.costs'))} ${info('costs')}</div><div class="v num">${f(S.costs)}</div></div>
      <div class="tile"><div class="small muted">${esc(t('pf.dd'))} ${info('drawdown')}</div><div class="v num ${S.dd.abs > 0 ? 'dn' : ''}">${S.dd.abs ? f(-S.dd.abs) : f(0)}</div><div class="small faint">${S.dd.pct ? '−' + S.dd.pct.toFixed(2) + '%' : ''}</div></div>
      <div class="tile"><div class="small muted">${esc(t('pf.avgWin'))}</div><div class="v num up">${S.avgWin != null ? f(S.avgWin) : '–'}</div></div>
      <div class="tile"><div class="small muted">${esc(t('pf.avgLoss'))}</div><div class="v num dn">${S.avgLoss != null ? f(S.avgLoss) : '–'}</div></div>
      <div class="tile"><div class="small muted">${esc(t('pf.pf'))} ${info('profitFactor')}</div><div class="v num">${S.profitFactor == null ? '–' : isFinite(S.profitFactor) ? S.profitFactor.toFixed(2) : '∞'}</div></div>
      <div class="tile"><div class="small muted">${esc(t('pf.exp'))} ${info('expectancy')}</div><div class="v num ${cls(S.expectancy)}">${S.expectancy != null ? f(S.expectancy) : '–'}</div></div>
      <div class="tile adv-only"><div class="small muted">${esc(t('pf.avgR'))} ${info('R')}</div><div class="v num ${cls(S.avgR)}">${Rf(S.avgR)}</div></div>
      <div class="tile adv-only"><div class="small muted">${esc(t('pf.sharpe'))} ${info('sharpe')}</div><div class="v num">${S.sharpe != null ? S.sharpe.toFixed(2) : '–'}</div><div class="small faint">${S.sharpe == null ? esc(t('pf.sharpeNa', {n: S.sharpeDays})) : ''}</div></div>
      <div class="tile"><div class="small muted">${esc(t('pf.worstDay'))}</div><div class="v num ${cls(S.worstDay)}">${S.worstDay != null ? f(S.worstDay) : '–'}</div><div class="small faint">${esc(t('pf.bestDay'))} ${S.bestDay != null ? f(S.bestDay) : '–'}</div></div>
    </div>${S.n && S.n < 30 ? `<p class="small muted" style="margin:10px 0 0">${icon('info')} ${esc(t('pf.fewNote'))}</p>` : ''}`;
  }
  function calendar(byDay, curFmt) {
    const keys = Object.keys(byDay).sort(); if (!keys.length) return '';
    const last = new Date(keys[keys.length - 1] + 'T00:00:00Z'), first = new Date(last); first.setUTCDate(first.getUTCDate() - 7 * 9 + 1);
    while (first.getUTCDay() !== 1) first.setUTCDate(first.getUTCDate() - 1);
    const mx = Math.max(...Object.values(byDay).map(Math.abs)) || 1;
    const cells = []; for (let d = new Date(first); d <= last; d.setUTCDate(d.getUTCDate() + 1)) { const k = d.toISOString().slice(0, 10), x = byDay[k]; cells.push(`<div class="c" title="${k}${x != null ? ': ' + esc(curFmt(x)) : ''}" style="${x != null ? `background:${x >= 0 ? `rgba(20,211,154,${.25 + .65 * Math.abs(x) / mx})` : `rgba(251,113,133,${.25 + .65 * Math.abs(x) / mx})`}` : ''}" aria-label="${k}${x != null ? ': ' + esc(curFmt(x)) : ''}"></div>`); }
    return `<div class="card"><div class="cardhead"><h3>${icon('cal')} ${esc(t('pf.cal'))}</h3><span class="small faint">${esc(keys[0])} → ${esc(keys[keys.length - 1])}</span></div><div class="cal" style="grid-template-columns:repeat(7,1fr)">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<div class="small faint" style="text-align:center">${x}</div>`).join('')}${cells.join('')}</div><p class="small faint" style="margin:8px 0 0">${esc(t('pf.calNote'))}</p></div>`;
  }
  function groupTable(rows, keyFn, labelFn, curFmt) {
    const g = {}; for (const r of rows) for (const k of [].concat(keyFn(r))) (g[k] = g[k] || []).push(r);
    const ks = Object.keys(g); if (!ks.length) return `<p class="small faint">–</p>`;
    return `<div class="tablewrap"><table class="t"><thead><tr><th></th><th class="r">${esc(t('pf.trades'))}</th><th class="r">${esc(t('pf.winRate'))}</th><th class="r">${esc(t('pf.net'))}</th><th class="r adv-only">${esc(t('pf.avgR'))}</th></tr></thead><tbody>${ks.map(k => { const a = g[k], w = a.filter(x => x.net > 0).length, Rs = a.map(x => x.R).filter(x => x != null), net = a.reduce((s, x) => s + x.net, 0); return `<tr><td>${esc(labelFn(k))}</td><td class="r num">${a.length}</td><td class="r num">${(w / a.length * 100).toFixed(0)}%</td><td class="r num ${cls(net)}">${curFmt(net)}</td><td class="r num adv-only">${Rs.length ? Rf(mean(Rs)) : '–'}</td></tr>`; }).join('')}</tbody></table></div>`;
  }

  // ---------------------------------------------------------------- my paper trades
  function mine() {
    const a = PC.account(market), curFmt = x => fmtMoney(x, market, {sign: x !== 0});
    const closed = [...a.trades.filter(x => x.status === 'closed'), ...(a.archive || []).map(x => ({...x, _arch: true}))].sort((x, y) => x.closedAt - y.closedAt);
    const rows = closed.map(x => ({...x, day: PC.dayKey(market, new Date(x.closedAt))}));
    const S = tradeStats(rows, a.curve, a.start);
    const byDay = {}; for (const r of rows) byDay[r.day] = (byDay[r.day] || 0) + r.net;
    const worst = rows.length ? rows.reduce((m, x) => x.net < m.net ? x : m) : null, best = rows.length ? rows.reduce((m, x) => x.net > m.net ? x : m) : null;
    body.innerHTML = `<p class="small muted">${esc(t('pf.k.mine'))}</p>${seg('pm', PC.MARKETS.map(m => [m, esc(t('tr.acc.' + m) === 'tr.acc.' + m ? marketName(m) : t('tr.acc.' + m))]), market)}
      ${rows.length ? '' : `<div class="card startcard" style="margin-top:16px"><svg viewBox="0 0 600 150" aria-hidden="true" preserveAspectRatio="none"><path class="base" d="M0 96H600"/><path class="run" d="M0 96H470"/></svg><h2>${esc(t('pf.start'))}</h2><p>${esc(t('pf.start.s', {c: fmtMoney(PC.P_.equity(a, PC.marksFor(a)), market)}))}</p><a class="btn sun" href="#/trade/${market}">${icon('trade')}${esc(t('pf.start.b'))}</a></div>`}
      ${rows.length ? `<div class="stack" style="margin-top:14px">
      <div class="card">${statTiles(S, market, curFmt)}</div>
      ${worst ? `<div class="grid g2"><div class="card tight"><div class="small muted">${esc(t('pf.worst'))}</div><div class="row between"><b>${esc(worst.sym)}</b><span class="num ${cls(worst.net)}">${curFmt(worst.net)}</span></div></div><div class="card tight"><div class="small muted">${esc(t('pf.best'))}</div><div class="row between"><b>${esc(best.sym)}</b><span class="num ${cls(best.net)}">${curFmt(best.net)}</span></div></div></div>` : ''}
      <div class="card"><div class="cardhead"><h3>${icon('trend')} ${esc(t('tr.curve') === 'tr.curve' ? 'Account value' : t('tr.curve'))}</h3></div><div id="pcurve" class="chart h200"></div></div>
      ${calendar(byDay, curFmt)}
      <div class="grid g2"><div class="card"><h3>${esc(t('pf.byStrategy'))}</h3>${groupTable(rows, r => r.strategy || 'manual', k => t('pf.s.' + k) === 'pf.s.' + k ? k : t('pf.s.' + k), curFmt)}</div>
        <div class="card"><h3>${esc(t('pf.byTag'))}</h3>${groupTable(rows.filter(r => (r.tags || []).length), r => r.tags, k => t('tag.' + k) === 'tag.' + k ? k : t('tag.' + k), curFmt)}</div></div>
      <div class="card"><div class="cardhead"><h3>${icon('history')} ${esc(t('pf.list'))}</h3><a class="btn sm ghost" href="#/trade/${market}">${icon('trade')}${esc(t('nav.trade'))}</a></div>
        ${rows.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>${esc(t('c.date') === 'c.date' ? 'Closed' : t('c.date'))}</th><th></th><th class="r">${esc(t('pf.gross'))}</th><th class="r">${esc(t('pf.costs'))}</th><th class="r">${esc(t('pf.net'))}</th><th class="r adv-only">R</th></tr></thead><tbody>${rows.slice().reverse().map(x => `<tr class="btnrow" data-tr="${esc(x.id)}" tabindex="0"><td class="small">${esc(fmtT(x.closedAt, market))}</td><td><b>${esc(x.sym)}</b>${x._arch ? ' <span class="tag">reset</span>' : ''}</td><td class="r num ${cls(x.gross)}">${curFmt(x.gross)}</td><td class="r num">${fmtMoney(x.costs, market)}</td><td class="r num ${cls(x.net)}"><b>${curFmt(x.net)}</b></td><td class="r num adv-only">${Rf(x.R)}</td></tr>`).join('')}</tbody></table></div>` : empty(esc(t('pf.none')), 'history')}</div></div>` : ''}`;
    closedNow = closed;
    if (!rows.length) return;
    const pts = a.curve.concat([[Date.now(), PC.P_.equity(a, PC.marksFor(a))]]);
    const box = body.querySelector('#pcurve');
    if (pts.length >= 3) charts.push(new Area(box, {values: pts.map(p => p[1]), base: a.start, color: pts[pts.length - 1][1] >= a.start ? 'em' : 'rd', labels: [fmtT(pts[0][0], market), t('tr.now') === 'tr.now' ? 'Now' : t('tr.now')], fmt: x => fmtMoney(x, market), tipLabel: i => fmtT(pts[i][0], market)}));
    else box.innerHTML = empty(esc(t('pf.none')), 'trend');
    closedNow = closed;
  }
  function detail(x) {
    if (!x) return;
    const m = market;
    sheet(sheetHead(`${x.sym} · ${t('pf.detail')}`, `${esc(fmtT(x.openedAt, m))} → ${esc(fmtT(x.closedAt, m))}`) + `
      <dl class="kv"><dt>Bought</dt><dd class="num">${num(x.bought, m === 'crypto' ? 6 : 0)} @ ${fmtPx(x.entryAvg, m)}</dd>${(x.exits || []).map(e => `<dt class="small">Sold · ${esc(e.why || 'market')}</dt><dd class="num small">${num(e.qty, m === 'crypto' ? 6 : 0)} @ ${fmtPx(e.px, m)}</dd>`).join('')}
      <dt>${esc(t('pf.gross'))}</dt><dd class="num ${cls(x.gross)}">${fmtMoney(x.gross, m, {sign: true})}</dd><dt>${esc(t('pf.costs'))}</dt><dd class="num">${fmtMoney(x.costs, m)}</dd><dt><b>${esc(t('pf.net'))}</b></dt><dd class="num ${cls(x.net)}"><b>${fmtMoney(x.net, m, {sign: true})}</b></dd>
      <dt>R ${info('R')}</dt><dd class="num">${Rf(x.R)}</dd>${x.stop0 ? `<dt>Stop</dt><dd class="num">${fmtPx(x.stop0, m)}</dd>` : '<dt>Stop</dt><dd class="warn">none set</dd>'}${x.target0 ? `<dt>Target</dt><dd class="num">${fmtPx(x.target0, m)}</dd>` : ''}
      <dt>Started from</dt><dd>${esc(t('pf.s.' + (x.strategy || 'manual')) === 'pf.s.' + (x.strategy || 'manual') ? x.strategy : t('pf.s.' + (x.strategy || 'manual')))}</dd></dl>
      ${x.plan ? `<p class="small muted">Plan: ${esc(t('state.' + x.plan.state))} · entry ${fmtPx(x.plan.entry, m)}, stop ${fmtPx(x.plan.stop, m)}, target ${fmtPx(x.plan.target, m)}${x.plan.tf != null ? ` · simulated target-first ${(x.plan.tf * 100).toFixed(1)}%, stop-first ${(x.plan.sf * 100).toFixed(1)}% (${num(x.plan.n)} replays, seed ${x.plan.seed})` : ''}</p>` : ''}
      ${x.notes ? `<div class="card flat tight"><div class="small muted">${esc(t('tr.notes') === 'tr.notes' ? 'Notes' : t('tr.notes'))}</div><div style="white-space:pre-wrap">${esc(x.notes)}</div></div>` : ''}
      ${(x.tags || []).length ? `<div class="chips" style="margin-top:8px">${x.tags.map(k => `<span class="chip">${esc(t('tag.' + k) === 'tag.' + k ? k : t('tag.' + k))}</span>`).join('')}</div>` : ''}`, {wide: true});
  }

  // ---------------------------------------------------------------- the engine's automated paper book
  function engine() {
    const E = D.engine; if (!E?.books) { body.innerHTML = `<div class="card">${empty(esc(t('home.noData')))}</div>`; return; }
    const em = market === 'crypto' || !E.books.india ? 'crypto' : 'india', B = E.books[em], cur = em === 'crypto' ? 'USDT' : 'INR';
    const f = x => money(x, cur, {sign: x !== 0}), fp = x => money(x, cur, {d: x < 10 ? 4 : 2});
    const closed = (B.closed || []).map(c => { const own = Number.isFinite(c.costs), costs = own ? c.costs : roundTripCosts(em, em === 'india' ? 'intraday' : 'spot', c.qty, c.entry, c.exit); const net = own && Number.isFinite(c.net) ? c.net : c.pnl - costs; return {...c, gross: c.pnl, costs, net, Rnet: c.entry > c.stop ? net / (c.qty * (c.entry - c.stop)) : null, R: c.R}; });
    const rows = closed.map(c => ({net: c.net, gross: c.gross, costs: c.costs, R: c.Rnet, day: c.day}));
    const curve = (B.curve || []).map(([iso, eq]) => [Date.parse(iso), eq]);
    const S = tradeStats(rows, curve, B.start);
    const byDay = {}; for (const c of closed) byDay[c.day] = (byDay[c.day] || 0) + c.net;
    body.innerHTML = `<p class="small muted">${esc(t('pf.k.engine'))}</p>${seg('pe', [['india', esc(marketName('india'))], ['crypto', esc(marketName('crypto')) + ' (USDT)']], em)}
      <div class="banner info small" style="margin-top:10px">${icon('info')}<div>${esc(t('pf.engineGap'))}${em === 'crypto' ? ' ' + esc(t('pf.engineUsd')) : ''}</div></div>
      <div class="stack" style="margin-top:14px"><div class="card"><div class="cardhead"><h3>${icon('engine')} ${esc(t('pf.t.engine'))}</h3><span class="runbadge replay">${esc(E.built_ist || '')}</span></div>${statTiles(S, em, f)}
        <p class="small faint" style="margin:10px 0 0">${esc(t('tr.equity') === 'tr.equity' ? 'Account value' : t('tr.equity'))}: ${money(B.equity, cur)} · start ${money(B.start, cur)} · ${esc(t('pf.estCosts'))} ${money(S.costs, cur)}</p></div>
      <div class="card"><div id="ecurve" class="chart h200"></div></div>
      ${(B.open || []).length ? `<div class="card"><h3>${esc(t('pf.open'))}</h3><ul class="list">${B.open.map(p => `<li><div class="grow"><b>${esc(p.sym)}</b> <span class="small faint">${esc(p.name || '')}</span><div class="small muted num">${p.qty} @ ${fp(p.entry)} · stop ${fp(p.stop)} · target ${fp(p.target)} · ${esc(whenEng(p.opened_at, em))}</div></div><div class="right num ${cls(p.upnl)}">${p.upnl != null ? f(p.upnl) : '–'}</div></li>`).join('')}</ul></div>` : ''}
      ${calendar(byDay, f)}
      <div class="card"><h3>${icon('history')} ${esc(t('pf.list'))}</h3>${closed.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Day</th><th></th><th class="r">Entry → exit</th><th class="r">${esc(t('pf.gross'))}</th><th class="r">${esc(t('pf.estCosts'))}</th><th class="r">${esc(t('pf.net'))}</th><th>Why</th></tr></thead><tbody>${closed.slice().reverse().map(c => `<tr><td class="small">${esc(c.day)}</td><td><b>${esc(c.sym)}</b> <span class="small faint">${c.qty}</span></td><td class="r num small">${fp(c.entry)} → ${fp(c.exit)}</td><td class="r num ${cls(c.gross)}">${f(c.gross)}</td><td class="r num">${money(c.costs, cur)}</td><td class="r num ${cls(c.net)}"><b>${f(c.net)}</b></td><td class="small faint">${esc(c.why_exit || '')}</td></tr>`).join('')}</tbody></table></div>` : empty(esc(t('pf.engineNone')), 'engine')}</div></div>`;
    if (curve.length >= 3) charts.push(new Area(body.querySelector('#ecurve'), {values: curve.map(c => c[1]), base: B.start, color: B.equity >= B.start ? 'em' : 'rd', labels: [(B.curve[0][0] || '').slice(0, 16).replace('T', ' '), (B.curve[B.curve.length - 1][0] || '').slice(0, 16).replace('T', ' ')], fmt: x => money(x, cur), tipLabel: i => B.curve[i][0].replace('T', ' ')}));
    else body.querySelector('#ecurve').innerHTML = empty(esc(t('pf.engineNone')), 'trend');
  }

  // ---------------------------------------------------------------- backtests
  function backtests() {
    const L = (D.engine?.leader || []).filter(r => r.hist && r.hist.fired != null);
    if (!L.length) { body.innerHTML = `<div class="card">${empty(esc(t('home.noData')))}</div>`; return; }
    const tot = L.reduce((a, r) => ({f: a.f + r.hist.fired, t: a.t + r.hist.t, s: a.s + r.hist.s, n: a.n + r.hist.n, R: a.R + (r.hist.avgR ?? 0) * r.hist.fired}), {f: 0, t: 0, s: 0, n: 0, R: 0});
    body.innerHTML = `<div class="banner warn">${icon('warn')}<div>${esc(t('pf.k.backtests'))}</div></div>
      <div class="card section"><div class="cardhead"><h3>${icon('history')} ${esc(t('pf.bt.total'))}</h3><span class="runbadge replay">${esc(D.engine.built_ist || '')}</span></div>
        <div class="tiles"><div class="tile"><div class="small muted">${esc(t('pf.bt.fired'))}</div><div class="v num">${num(tot.f)}</div></div><div class="tile"><div class="small muted">${esc(t('pf.bt.out'))}</div><div class="v num"><span class="up">${num(tot.t)}</span> / <span class="dn">${num(tot.s)}</span> / ${num(tot.n)}</div></div>
        <div class="tile"><div class="small muted">${esc(t('pf.bt.avgR'))}</div><div class="v num ${cls(tot.R)}">${Rf(tot.f ? tot.R / tot.f : null)}</div></div></div>
        <p class="small faint" style="margin:10px 0 0">${esc(t('pf.bt.note'))}</p></div>
      <div class="card"><div class="tablewrap"><table class="t"><thead><tr><th></th><th class="r">Score</th><th class="r">${esc(t('pf.bt.fired'))}</th><th class="r">${esc(t('pf.bt.out'))}</th><th class="r">${esc(t('pf.bt.avgR'))}</th><th class="r adv-only">${esc(t('pf.bt.pf'))}</th><th class="adv-only">${esc(t('pf.bt.rule'))}</th></tr></thead><tbody>${L.slice().sort((a, b) => b.score - a.score).map(r => `
        <tr><td><a href="#/analysis/${encodeURIComponent(r.sym)}"><b>${esc(r.sym)}</b></a> <span class="small faint">${esc(r.kind)}</span></td><td class="r num">${Math.round(r.score)}</td><td class="r num">${r.hist.fired}</td><td class="r num"><span class="up">${r.hist.t}</span>/<span class="dn">${r.hist.s}</span>/${r.hist.n}</td><td class="r num ${cls(r.hist.avgR)}">${Rf(r.hist.avgR)}</td><td class="r num small adv-only">${r.oos?.pf != null ? r.oos.pf.toFixed(2) : '–'} · ${Rf(r.oos?.es)}</td><td class="small adv-only">${esc(r.next_variant_label || '–')}</td></tr>`).join('')}</tbody></table></div></div>`;
  }

  // ---------------------------------------------------------------- saved simulations
  function sims() {
    const list = store.get('analyses', []);
    if (!list.length) { body.innerHTML = `<p class="small muted">${esc(t('pf.k.sims'))}</p><div class="card">${empty(esc(t('pf.sim.none')), 'dice')}</div>`; return; }
    const oos = list.filter(x => x.oosN > 0 && x.oosExp != null);
    const e = oos.length ? oos.reduce((a, x) => a + x.oosExp * x.oosN, 0) / oos.reduce((a, x) => a + x.oosN, 0) : null;
    const g = oos.length ? oos.reduce((a, x) => a + x.oosGot * x.oosN, 0) / oos.reduce((a, x) => a + x.oosN, 0) : null;
    body.innerHTML = `<p class="small muted">${esc(t('pf.k.sims'))}</p>
      ${oos.length ? `<div class="card accent-cy"><h3>${icon('dice')} ${esc(t('pf.sim.check'))}</h3><p class="small">${esc(t('pf.sim.checkTxt', {n: oos.length, e: (e * 100).toFixed(1) + '%', g: (g * 100).toFixed(1) + '%'}))}</p></div>` : ''}
      <div class="card section"><div class="tablewrap"><table class="t"><thead><tr><th>When</th><th></th><th>Result</th><th class="r">Target / stop first</th><th class="r">Average after costs</th><th class="r adv-only">Past sessions</th><th class="adv-only">Seed · replays</th></tr></thead><tbody>${list.map(x => `
        <tr><td class="small">${esc(fmtT(x.at, x.market))}</td><td><a href="#/analysis/${encodeURIComponent(x.sym)}"><b>${esc(x.sym)}</b></a></td><td><span class="tag ${x.state === 'met' ? 'em' : x.state === 'failed' ? 'rd' : x.state === 'elevated' ? 'am' : ''}">${esc(t('state.' + x.state))}</span></td>
        <td class="r num">${x.tf != null ? `${(x.tf * 100).toFixed(1)}% / ${(x.sf * 100).toFixed(1)}%` : '–'}</td><td class="r num ${cls(x.evNet)}">${Rf(x.evNet)}</td><td class="r num adv-only">${x.histFired ?? '–'} · ${Rf(x.histAvgRNet)}</td><td class="small faint adv-only">${x.seed ?? '–'} · ${x.n ? num(x.n) : '–'}</td></tr>`).join('')}</tbody></table></div>
        <div class="row" style="margin-top:10px"><button class="btn sm ghost" id="clr">${icon('trash')}${esc(t('pf.clear'))}</button></div></div>`;
    body.querySelector('#clr').addEventListener('click', () => { store.set('analyses', []); draw(); });
  }

  offs.push(on('paper:changed', () => { if (tab === 'mine') draw(); }));
  offs.push(on('data', () => { if (tab !== 'mine') draw(); }));
  draw();
  return () => { clearCharts(); offs.forEach(f => f && f()); };
}
void round; void pct; void maxDrawdown; void accCur;
