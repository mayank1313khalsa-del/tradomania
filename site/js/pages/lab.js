// Strategy Lab: every strategy tested the same way on the same unseen data, after costs, against doing
// nothing (cash), buying and holding, and random entries. Read from lab.json, which scripts/research.py
// writes about once a day on GitHub Actions. A strategy is never promoted on recent profits alone.
import {t, add, tri, has} from '../core/i18n.js';
import {dataUrl} from '../core/data.js';
import {esc, num, cls, fmtR, ago} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {seg, onSeg, empty, sheet, sheetHead, info} from '../ui/dom.js';
import {Area} from '../ui/charts.js';
import {fmtMoney} from '../ui/common.js';

add({
  'lab.title': ['Strategy Lab', 'स्ट्रैटेजी लैब', 'Strategy Lab'],
  'lab.sub': ['Ten strategies tested the same way, on the same past data they were not tuned on, after every cost, against simply holding cash. A strategy is promoted only with positive, stable evidence that survives the adjustment for testing many at once.', 'दस रणनीतियाँ एक ही तरह, उसी पुराने डेटा पर जिस पर वे सेट नहीं हुईं, हर लागत के बाद, सिर्फ़ नकद रखने के मुकाबले जाँची गईं। रणनीति तभी आगे बढ़ती है जब सबूत सकारात्मक और स्थिर हो और कई जाँचों के समायोजन के बाद भी टिके।', 'Das strategies ek hi tarah, usi purane data pe jis pe wo tune nahi hui, har cost ke baad, sirf cash rakhne ke mukable test hui. Strategy tabhi promote hoti hai jab evidence positive aur stable ho aur kai tests ke adjustment ke baad bhi tike.'],
  'lab.champ': ['Current champion', 'मौजूदा चैंपियन', 'Current champion'], 'lab.cash': ['Cash: stay out', 'नकद: बाहर रहें', 'Cash: bahar raho'],
  'lab.cashWhy': ['No strategy has positive, stable evidence after costs that survives the adjustment for testing many at once. Until one does, the engine and AutoPilot hold cash and stay out of the market. Buying and holding, shown below for comparison, is a different kind of investing with its own risks; the engine does not do it.', 'किसी रणनीति के पास लागत के बाद ऐसा सकारात्मक, स्थिर सबूत नहीं जो कई जाँचों के समायोजन के बाद भी टिके। जब तक ऐसा न हो, इंजन और ऑटोपायलट नकद रखते हैं और बाज़ार से बाहर रहते हैं। नीचे तुलना के लिए दिखाया ख़रीदकर रखना अलग तरह का निवेश है, अपने जोखिमों के साथ; इंजन यह नहीं करता।', 'Kisi strategy ke paas costs ke baad aisa positive, stable evidence nahi jo kai tests ke adjustment ke baad bhi tike. Jab tak aisa na ho, engine aur AutoPilot cash rakhte hain aur market se bahar rehte hain. Neeche comparison ke liye dikhaya buy and hold alag tarah ka investing hai, apne risks ke saath; engine ye nahi karta.'],
  'lab.base': ['Baselines on the same period', 'उसी अवधि पर आधार', 'Same period pe baselines'], 'lab.b.cash': ['Cash', 'नकद', 'Cash'], 'lab.b.hold': ['Buy and hold every symbol', 'हर सिंबल ख़रीदकर रखना', 'Har symbol kharid ke rakhna'], 'lab.b.random': ['Random entries', 'बेतरतीब एंट्री', 'Random entries'],
  'lab.b.randomTxt': ['Each strategy is also compared with the same trades entered at random times; its row shows the share of 100 random runs it beat.', 'हर रणनीति की तुलना उन्हीं ट्रेडों से भी होती है जो बेतरतीब समय पर लिए गए; उसकी पंक्ति दिखाती है कि 100 में से कितने बेतरतीब रन उसने हराए।', 'Har strategy ka comparison unhi trades se bhi hota hai jo random time pe liye gaye; uski row dikhati hai ki 100 mein se kitne random runs usne haraye.'],
  'lab.table': ['Every strategy', 'हर रणनीति', 'Har strategy'], 'lab.c.trades': ['Trades', 'ट्रेड', 'Trades'], 'lab.c.net': ['Average after costs', 'लागत के बाद औसत', 'Costs ke baad average'], 'lab.c.ci': ['90% range', '90% दायरा', '90% range'],
  'lab.c.p': ['Adjusted p', 'समायोजित p', 'Adjusted p'], 'lab.c.rand': ['Beat random', 'बेतरतीब से बेहतर', 'Random se behtar'], 'lab.c.status': ['Status', 'स्थिति', 'Status'],
  'lab.s.rejected': ['Rejected', 'अस्वीकृत', 'Rejected'], 'lab.s.inconclusive': ['Inconclusive', 'अनिर्णीत', 'Inconclusive'], 'lab.s.insufficient evidence': ['Too few trades', 'बहुत कम ट्रेड', 'Bahut kam trades'], 'lab.s.no trades': ['Never fired', 'कभी नहीं चला', 'Kabhi nahi chala'], 'lab.s.candidate': ['Candidate (paper first)', 'उम्मीदवार (पहले पेपर)', 'Candidate (pehle paper)'],
  'lab.abl': ['What each safety gate adds', 'हर सुरक्षा द्वार से क्या बदला', 'Har safety gate se kya badla'],
  'lab.ablTxt': ['The basic rule, then each gate added one at a time, on the same unseen sessions, capital, costs and limits. Stricter gates mean fewer trades. Judge a row by its average per trade after costs and its number of trades: a portfolio return from a handful of trades can be positive or negative by luck.', 'पहले मूल नियम, फिर हर द्वार एक-एक करके, उन्हीं अनदेखे सत्रों, पूँजी, लागत और सीमाओं पर। सख़्त द्वार यानी कम ट्रेड। हर पंक्ति को लागत के बाद प्रति ट्रेड औसत और ट्रेडों की संख्या से परखें: कुछ ही ट्रेडों का पोर्टफ़ोलियो रिटर्न संयोग से ऊपर या नीचे हो सकता है।', 'Pehle basic rule, phir har gate ek-ek karke, unhi unseen sessions, capital, costs aur limits pe. Strict gates matlab kam trades. Har row ko costs ke baad per trade average aur trades ki sankhya se parkho: kuch hi trades ka portfolio return luck se upar ya neeche ho sakta hai.'],
  'lab.c.ret': ['Portfolio return', 'पोर्टफ़ोलियो रिटर्न', 'Portfolio return'], 'lab.c.dd': ['Worst drop', 'सबसे बड़ी गिरावट', 'Sabse badi girawat'], 'lab.c.win': ['Win rate', 'जीत दर', 'Win rate'],
  'lab.g.A': ['The basic rule', 'मूल नियम', 'Basic rule'], 'lab.g.B': ['Adds costs to every choice', 'हर चुनाव में लागत जोड़ी', 'Har choice mein costs jode'], 'lab.g.C': ['Adds data checks', 'डेटा जाँच जोड़ी', 'Data checks jode'],
  'lab.g.D': ['Adds a market mood filter', 'बाज़ार के मूड की जाँच जोड़ी', 'Market mood filter joda'], 'lab.g.E': ['Enters only on a breakout', 'सिर्फ़ ब्रेकआउट पर प्रवेश', 'Sirf breakout pe entry'], 'lab.g.F': ['Must pass on unseen days', 'अनदेखे दिनों पर पास होना ज़रूरी', 'Unseen dinon pe pass hona zaroori'], 'lab.g.G': ['All gates together', 'सारे द्वार एक साथ', 'Saare gates ek saath'],
  'lab.method': ['How the tests work', 'जाँच कैसे होती है', 'Tests kaise hote hain'], 'lab.window': ['Data: {first} to {last}, {n} sessions, {s} symbols. Out-of-sample tests start {test}.', 'डेटा: {first} से {last}, {n} सत्र, {s} सिंबल। आउट-ऑफ़-सैंपल जाँच {test} से।', 'Data: {first} se {last}, {n} sessions, {s} symbols. Out-of-sample tests {test} se.'],
  'lab.built': ['Lab run {a}', 'लैब रन {a}', 'Lab run {a}'], 'lab.limits': ['Passing these tests would not prove that a strategy will make money; failing them is a strong reason not to trade it. Short histories (about 60 NSE sessions, 30 crypto days) give wide ranges.', 'ये जाँच पास करना यह साबित नहीं करता कि रणनीति पैसा बनाएगी; फ़ेल होना उसे न चलाने का मज़बूत कारण है। छोटा इतिहास (लगभग 60 NSE सत्र, 30 क्रिप्टो दिन) चौड़े दायरे देता है।', 'Ye tests pass karna ye saabit nahi karta ki strategy paisa banayegi; fail hona use na chalane ka mazboot reason hai. Chhota itihaas (lagbhag 60 NSE sessions, 30 crypto din) wide ranges deta hai.'],
  'lab.none': ['The Lab results could not load. They are written about once a day.', 'लैब नतीजे लोड नहीं हुए। ये लगभग दिन में एक बार लिखे जाते हैं।', 'Lab results load nahi hue. Ye lagbhag din mein ek baar likhe jaate hain.'],
  'lab.d.gross': ['Before costs', 'लागत से पहले', 'Costs se pehle'], 'lab.d.halves': ['First half / second half', 'पहला / दूसरा आधा', 'Pehla / doosra aadha'], 'lab.d.pf': ['Profit factor', 'प्रॉफ़िट फ़ैक्टर', 'Profit factor'], 'lab.d.es': ['Average of the worst 5%', 'सबसे बुरे 5% का औसत', 'Sabse bure 5% ka average'],
  'lab.d.regime': ['By market regime', 'बाज़ार हालत अनुसार', 'Market regime ke hisaab se'], 'lab.d.port': ['Run as a paper portfolio', 'पेपर पोर्टफ़ोलियो की तरह', 'Paper portfolio ki tarah'], 'lab.d.portTxt': ['{n} trades · {r} · worst drop {d}', '{n} ट्रेड · {r} · सबसे बड़ी गिरावट {d}', '{n} trades · {r} · sabse badi girawat {d}'],
  'lab.d.variants': ['Stop and target variants chosen walk-forward', 'वॉक-फ़ॉरवर्ड चुने स्टॉप-टारगेट विकल्प', 'Walk-forward chune stop-target variants']
});

