// Top five: what the Tradomania Five bot ranks highest, why, and how its rule really did after costs.
import {t, add, tri} from '../core/i18n.js';
import {settings} from '../core/store.js';
import {esc, pct} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {seg, onSeg, empty, skel} from '../ui/dom.js';
import {dmy} from '../ui/stage.js';
import {lines, bindLines} from '../ui/lines.js';
import {loadFive, loadHistory} from '../core/five.js';
import {sparkSVG} from '../ui/charts.js';

add({
  'fv.sub': ['A slow bot that rewrites its own rules once a year, using only what had already happened. These are the five names it holds most of.', 'धीमा बॉट, जो साल में एक बार अपने नियम ख़ुद बदलता है, सिर्फ़ बीते हुए आँकड़ों से। ये वे पाँच नाम हैं जो इसके पास सबसे ज़्यादा हैं।', 'Slow bot jo saal mein ek baar apne rules khud badalta hai, sirf beete hue data se. Ye wo paanch naam hain jo iske paas sabse zyada hain.'],
  'fv.cash': ['The bot had {n}% of the money in the market on that day and kept the rest in cash.', 'उस दिन बॉट का {n}% पैसा बाज़ार में था, बाकी नक़द।', 'Us din bot ka {n}% paisa market mein tha, baaki cash.'],
  'fv.w': ['{n}% of the money', '{n}% पैसा', '{n}% paisa'],
  'fv.now': ['What its {k} chosen rules agree on this year', 'इस साल इसके {k} चुने नियम किन बातों पर सहमत हैं', 'Is saal iske {k} chune rules kin baaton pe agree karte hain'],
  'fv.r.twelve': ['Rank by 12-month strength', '12 महीने की मज़बूती से रैंक', '12 mahine ki strength se rank'], 'fv.r.six': ['Also count 6-month strength', '6 महीने की मज़बूती भी गिनें', '6 mahine ki strength bhi gino'], 'fv.r.calm_vote': ['Prefer calm names', 'शांत नाम पसंद', 'Shaant naam pasand'], 'fv.r.ten': ['Hold ten names, not five', 'पाँच नहीं, दस नाम', 'Paanch nahi, das naam'], 'fv.r.trend': ['Only names above their 10-month average', 'सिर्फ़ 10 महीने के औसत से ऊपर वाले', 'Sirf 10 mahine ke average se upar wale'], 'fv.r.regime': ['Move to cash when the index is falling', 'इंडेक्स गिर रहा हो तो नक़द में', 'Index gir raha ho to cash mein'], 'fv.r.calm_size': ['Put more in calmer names', 'शांत नामों में ज़्यादा पैसा', 'Shaant naamon mein zyada paisa'], 'fv.r.keep': ['Hold a name while it stays near the top', 'ऊपर के पास रहे तब तक रखें', 'Top ke paas rahe tab tak rakho'],
  'fv.make': ['Think you can do better? Build your own bot', 'आप इससे अच्छा कर सकते हैं? अपना बॉट बनाएँ', 'Aap better kar sakte ho? Apna bot banao'],
  'fv.asof': ['The list as it stood on {d}. Not a list of things to buy.', '{d} की सूची। ख़रीदने की सूची नहीं।', '{d} ki list. Kharidne ki list nahi.'],
  'fv.lag': ['Indian names appear at least 30 days late, because SEBI does not let unregistered educational sites use newer prices this way.', 'भारतीय नाम कम से कम 30 दिन देरी से आते हैं, क्योंकि SEBI बिना पंजीकरण वाली शैक्षणिक साइटों को नए भाव ऐसे इस्तेमाल नहीं करने देता।', 'Indian naam kam se kam 30 din late aate hain, kyunki SEBI bina registration wali educational sites ko naye prices aise use nahi karne deta.'],
  'fv.none': ['No coin passed the bot\'s own trend check on {d}, so the list is empty. Staying out is one of its rules.', '{d} को कोई कॉइन बॉट की ट्रेंड जाँच में पास नहीं हुआ, इसलिए सूची खाली है। बाहर रहना भी इसका नियम है।', '{d} ko koi coin bot ke trend check mein pass nahi hua, isliye list khaali hai. Bahar rehna bhi iska rule hai.'],
  'fv.v.m12': ['12-month strength', '12 महीने की मज़बूती', '12 mahine ki strength'], 'fv.v.m6': ['6-month strength', '6 महीने की मज़बूती', '6 mahine ki strength'],
  'fv.v.calm': ['Calmness', 'शांत चाल', 'Shaant chaal'],
  'fv.split': ['Where the bot had its money', 'बॉट का पैसा कहाँ था', 'Bot ka paisa kahan tha'], 'fv.rest': ['Other names', 'बाकी नाम', 'Baaki naam'], 'fv.cashw': ['Cash', 'नक़द', 'Cash'],
  'fv.path': ['The bot picks names that have already risen, so these lines look good by design. They say nothing about what comes next.', 'बॉट वही नाम चुनता है जो पहले ही बढ़ चुके हैं, इसलिए ये रेखाएँ अच्छी दिखेंगी ही। आगे क्या होगा, यह इनसे पता नहीं चलता।', 'Bot wahi naam chunta hai jo pehle hi badh chuke hain, isliye ye lines achhi dikhengi hi. Aage kya hoga, ye inse pata nahi chalta.'],
  'fv.3y': ['{n} over the last three years', 'पिछले तीन साल में {n}', 'Pichhle teen saal mein {n}'],
  'fv.beats': ['ahead of {n}% of names', '{n}% नामों से आगे', '{n}% naamon se aage'],
  'fv.q': ['Does it make money?', 'क्या यह पैसा बनाता है?', 'Kya ye paisa banata hai?'],
  'fv.a.no': ['Not proven.', 'साबित नहीं हुआ।', 'Prove nahi hua.'], 'fv.a.yes': ['It passed this test. That is still not a promise.', 'इस जाँच में पास हुआ। फिर भी यह वादा नहीं है।', 'Is test mein pass hua. Phir bhi ye promise nahi hai.'],
  'fv.a.in': ['In a simulation from {f} to {l}, after charges but before tax, the rule averaged {b} a year. Simply holding every name in the same list made {e}, and the {i} made {x}. The lead over the full list is small enough to be luck.', '{f} से {l} के सिमुलेशन में, शुल्क के बाद और टैक्स से पहले, नियम का औसत {b} सालाना रहा। इसी सूची के सारे नाम रखने पर {e}, और {i} में {x}। पूरी सूची पर बढ़त इतनी छोटी है कि संयोग हो सकती है।', '{f} se {l} ke simulation mein, charges ke baad aur tax se pehle, rule ka average {b} saalana raha. Isi list ke saare naam rakhne pe {e}, aur {i} mein {x}. Poori list pe lead itni chhoti hai ki luck ho sakti hai.'],
  'fv.a.bad': ['In a simulation from {f} to {l}, after charges, the rule made {b} a year. Holding every coin equally made {e}, and holding {i} made {x}. The rule did worse than doing nothing clever.', '{f} से {l} के सिमुलेशन में, शुल्क के बाद, नियम ने {b} सालाना दिया। सारे कॉइन बराबर रखने पर {e}, और {i} रखने पर {x}। नियम सीधे-सादे तरीके से भी पीछे रहा।', '{f} se {l} ke simulation mein, charges ke baad, rule ne {b} saalana diya. Saare coins barabar rakhne pe {e}, aur {i} rakhne pe {x}. Rule seedhe tareeke se bhi peeche raha.'],
  'fv.bias': ['The names tested are today\'s large ones, looked at backwards, so every line except the index is flattering. Companies that failed along the way are missing.', 'जाँचे गए नाम आज की बड़ी कंपनियाँ हैं, इसलिए इंडेक्स छोड़कर हर रेखा असल से बेहतर दिखती है। जो कंपनियाँ डूब गईं, वे इसमें नहीं हैं।', 'Test kiye naam aaj ki badi companies hain, isliye index chhodkar har line asli se behtar dikhti hai. Jo companies doob gayi, wo ismein nahi hain.'],
  'fv.chart': ['Simulated growth of {c}', '{c} की सिम्युलेटेड बढ़त', '{c} ki simulated growth'], 'fv.log': ['Each step up the scale doubles the money.', 'स्केल पर हर कदम पैसा दोगुना करता है।', 'Scale pe har step paisa double karta hai.'],
  'fv.bot': ['The bot', 'बॉट', 'Bot'], 'fv.equal': ['Every name equally', 'सारे नाम बराबर', 'Saare naam barabar'], 'fv.index': ['Index', 'इंडेक्स', 'Index'],
  'fv.t.cagr': ['A year', 'सालाना', 'Saalana'], 'fv.t.dd': ['Worst fall', 'सबसे बड़ी गिरावट', 'Sabse badi giravat'], 'fv.t.win': ['Months up', 'बढ़त वाले महीने', 'Badhat wale mahine'], 'fv.t.sh': ['Return for risk', 'जोखिम पर रिटर्न', 'Risk pe return'],
  'fv.how': ['How the bot works', 'बॉट कैसे काम करता है', 'Bot kaise kaam karta hai'],
  'fv.stats': ['For Elite: the full test', 'एलीट के लिए: पूरी जाँच', 'Elite ke liye: poora test'],
  'fv.variant': ['Five rule sets competed on earlier years only', 'पाँच नियम-समूहों ने सिर्फ़ पुराने सालों पर मुक़ाबला किया', 'Paanch rule sets ne sirf purane saalon pe compete kiya']
});
const HOW = [
  ['history', ['It learns once a year', 'साल में एक बार सीखता है', 'Saal mein ek baar seekhta hai'], ['Every December it tries 192 simple rules on all the earlier years and keeps the best tenth. It never sees the year it is about to be tested on.', 'हर दिसंबर यह पिछले सारे सालों पर 192 आसान नियम आज़माता है और सबसे अच्छे दसवें हिस्से को रखता है। जिस साल पर जाँच होनी है, उसे कभी नहीं देखता।', 'Har December ye pichhle saare saalon pe 192 simple rules try karta hai aur best ka daswan hissa rakhta hai. Jis saal pe test hona hai use kabhi nahi dekhta.']],
  ['ai', ['It votes', 'वोट करता है', 'Vote karta hai'], ['Each month the kept rules rank every name, and the bot holds the average of what they pick.', 'हर महीने चुने हुए नियम हर नाम को रैंक करते हैं, और बॉट उनकी पसंद का औसत रखता है।', 'Har mahine chune hue rules har naam ko rank karte hain, aur bot unki pasand ka average rakhta hai.']],
  ['shield', ['It can step aside', 'किनारे हट सकता है', 'Side ho sakta hai'], ['When the index is falling, most of its rules move to cash. That cuts some crashes and also misses some recoveries.', 'जब इंडेक्स गिर रहा हो, इसके ज़्यादातर नियम नक़द में चले जाते हैं। इससे कुछ गिरावटें कम होती हैं और कुछ वापसियाँ छूटती हैं।', 'Jab index gir raha ho, iske zyadatar rules cash mein chale jaate hain. Isse kuch crash kam hote hain aur kuch recovery miss hoti hai.']]
];
const COL = {bot: 'var(--cy)', equal: 'var(--am)', index: 'var(--text3)'};
const mon = m => new Date(m.slice(0, 7) + '-15T12:00:00Z').toLocaleDateString('en-IN', {month: 'short', year: 'numeric', timeZone: 'UTC'});
const cap = m => m.market === 'india' ? '₹1,00,000' : '1,000 USD';
const cash = (v, m) => m.market === 'india' ? '₹' + Math.round(v).toLocaleString('en-IN') : Math.round(v).toLocaleString('en-US') + ' USD';

