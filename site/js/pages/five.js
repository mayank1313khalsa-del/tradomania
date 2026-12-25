// Top five: what the Tradomania Five bot ranks highest, why, and how its rule really did after costs.
import {t, add, tri} from '../core/i18n.js';
import {settings} from '../core/store.js';
import {esc, pct} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {seg, onSeg, empty, skel} from '../ui/dom.js';
import {dmy} from '../ui/stage.js';
import {loadFive} from '../core/five.js';

add({
  'fv.sub': ['A slow, rules-only bot. Once a month it ranks every name by past strength and keeps five. No feelings, no tips.', 'धीमा, सिर्फ़ नियमों पर चलने वाला बॉट। महीने में एक बार पिछली मज़बूती से रैंक करता है और पाँच रखता है। न भावना, न टिप।', 'Slow, sirf rules pe chalne wala bot. Mahine mein ek baar pichhli strength se rank karta hai aur paanch rakhta hai. Na feelings, na tips.'],
  'fv.asof': ['The list as it stood on {d}. Not a list of things to buy.', '{d} की सूची। ख़रीदने की सूची नहीं।', '{d} ki list. Kharidne ki list nahi.'],
  'fv.lag': ['Indian names appear at least 30 days late, because SEBI does not let unregistered educational sites use newer prices this way.', 'भारतीय नाम कम से कम 30 दिन देरी से आते हैं, क्योंकि SEBI बिना पंजीकरण वाली शैक्षणिक साइटों को नए भाव ऐसे इस्तेमाल नहीं करने देता।', 'Indian naam kam se kam 30 din late aate hain, kyunki SEBI bina registration wali educational sites ko naye prices aise use nahi karne deta.'],
  'fv.none': ['No coin passed the bot\'s own trend check on {d}, so the list is empty. Staying out is one of its rules.', '{d} को कोई कॉइन बॉट की ट्रेंड जाँच में पास नहीं हुआ, इसलिए सूची खाली है। बाहर रहना भी इसका नियम है।', '{d} ko koi coin bot ke trend check mein pass nahi hua, isliye list khaali hai. Bahar rehna bhi iska rule hai.'],
  'fv.v.mom12': ['12-month strength', '12 महीने की मज़बूती', '12 mahine ki strength'], 'fv.v.mom6': ['6-month strength', '6 महीने की मज़बूती', '6 mahine ki strength'],
  'fv.v.calm': ['Calmness', 'शांत चाल', 'Shaant chaal'], 'fv.v.near_high': ['Near its high', 'हाई के पास', 'High ke paas'],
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
  'fv.variant': ['Five versions competed on earlier years only', 'पाँच संस्करणों ने सिर्फ़ पुराने सालों पर मुक़ाबला किया', 'Paanch versions ne sirf purane saalon pe compete kiya']
});
const HOW = [
  ['ai', ['It ranks', 'रैंक करता है', 'Rank karta hai'], ['On the last trading day of each month it compares every name\'s 12-month and 6-month move, skipping the latest month.', 'हर महीने के आख़िरी कारोबारी दिन हर नाम की 12 और 6 महीने की चाल की तुलना, सबसे ताज़ा महीना छोड़कर।', 'Har mahine ke last trading day pe har naam ki 12 aur 6 mahine ki move compare karta hai, latest mahina chhodkar.']],
  ['shield', ['It can say no', 'मना कर सकता है', 'Mana kar sakta hai'], ['A name that fell over the past year is refused, even if a place stays empty.', 'पिछले साल गिरा नाम नहीं लिया जाता, चाहे जगह खाली रहे।', 'Pichhle saal gira naam nahi liya jaata, chahe jagah khaali rahe.']],
  ['scale', ['It splits evenly', 'बराबर बाँटता है', 'Barabar baantta hai'], ['Up to five names, a fifth of the money each, checked again a month later.', 'अधिकतम पाँच नाम, हर एक में पाँचवाँ हिस्सा, एक महीने बाद फिर जाँच।', 'Max paanch naam, har ek mein paanchva hissa, ek mahine baad phir check.']]
];
const COL = {bot: 'var(--cy)', equal: 'var(--am)', index: 'var(--text3)'};
const mon = m => new Date(m + '-15T12:00:00Z').toLocaleDateString('en-IN', {month: 'short', year: 'numeric', timeZone: 'UTC'});
const cap = m => m.market === 'india' ? '₹1,00,000' : '1,000 USD';
const cash = (v, m) => m.market === 'india' ? '₹' + Math.round(v).toLocaleString('en-IN') : Math.round(v).toLocaleString('en-US') + ' USD';