let LAB = null;
export function render(v) {
  let market = 'india', chart = null;
  v.innerHTML = `<div class="pagehead"><div><h1>${esc(t('lab.title'))}</h1><p>${esc(t('lab.sub'))}</p></div></div><div id="lbody" class="stack section"><div class="card">${esc(t('c.loading'))}</div></div>`;
  const body = v.querySelector('#lbody');
  const load = LAB ? Promise.resolve(LAB) : fetch(dataUrl('lab.json') + '?t=' + Date.now(), {cache: 'no-store'}).then(r => r.ok ? r.json() : null).catch(() => null);
  load.then(j => { LAB = j; draw(); });
  onSeg(body, 'lm', m => { market = m; draw(); });
  body.addEventListener('click', e => { const r = e.target.closest('[data-st]'); if (r) detail(r.dataset.st); });
  body.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-st]')) { e.preventDefault(); detail(e.target.dataset.st); } });
  const pc = x => x == null ? '–' : (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(2) + '%';
  const ci = c => c ? `${fmtR(c[0])} to ${fmtR(c[1])}` : '–';
  const tone = s => s === 'candidate' ? 'em' : s === 'inconclusive' ? 'am' : s === 'rejected' ? 'rd' : 'cy';
  function draw() {
    if (chart) { chart.destroy(); chart = null; }
    if (!LAB) { body.innerHTML = `<div class="card">${empty(esc(t('lab.none')), 'lab')}</div>`; return; }
    const M = LAB.markets[market], rows = LAB.strategies.map(s => ({s, m: s.markets[market]})).filter(x => x.m);
    const champ = M.champion || {id: 'cash'}, abl = M.ablation?.rows || {};
    body.innerHTML = `${seg('lm', [['india', 'NSE (₹)'], ['crypto', 'Crypto (USDT)']], market)}
      <div class="card accent-em"><div class="cardhead"><h3>${icon('flag')} ${esc(t('lab.champ'))}</h3><span class="small faint">${esc(t('lab.built', {a: ago(Date.now() - LAB.built_at * 1000, t)}))}</span></div>
        <p style="margin:0"><b>${champ.id === 'cash' ? esc(t('lab.cash')) : esc(tri(LAB.strategies.find(s => s.id === champ.id)?.name || champ.id))}</b></p><p class="small muted" style="margin:6px 0 0">${champ.id === 'cash' ? esc(t('lab.cashWhy')) : esc(champ.text || '')}</p></div>
      <div class="card"><h3>${icon('trend')} ${esc(t('lab.base'))}</h3><div class="tiles"><div class="tile"><div class="small muted">${esc(t('lab.b.cash'))}</div><div class="v num">0.00%</div></div>
        <div class="tile"><div class="small muted">${esc(t('lab.b.hold'))}</div><div class="v num ${cls(M.buy_and_hold_pct)}">${pc(M.buy_and_hold_pct)}</div><div class="small faint">${esc(M.test_first || M.first)} → ${esc(M.last)}</div></div>
        <div class="tile"><div class="small muted">${esc(t('lab.b.random'))}</div><div class="small">${esc(t('lab.b.randomTxt'))}</div></div></div></div>
      <div class="card"><h3>${icon('lab')} ${esc(t('lab.table'))}</h3><div class="tablewrap"><table class="t"><thead><tr><th></th><th class="r">${esc(t('lab.c.trades'))}</th><th class="r">${esc(t('lab.c.net'))} ${info('R')}</th><th class="r adv-only">${esc(t('lab.c.ci'))}</th><th class="r adv-only">${esc(t('lab.c.p'))}</th><th class="r adv-only">${esc(t('lab.c.rand'))}</th><th>${esc(t('lab.c.status'))}</th></tr></thead><tbody>
        ${rows.map(({s, m}) => { const e = m.evidence || {}; return `<tr class="btnrow" data-st="${esc(s.id)}" tabindex="0"><td><b>${esc(tri(s.name))}</b><div class="small faint">${esc(s.family)} · ${esc(s.horizon)}</div></td><td class="r num">${num(e.n || 0)}</td><td class="r num ${cls(e.mean)}">${fmtR(e.mean)}</td><td class="r num small adv-only">${ci(e.ci90)}</td><td class="r num adv-only">${m.adj_p != null ? m.adj_p.toFixed(2) : '–'}</td><td class="r num adv-only">${m.random?.percentile != null ? Math.round(m.random.percentile * 100) + '%' : '–'}</td><td><span class="tag ${tone(m.status)}">${esc(t('lab.s.' + m.status) === 'lab.s.' + m.status ? m.status : t('lab.s.' + m.status))}</span><div class="small faint">${esc(m.why || '')}</div></td></tr>`; }).join('')}</tbody></table></div></div>
      <div class="card"><h3>${icon('summary')} ${esc(t('lab.abl'))}</h3><p class="small muted">${esc(t('lab.ablTxt'))}</p><div class="tablewrap"><table class="t"><thead><tr><th></th><th class="r">${esc(t('lab.c.trades'))}</th><th class="r">${esc(t('lab.c.net'))}</th><th class="r adv-only">${esc(t('lab.c.ci'))}</th><th class="r adv-only">${esc(t('lab.c.win'))}</th><th class="r">${esc(t('lab.c.ret'))}</th><th class="r">${esc(t('lab.c.dd'))}</th></tr></thead><tbody>
        ${Object.entries(abl).map(([k, r]) => `<tr><td><b>${esc(k)}</b> <span class="small">${esc(has('lab.g.' + k) ? t('lab.g.' + k) : r.label)}</span></td><td class="r num">${num(r.trades)}</td><td class="r num ${cls(r.mean)}">${fmtR(r.mean)}</td><td class="r num small adv-only">${ci(r.ci90)}</td><td class="r num adv-only">${r.win_rate != null ? (r.win_rate * 100).toFixed(0) + '%' : '–'}</td><td class="r num ${cls(r.portfolio?.return_pct)}">${pc(r.portfolio?.return_pct)}</td><td class="r num">${r.portfolio?.max_dd_pct != null ? '−' + r.portfolio.max_dd_pct.toFixed(2) + '%' : '–'}</td></tr>`).join('')}</tbody></table></div>${M.ablation?.note ? `<p class="small faint" style="margin:8px 0 0">${esc(M.ablation.note)}</p>` : ''}</div>
      <div class="card flat"><h3>${icon('info')} ${esc(t('lab.method'))}</h3><p class="small">${esc(LAB.method || '')}</p><p class="small faint">${esc(t('lab.window', {first: M.first, last: M.last, n: M.sessions, s: M.symbols, test: M.test_first || M.first}))}</p><p class="small muted" style="margin:0">${esc(t('lab.limits'))}</p></div>`;
  }
  function detail(id) {
    const s = LAB.strategies.find(x => x.id === id), m = s && s.markets[market]; if (!m) return;
    const e = m.evidence || {}, p = m.portfolio || {};
    const h = sheet(sheetHead(tri(s.name), `${esc(s.family)} · ${esc(s.horizon)} · ${esc(market === 'india' ? 'NSE' : 'Crypto')}`) + `<p>${esc(tri(s.text))}</p>
      <span class="tag ${tone(m.status)}">${esc(t('lab.s.' + m.status) === 'lab.s.' + m.status ? m.status : t('lab.s.' + m.status))}</span> <span class="small">${esc(m.why || '')}</span>
      <dl class="kv" style="margin-top:12px"><dt>${esc(t('lab.c.trades'))}</dt><dd class="num">${num(e.n || 0)}</dd><dt>${esc(t('lab.c.net'))}</dt><dd class="num ${cls(e.mean)}">${fmtR(e.mean)}</dd><dt>${esc(t('lab.d.gross'))}</dt><dd class="num">${fmtR(e.gross_mean)}</dd>
      <dt>${esc(t('lab.c.ci'))}</dt><dd class="num">${ci(e.ci90)}</dd><dt>${esc(t('lab.c.win'))}</dt><dd class="num">${e.win_rate != null ? (e.win_rate * 100).toFixed(1) + '%' : '–'}</dd><dt>${esc(t('lab.d.pf'))}</dt><dd class="num">${e.pf != null ? e.pf.toFixed(2) : '–'}</dd>
      <dt>${esc(t('lab.d.es'))}</dt><dd class="num">${fmtR(e.es)}</dd><dt>${esc(t('lab.d.halves'))}</dt><dd class="num">${(e.halves || []).map(x => fmtR(x)).join(' / ') || '–'}</dd><dt>${esc(t('lab.c.p'))}</dt><dd class="num">${m.adj_p != null ? m.adj_p.toFixed(3) : '–'}</dd>
      <dt>${esc(t('lab.c.rand'))}</dt><dd class="num">${m.random?.percentile != null ? Math.round(m.random.percentile * 100) + '% of ' + m.random.runs + ' runs' : '–'}</dd>
      <dt>${esc(t('lab.d.regime'))}</dt><dd class="small">${Object.entries(m.by_regime || {}).map(([k, r]) => `${esc(k.replace(':', ' '))}: ${fmtR(r.mean)} (${r.n})`).join('<br>') || '–'}</dd>
      ${(m.chosen || []).length ? `<dt>${esc(t('lab.d.variants'))}</dt><dd class="small">${m.chosen.map(esc).join(', ')}</dd>` : ''}</dl>
      <h4 style="margin-top:14px">${esc(t('lab.d.port'))}</h4><p class="small">${esc(t('lab.d.portTxt', {n: p.trades ?? 0, r: pc(p.return_pct), d: p.max_dd_pct != null ? '−' + p.max_dd_pct.toFixed(2) + '%' : '–'}))}</p><div id="lcurve" class="chart h200"></div>`, {wide: true});
    const pts = p.curve || [], box = h.el.querySelector('#lcurve');
    if (pts.length >= 3) new Area(box, {values: pts.map(x => x[1]), base: LAB.markets[market].capital, color: pts[pts.length - 1][1] >= LAB.markets[market].capital ? 'em' : 'rd', labels: [pts[0][0], pts[pts.length - 1][0]], fmt: x => fmtMoney(x, market), tipLabel: i => pts[i][0]});
    else box.remove();
  }
  return () => { if (chart) chart.destroy(); };
}