const idx = m => m.market === 'india' ? 'Nifty 50' : 'Bitcoin';
const series = m => ['index', 'equal', 'bot'].map(k => ({name: k === 'index' ? idx(m) : t('fv.' + k), col: COL[k], pts: m.curves[k]}));
/** One bar for all of the bot's money: the five, the rest, and what it kept in cash. */
function split(m) {
  const five = m.five.map(x => [x.name, x.weight, 'f']), sum = m.five.reduce((s, x) => s + x.weight, 0), rest = Math.max(0, m.invested - sum), cash = Math.max(0, 1 - m.invested);
  const all = [...five, [t('fv.rest'), rest, 'o'], [t('fv.cashw'), cash, 'c']].filter(x => x[1] > .004);
  return `<figure class="splitbar"><figcaption>${esc(t('fv.split'))}</figcaption><div class="bars" aria-hidden="true">${all.map(([, w, k], i) => `<i class="${k}" style="flex:${w.toFixed(4)};--i:${i}"></i>`).join('')}</div><ul>${all.map(([n, w, k]) => `<li><i class="${k}"></i>${esc(n)} <b class="num">${(w * 100).toFixed(1)}%</b></li>`).join('')}</ul></figure>`;
}
export function render(v) {
  let market = settings().homeMarket === 'crypto' ? 'crypto' : 'india', dead = false;
  v.innerHTML = `<div class="pagehead"><div><h1>${esc(t('nav.five'))}</h1><p>${esc(t('fv.sub'))}</p></div>${seg('mk', [['india', esc(t('market.india'))], ['crypto', esc(t('market.crypto'))]], market)}</div><div id="fv">${skel(300)}</div>`;
  const draw = () => loadFive().then(d => {
    if (dead) return;
    const m = d.markets[market], T = m.test, S = T.stats, p = x => pct(x * 100, 1), bad = S.bot.cagr < S.equal.cagr;
    v.querySelector('#fv').innerHTML = `
      <p class="muted" style="margin-bottom:12px">${icon('clock')} ${esc(m.five.length ? t('fv.asof', {d: dmy(m.asof)}) : t('fv.none', {d: dmy(m.asof)}))} ${m.lag_days ? esc(t('fv.lag')) : ''} ${esc(t('fv.cash', {n: Math.round(m.invested * 100)}))}</p>
      ${m.five.length ? split(m) : ''}<div class="fives" id="fivelist">${m.five.map((x, i) => `<div class="card fivecard" style="--i:${i}"><div class="row between"><div class="rk">${i + 1}</div><div class="num wt">${(x.weight * 100).toFixed(1)}%</div></div><div class="path3" data-path="${esc(x.sym)}"></div><h3>${esc(x.name)}</h3><div class="small muted">${esc(x.sector)}</div>
        ${Object.entries(x.votes).map(([k, val]) => `<div class="vote"><span>${esc(t('fv.v.' + k))}</span><span class="num">${x[k] != null && k !== 'calm' ? pct(x[k] * 100, 0) : ''}</span><u style="--v:${val}" role="img" aria-label="${esc(t('fv.beats', {n: Math.round(val * 100)}))}"></u><span class="faint" style="grid-column:1/-1">${esc(t('fv.beats', {n: Math.round(val * 100)}))}</span></div>`).join('')}</div>`).join('')}</div>
      ${m.five.length ? `<p class="small faint" style="margin:12px 0 0">${esc(t('fv.path'))}</p>` : ''}
      <section class="section card" id="fvproof"><h2>${esc(t('fv.q'))}</h2><p style="font:650 clamp(24px,4vw,34px)/1.1 var(--display);margin:8px 0 10px" class="${m.edge ? '' : 'warn'}">${esc(t(m.edge ? 'fv.a.yes' : 'fv.a.no'))}</p>
        <p class="muted" style="max-width:70ch">${esc(t(bad ? 'fv.a.bad' : 'fv.a.in', {f: mon(T.from), l: mon(T.to), b: p(S.bot.cagr), e: p(S.equal.cagr), x: p(S.index.cagr), i: idx(m)}))}</p>
        <p class="small faint" style="max-width:70ch">${esc(t('fv.bias'))}</p>
        <h3 style="margin:20px 0 8px">${esc(t('fv.chart', {c: cap(m)}))}</h3>${lines(series(m), x => cash(x, m), t('fv.chart', {c: cap(m)}))}<p class="small faint">${esc(t('fv.log'))}</p>
        <div class="scrollx"><table class="tbl4"><thead><tr><th></th><th>${esc(t('fv.t.cagr'))}</th><th>${esc(t('fv.t.dd'))}</th><th>${esc(t('fv.t.win'))}</th><th class="adv-only">${esc(t('fv.t.sh'))}</th></tr></thead><tbody>${['bot', 'equal', 'index'].map(k => `<tr><td>${esc(k === 'index' ? idx(m) : t('fv.' + k))}</td><td>${p(S[k].cagr)}</td><td>${p(-S[k].max_dd)}</td><td>${pct(S[k].win_months * 100, 0, false)}</td><td class="adv-only">${S[k].sharpe0.toFixed(2)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="section"><h2>${esc(t('fv.how'))}</h2><div class="steps3">${HOW.map(([ic, a, b]) => `<div class="card">${icon(ic)}<h3 style="margin:10px 0 4px">${esc(tri(a))}</h3><p class="muted small">${esc(tri(b))}</p></div>`).join('')}</div></section>
      <section class="section card"><h2>${esc(t('fv.now', {k: m.kept}))}</h2><div class="agree">${Object.entries(m.rules_now).sort((a, b) => b[1] - a[1]).map(([k, x]) => `<div><span>${esc(t('fv.r.' + k))}</span><u style="--v:${x}"></u><b class="num">${Math.round(x * 100)}%</b></div>`).join('')}</div>
        <a class="btn sun" style="margin-top:16px" href="#/studio">${esc(t('fv.make'))}${icon('right')}</a></section>
      <section class="section card elite-only"><h2>${esc(t('fv.stats'))}</h2>
        <p class="muted">Monthly lead over holding every name equally: ${pct(T.vs_equal.mean * 100, 2)}, 90% interval ${pct(T.vs_equal.lo * 100, 2)} to ${pct(T.vs_equal.hi * 100, 2)} (one-sided p ${T.vs_equal.p.toFixed(2)}, ${T.vs_equal.n} months). Over ${esc(idx(m))}: ${pct(T.vs_index.mean * 100, 2)}, ${pct(T.vs_index.lo * 100, 2)} to ${pct(T.vs_index.hi * 100, 2)} (p ${T.vs_index.p.toFixed(3)}). It beat ${pct(T.random.beats * 100, 0, false)} of ${T.random.runs} random portfolios run under the same filters and sizes. It is called an edge only when it leads the equal list, the index and 95% of random portfolios, each beyond luck.</p>
        <p class="muted">${m.family} rules in the family, ${m.kept} kept each December by return for risk after charges, at least 36 months of history before the first choice, turnover ${S.bot.turnover.toFixed(1)}× a year. The procedure was fixed before this test was run, but an earlier version of the bot had already been tested on some of the same years.</p></section>
      <p class="footnote">${esc(t('c.notAdvice'))}</p>`;
    loadHistory(market).then(h => { if (!dead) for (const el of v.querySelectorAll('[data-path]')) { const c = h.syms.find(s => s.sym === el.dataset.path)?.c.slice(-37).filter(Boolean); if (c?.length === 37) { const g = c[36] / c[0] - 1; el.innerHTML = sparkSVG(c, g >= 0, 240, 64) + `<span class="small">${esc(t('fv.3y', {n: pct(g * 100, 0)}))}</span>`; } } }).catch(() => {});
    bindLines(v.querySelector('[data-lines]'), series(m), x => cash(x, m));
  }).catch(e => { console.error(e); if (!dead) v.querySelector('#fv').innerHTML = empty(esc(t('home.noData')), 'wifi'); });
  draw();
  onSeg(v, 'mk', x => { market = x; draw(); });
  return () => { dead = true; };
}