function chart(m) {
  const keys = ['equal', 'index', 'bot'], W = 720, H = 300, L = 8, R = 76, T = 10, B = 26, n = m.curves.bot.length;
  const all = keys.flatMap(k => m.curves[k].map(p => p[1])), base = m.curves.bot[0][1];
  const lo = Math.floor(Math.log2(Math.min(...all) / base)), hi = Math.ceil(Math.log2(Math.max(...all) / base));
  const X = i => L + i / (n - 1) * (W - L - R), Y = v => T + (hi - Math.log2(v / base)) / (hi - lo) * (H - T - B);
  const grid = Array.from({length: hi - lo + 1}, (_, i) => lo + i).map(p => `<line x1="${L}" x2="${W - R}" y1="${Y(base * 2 ** p)}" y2="${Y(base * 2 ** p)}" stroke="var(--line)"/><text x="${W - R + 6}" y="${Y(base * 2 ** p) + 4}">${esc(cash(base * 2 ** p, m))}</text>`).join('');
  const years = m.curves.bot.map((p, i) => [p[0], i]).filter(([d], i, a) => i && d.slice(0, 4) !== a[i - 1][0].slice(0, 4)).filter((_, i) => i % 2 === 0);
  return `<div class="lines" id="fvchart"><div class="lkey">${['bot', 'equal', 'index'].map(k => `<span><i style="background:${COL[k]}"></i>${esc(k === 'index' ? idx(m) : t('fv.' + k))}</span>`).join('')}</div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('fv.chart', {c: cap(m)}))}">${grid}${years.map(([d, i]) => `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${d.slice(0, 4)}</text>`).join('')}
    ${keys.map(k => `<path class="ln" style="stroke:${COL[k]}" d="${m.curves[k].map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('')}"/>`).join('')}<line class="cross" y1="${T}" y2="${H - B}" stroke="var(--text3)" hidden/></svg><div class="ltip" hidden></div></div>`;
}
const idx = m => m.market === 'india' ? 'Nifty 50' : 'Bitcoin';
function hover(root, m) {
  const box = root.querySelector('#fvchart'), svg = box.querySelector('svg'), tip = box.querySelector('.ltip'), cross = box.querySelector('.cross'), n = m.curves.bot.length;
  svg.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 720, i = Math.max(0, Math.min(n - 1, Math.round((x - 8) / 636 * (n - 1)))), px = 8 + i / (n - 1) * 636;
    cross.removeAttribute('hidden'); cross.setAttribute('x1', px); cross.setAttribute('x2', px);
    tip.hidden = false; tip.innerHTML = `<b>${esc(dmy(m.curves.bot[i][0]))}</b>${['bot', 'equal', 'index'].map(k => `<div>${esc(k === 'index' ? idx(m) : t('fv.' + k))}: ${esc(cash(m.curves[k][i][1], m))}</div>`).join('')}`;
    const left = px / 720 * r.width; tip.style.left = Math.max(0, Math.min(r.width - tip.offsetWidth, left > r.width / 2 ? left - tip.offsetWidth - 10 : left + 10)) + 'px'; tip.style.top = '40px';
  });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('hidden', ''); });
}
export function render(v) {
  let market = settings().homeMarket === 'crypto' ? 'crypto' : 'india', dead = false;
  v.innerHTML = `<div class="pagehead"><div><h1>${esc(t('nav.five'))}</h1><p>${esc(t('fv.sub'))}</p></div>${seg('mk', [['india', esc(t('market.india'))], ['crypto', esc(t('market.crypto'))]], market)}</div><div id="fv">${skel(300)}</div>`;
  const draw = () => loadFive().then(d => {
    if (dead) return;
    const m = d.markets[market], T = m.test, S = T.stats, p = x => pct(x * 100, 1), bad = S.bot.cagr < S.equal.cagr;
    v.querySelector('#fv').innerHTML = `
      <p class="muted" style="margin-bottom:12px">${icon('clock')} ${esc(m.five.length ? t('fv.asof', {d: dmy(m.asof)}) : t('fv.none', {d: dmy(m.asof)}))} ${m.lag_days ? esc(t('fv.lag')) : ''}</p>
      <div class="fives" id="fivelist">${m.five.map((x, i) => `<div class="card fivecard" style="--i:${i}"><div class="rk">${i + 1}</div><h3 style="margin-top:10px">${esc(x.name)}</h3><div class="small muted">${esc(x.sector)}</div>
        ${Object.entries(x.votes).map(([k, val]) => `<div class="vote"><span>${esc(t('fv.v.' + k))}</span><span class="num">${x[k] != null && k.startsWith('mom') ? pct(x[k] * 100, 0) : ''}</span><u style="--v:${val}" role="img" aria-label="${esc(t('fv.beats', {n: Math.round(val * 100)}))}"></u><span class="faint" style="grid-column:1/-1">${esc(t('fv.beats', {n: Math.round(val * 100)}))}</span></div>`).join('')}</div>`).join('')}</div>
      <section class="section card" id="fvproof"><h2>${esc(t('fv.q'))}</h2><p style="font:650 clamp(24px,4vw,34px)/1.1 var(--display);margin:8px 0 10px" class="${m.edge ? '' : 'warn'}">${esc(t(m.edge ? 'fv.a.yes' : 'fv.a.no'))}</p>
        <p class="muted" style="max-width:70ch">${esc(t(bad ? 'fv.a.bad' : 'fv.a.in', {f: mon(T.from), l: mon(T.to), b: p(S.bot.cagr), e: p(S.equal.cagr), x: p(S.index.cagr), i: idx(m)}))}</p>
        <p class="small faint" style="max-width:70ch">${esc(t('fv.bias'))}</p>
        <h3 style="margin:20px 0 8px">${esc(t('fv.chart', {c: cap(m)}))}</h3>${chart(m)}<p class="small faint">${esc(t('fv.log'))}</p>
        <div class="scrollx"><table class="tbl4"><thead><tr><th></th><th>${esc(t('fv.t.cagr'))}</th><th>${esc(t('fv.t.dd'))}</th><th>${esc(t('fv.t.win'))}</th><th class="adv-only">${esc(t('fv.t.sh'))}</th></tr></thead><tbody>${['bot', 'equal', 'index'].map(k => `<tr><td>${esc(k === 'index' ? idx(m) : t('fv.' + k))}</td><td>${p(S[k].cagr)}</td><td>${p(-S[k].max_dd)}</td><td>${pct(S[k].win_months * 100, 0, false)}</td><td class="adv-only">${S[k].sharpe0.toFixed(2)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="section"><h2>${esc(t('fv.how'))}</h2><div class="steps3">${HOW.map(([ic, a, b]) => `<div class="card">${icon(ic)}<h3 style="margin:10px 0 4px">${esc(tri(a))}</h3><p class="muted small">${esc(tri(b))}</p></div>`).join('')}</div></section>
      <section class="section card elite-only"><h2>${esc(t('fv.stats'))}</h2>
        <p class="muted">Monthly lead over the equal-weight list: ${pct(T.vs_equal.mean * 100, 2)}, 90% interval ${pct(T.vs_equal.lo * 100, 2)} to ${pct(T.vs_equal.hi * 100, 2)} (one-sided p ${T.vs_equal.p.toFixed(2)}, ${T.vs_equal.n} months). It beat ${pct(T.random.beats * 100, 0, false)} of ${T.random.runs} random five-name portfolios run under the same rules; 95% is the bar for calling it an edge.</p>
        <h3 style="margin:14px 0 6px">${esc(t('fv.variant'))} (${mon(m.design.from)} – ${mon(m.design.to)})</h3>
        <div class="scrollx"><table class="tbl4"><thead><tr><th>Version</th><th>A year</th><th>Worst fall</th><th>Sharpe</th></tr></thead><tbody>${Object.entries(m.design.stats).map(([k, s]) => `<tr><td>${esc(k.replace(/_/g, ' + '))}${k === m.variant ? ' <span class="tag cy">chosen</span>' : ''}</td><td>${p(s.cagr)}</td><td>${p(-s.max_dd)}</td><td>${s.sharpe0.toFixed(2)}</td></tr>`).join('')}</tbody></table></div></section>
      <p class="footnote">${esc(t('c.notAdvice'))}</p>`;
    hover(v, m);
  }).catch(e => { console.error(e); if (!dead) v.querySelector('#fv').innerHTML = empty(esc(t('home.noData')), 'wifi'); });
  draw();
  onSeg(v, 'mk', x => { market = x; draw(); });
  return () => { dead = true; };
}
