// Learn: the academy index, the lesson player with interactive examples, quizzes and badges.
import {t, add, tri} from '../core/i18n.js';
import {esc, rng32, money, round, clamp} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {ringSVG, fillRings} from '../ui/charts.js';
import {rangeFill, toast} from '../ui/dom.js';
import {LESSONS, BADGES, EXAMPLE, learnState, saveLesson, badgeState} from '../content/lessons.js';
import {GLOSSARY, explainTerm} from '../content/glossary.js';
import {fillCosts} from '../core/fin.js';
import {istParts} from '../core/clock.js';
import {accounts} from '../core/paperctl.js';

add({
  'learn.begin': ['Start here', 'यहाँ से शुरू करें', 'Yahan se shuru karo'], 'learn.go': ['Carry on', 'आगे बढ़ें', 'Aage badho'],
  'learn.title': ['Learn the market', 'बाज़ार सीखें', 'Market seekho'],
  'learn.sub': ['Twelve short lessons with things to try. About 40 minutes in all. Nothing here uses real money.', 'बारह छोटे पाठ, आज़माने लायक चीज़ों के साथ। कुल लगभग 40 मिनट। यहाँ असली पैसा नहीं लगता।', 'Baarah chhote lessons, try karne layak cheezon ke saath. Total lagbhag 40 minute. Yahan real money nahi lagta.'],
  'learn.progress': ['{d} of {n} done', '{n} में से {d} पूरे', '{n} mein se {d} done'],
  'learn.badges': ['Badges', 'बैज', 'Badges'], 'learn.badges.s': ['Earned by learning and careful habits. Never by trading more or risking more.', 'सीखने और सावधान आदतों से मिलते हैं। ज़्यादा ट्रेड या ज़्यादा जोखिम से कभी नहीं।', 'Seekhne aur careful habits se milte hain. Zyada trade ya zyada risk se kabhi nahi.'],
  'learn.glossary': ['Glossary', 'शब्दकोश', 'Glossary'], 'learn.glossary.s': ['Every term the site uses, explained simply.', 'साइट के हर शब्द की आसान व्याख्या।', 'Site ke har word ki simple explanation.'],
  'learn.min': ['{n} min', '{n} मिनट', '{n} min'], 'learn.start': ['Start', 'शुरू करें', 'Shuru karo'], 'learn.review': ['Review', 'दोहराएँ', 'Review'],
  'learn.quiz': ['Check yourself', 'ख़ुद को जाँचें', 'Khud ko check karo'], 'learn.qn': ['Question {i} of {n}', '{n} में से प्रश्न {i}', 'Question {i} of {n}'],
  'learn.right': ['Right', 'सही', 'Sahi'], 'learn.wrong': ['Not quite', 'पूरी तरह सही नहीं', 'Bilkul sahi nahi'],
  'learn.finish': ['Finish lesson', 'पाठ पूरा करें', 'Lesson poora karo'],
  'learn.done': ['Lesson complete', 'पाठ पूरा हुआ', 'Lesson complete'], 'learn.score': ['You got {s} of {n} right.', '{n} में से {s} सही।', '{n} mein se {s} sahi.'],
  'learn.next': ['Next lesson', 'अगला पाठ', 'Agla lesson'], 'learn.back': ['All lessons', 'सभी पाठ', 'Saare lessons'],
  'learn.newBadge': ['New badge: {b}', 'नया बैज: {b}', 'Naya badge: {b}'],
  'learn.tryIt': ['Try it', 'आज़माएँ', 'Try karo'], 'learn.practise': ['Practise with paper money', 'नकली पैसे से अभ्यास करें', 'Paper money se practice karo'],
  'w.shares': ['Shares you own', 'आपके शेयर', 'Aapke shares'], 'w.ofCompany': ['of a company with 1,000 shares', '1,000 शेयरों वाली कंपनी का', '1,000 shares wali company ka'],
  'w.nse': ['NSE (Mon–Fri)', 'NSE (सोम–शुक्र)', 'NSE (Mon–Fri)'], 'w.cryptoAll': ['Crypto (every day)', 'क्रिप्टो (हर दिन)', 'Crypto (har din)'], 'w.now': ['Now', 'अभी', 'Abhi'],
  'w.buyN': ['Buy {n} at market', 'मार्केट पर {n} ख़रीदें', 'Market pe {n} kharido'], 'w.sellN': ['Sell {n} at market', 'मार्केट पर {n} बेचें', 'Market pe {n} becho'],
  'w.fillAt': ['Filled at an average of {p}.', 'औसत {p} पर भरा।', 'Average {p} pe fill hua.'], 'w.walk': ['Bigger than the best level, so part filled at a worse price.', 'सबसे अच्छे स्तर से बड़ा, इसलिए कुछ हिस्सा ख़राब भाव पर भरा।', 'Best level se bada, isliye kuch hissa bure price pe fill hua.'],
  'w.spread': ['Spread: {s}', 'स्प्रेड: {s}', 'Spread: {s}'], 'w.bid': ['Bids (buyers)', 'बिड (ख़रीदार)', 'Bids (buyers)'], 'w.ask': ['Asks (sellers)', 'आस्क (विक्रेता)', 'Asks (sellers)'],
  'w.open': ['Open', 'ओपन', 'Open'], 'w.high': ['High', 'हाई', 'High'], 'w.low': ['Low', 'लो', 'Low'], 'w.close': ['Close', 'क्लोज़', 'Close'],
  'w.candleUp': ['Green: closed {d} above the open.', 'हरा: ओपन से {d} ऊपर बंद।', 'Green: open se {d} upar band.'], 'w.candleDn': ['Red: closed {d} below the open.', 'लाल: ओपन से {d} नीचे बंद।', 'Red: open se {d} neeche band.'], 'w.candleFlat': ['Flat: closed where it opened.', 'बराबर: जहाँ खुला वहीं बंद।', 'Flat: jahan khula wahin band.'],
  'w.buy': ['Buy price', 'ख़रीद भाव', 'Buy price'], 'w.sell': ['Sell price', 'बिक्री भाव', 'Sell price'], 'w.qty': ['Quantity', 'मात्रा', 'Quantity'], 'w.product': ['Type', 'प्रकार', 'Type'],
  'w.gross': ['Before costs', 'लागत से पहले', 'Costs se pehle'], 'w.costs': ['Costs', 'लागत', 'Costs'], 'w.net': ['You keep', 'आपके हाथ', 'Aapke haath'],
  'w.stopPct': ['Stop below entry', 'एंट्री से नीचे स्टॉप', 'Entry se neeche stop'], 'w.gap': ['Add an overnight gap', 'रात का गैप जोड़ें', 'Raat ka gap jodo'],
  'w.stopped': ['Stopped out at {p} after {m} minutes: {l} a share.', '{m} मिनट बाद {p} पर स्टॉप लगा: प्रति शेयर {l}।', '{m} minute baad {p} pe stop laga: per share {l}.'],
  'w.gapFill': ['The price jumped past the stop, so it filled at {p}, worse than the stop at {s}.', 'भाव स्टॉप को लाँघ गया, इसलिए {p} पर भरा, स्टॉप {s} से ख़राब।', 'Price stop ko jump kar gaya, isliye {p} pe fill hua, stop {s} se bura.'],
  'w.notStopped': ['The stop was never touched. Closed the day at {p}.', 'स्टॉप कभी नहीं छुआ। दिन {p} पर बंद।', 'Stop kabhi touch nahi hua. Din {p} pe band.'],
  'w.targetPct': ['Target above entry', 'एंट्री से ऊपर टारगेट', 'Entry se upar target'],
  'w.targetHit': ['Target reached after {m} minutes.', '{m} मिनट बाद टारगेट पहुँचा।', '{m} minute baad target pahuncha.'], 'w.targetMiss': ['Not reached. The day closed at {p}.', 'नहीं पहुँचा। दिन {p} पर बंद।', 'Nahi pahuncha. Din {p} pe band.'],
  'w.risk': ['Risk (entry − stop)', 'जोखिम (एंट्री − स्टॉप)', 'Risk (entry − stop)'], 'w.reward': ['Reward (target − entry)', 'फ़ायदा (टारगेट − एंट्री)', 'Reward (target − entry)'],
  'w.rr': ['Reward-to-risk', 'रिवॉर्ड-टू-रिस्क', 'Reward-to-risk'], 'w.be': ['Break-even win rate', 'ब्रेक-ईवन जीत दर', 'Break-even win rate'], 'w.winrate': ['If you win this often', 'अगर इतनी बार जीतें', 'Agar itni baar jeeto'],
  'w.perTrade': ['Average per trade (before costs)', 'प्रति ट्रेड औसत (लागत से पहले)', 'Per trade average (costs se pehle)'],
  'w.calm': ['Calm', 'शांत', 'Shaant'], 'w.wild': ['Wild', 'तेज़', 'Tez'], 'w.stopHits': ['A 1% stop was hit on {p} of 200 made-up days', '200 काल्पनिक दिनों में से {p} पर 1% स्टॉप लगा', '200 made-up days mein se {p} pe 1% stop laga'],
  'w.limit': ['Your buy limit', 'आपकी बाय लिमिट', 'Aapki buy limit'], 'w.limitFill': ['Filled at {p} after {m} minutes.', '{m} मिनट बाद {p} पर भरा।', '{m} minute baad {p} pe fill hua.'], 'w.limitMiss': ['Never filled: the price did not come down to your limit.', 'कभी नहीं भरा: भाव आपकी लिमिट तक नहीं आया।', 'Kabhi fill nahi hua: price aapki limit tak nahi aaya.'],
  'w.mkt': ['A market order at the start would have paid about {p}.', 'शुरुआत में मार्केट ऑर्डर लगभग {p} देता।', 'Shuru mein market order lagbhag {p} deta.'],
  'w.paths': ['Replays', 'रीप्ले', 'Replays'], 'w.seed': ['Seed', 'सीड', 'Seed'], 'w.run': ['Run', 'चलाएँ', 'Chalao'],
  'w.mcNote': ['A made-up random model, not a real stock. Change the seed: the shares move, which is exactly why one simulation is not a forecast.', 'एक काल्पनिक रैंडम मॉडल, असली शेयर नहीं। सीड बदलें: प्रतिशत बदलते हैं, इसीलिए एक सिमुलेशन भविष्यवाणी नहीं है।', 'Ek made-up random model, real stock nahi. Seed badlo: percentages badalte hain, isiliye ek simulation forecast nahi hai.'],
  'w.tapFlip': ['Tap to see the better habit', 'बेहतर आदत देखने के लिए टैप करें', 'Better habit dekhne ke liye tap karo']
});

const MISTAKES = [
  [['No stop-loss', 'स्टॉप-लॉस नहीं', 'Stop-loss nahi'], ['Decide the stop before you enter, and place it with the order.', 'घुसने से पहले स्टॉप तय करें और ऑर्डर के साथ लगाएँ।', 'Entry se pehle stop decide karo aur order ke saath lagao.']],
  [['Position too big', 'पोज़िशन बहुत बड़ी', 'Position bahut badi'], ['Size each trade so a stop-out costs at most your max loss per trade.', 'हर ट्रेड इतना रखें कि स्टॉप लगने पर नुकसान आपकी सीमा से ज़्यादा न हो।', 'Har trade itna rakho ki stop lagne pe loss aapki limit se zyada na ho.']],
  [['Revenge trading', 'बदले की ट्रेडिंग', 'Revenge trading'], ['Respect a daily loss limit. When it is hit, stop for the day.', 'दैनिक नुकसान-सीमा मानें। लग जाए तो दिन भर के लिए रुकें।', 'Daily loss limit maano. Lag jaaye to din bhar ke liye ruko.']],
  [['Chasing a move', 'चाल का पीछा', 'Move ka peechha'], ['If the price has run far past your plan, skip it. There is always another setup.', 'भाव योजना से बहुत आगे निकल गया हो तो छोड़ दें। दूसरा मौक़ा हमेशा आता है।', 'Price plan se bahut aage nikal gaya ho to chhod do. Doosra mauka hamesha aata hai.']],
  [['Ignoring costs', 'लागत को अनदेखा करना', 'Costs ignore karna'], ['Count brokerage, taxes and the spread before deciding a trade is worth it.', 'ट्रेड लायक है या नहीं, तय करने से पहले ब्रोकरेज, टैक्स और स्प्रेड गिनें।', 'Trade worth hai ya nahi, decide karne se pehle brokerage, tax aur spread gino.']],
  [['Overtrading', 'ज़रूरत से ज़्यादा ट्रेडिंग', 'Overtrading'], ['Set a maximum number of trades per day. Fewer, planned trades beat many impulsive ones.', 'प्रति दिन अधिकतम ट्रेड तय करें। कम, योजनाबद्ध ट्रेड कई जल्दबाज़ ट्रेडों से बेहतर हैं।', 'Din mein max trades set karo. Kam, planned trades kai jaldbaaz trades se better hain.']]
];

export function render(v, [id]) {
  if (id && LESSONS.find(l => l.id === id)) return player(v, LESSONS.find(l => l.id === id));
  return index(v);
}

function extraBadges() {
  try {
    const A = accounts(); let protectedTrade = false, journaled = false;
    for (const m of ['india', 'crypto', 'demo']) for (const tr of [...(A[m].trades || []), ...(A[m].archive || [])]) { if (tr.stop0) protectedTrade = true; if (tr.notes) journaled = true; }
    return {protectedTrade, journaled};
  } catch (e) { return {}; }
}

function index(v) {
  const st = learnState(), done = LESSONS.filter(l => st.done[l.id]).length, badges = badgeState(extraBadges());
  v.innerHTML = `
  <div class="pagehead"><div><h1>${esc(t('learn.title'))}</h1><p>${esc(t('learn.sub'))}</p></div>
    <div class="row" style="gap:12px">${ringSVG(done / LESSONS.length, 76, 'var(--vi)', Math.round(done / LESSONS.length * 100) + '%')}<span class="small muted">${esc(t('learn.progress', {d: done, n: LESSONS.length}))}</span></div></div>
  <ol class="track12">${LESSONS.map((l, i) => { const next = !st.done[l.id] && LESSONS.findIndex(x => !st.done[x.id]) === i; return `<li class="${st.done[l.id] ? 'done' : next ? 'next' : ''}"><a href="#/learn/${l.id}"><i class="node" aria-hidden="true">${st.done[l.id] ? icon('check') : ''}</i><span class="small faint">${i + 1} · ${esc(t('learn.min', {n: l.mins}))}</span><b>${esc(tri(l.title))}</b><span class="small muted">${esc(tri(l.blurb))}</span>${next ? `<span class="btn sun sm">${esc(t(done ? 'learn.go' : 'learn.begin'))}${icon('right')}</span>` : ''}</a></li>`; }).join('')}</ol>
  <section class="section"><h2>${esc(t('learn.badges'))}</h2><p class="small muted">${esc(t('learn.badges.s'))}</p>
    <div class="row" style="gap:14px;margin-top:10px">${badges.map(b => `<div class="badge ${b.on ? 'on' : ''}" title="${esc(tri(b.desc))}"><div class="b">${icon(b.icon)}</div><b style="color:var(--text)">${esc(tri(b.name))}</b><span>${esc(tri(b.desc))}</span></div>`).join('')}</div></section>
  <section class="section"><h2>${esc(t('learn.glossary'))}</h2><p class="small muted">${esc(t('learn.glossary.s'))}</p>
    <div class="chips" style="margin-top:10px">${Object.entries(GLOSSARY).map(([k, g]) => `<button class="chip" data-term="${k}">${esc(tri(g.n))}</button>`).join('')}</div></section>`;
  fillRings(v);
}

function player(v, L) {
  const slides = L.slides, n = slides.length;
  let i = 0, q = 0, score = 0, phase = 'slides', cleanup = null;
  const paint = () => {
    if (cleanup) { cleanup(); cleanup = null; }
    const step = phase === 'slides' ? i : n + q, total = n + L.quiz.length;
    v.innerHTML = `<div class="player stack">
      <div class="row between"><a class="linkbtn" href="#/learn">${icon('left')}${esc(t('learn.back'))}</a><span class="small faint row" style="gap:6px">${icon(L.icon)}${esc(tri(L.title))}</span></div>
      <div class="onb" style="position:static;background:none;overflow:visible"><div class="progress">${Array.from({length: total + 1}, (_, k) => `<i class="${k <= step ? 'on' : ''}"></i>`).join('')}</div></div>
      <div class="card slide" id="slide"></div></div>`;
    const el = v.querySelector('#slide');
    if (phase === 'slides') {
      const s = slides[i];
      el.innerHTML = `<h2>${esc(tri(s.h))}</h2><p style="font-size:16px;line-height:1.65;margin-top:10px">${esc(tri(s.p))}</p>${s.widget ? `<div class="card flat" style="margin-top:12px"><div class="row between" style="margin-bottom:8px"><b>${icon('play')} ${esc(t('learn.tryIt'))}</b><span class="tag am">${esc(tri(EXAMPLE))}</span></div><div id="w"></div></div>` : ''}
        <div class="row" style="justify-content:flex-end;margin-top:16px">${i ? `<button class="btn ghost" data-a="prev">${icon('left')}${esc(t('c.back'))}</button>` : ''}<button class="btn primary" data-a="next">${esc(t('c.next'))}${icon('right')}</button></div>`;
      if (s.widget) cleanup = WIDGETS[s.widget](el.querySelector('#w'));
    } else if (phase === 'quiz') {
      const Q = L.quiz[q];
      el.innerHTML = `<p class="small muted" role="status" style="margin:0">${esc(t('learn.quiz'))}: ${esc(t('learn.qn', {i: q + 1, n: L.quiz.length}))}</p><h2 style="margin-top:6px">${esc(tri(Q.q))}</h2>
        <div class="quiz" role="group">${Q.a.map((a, k) => `<button data-k="${k}">${esc(tri(a))}</button>`).join('')}</div><div id="why" aria-live="polite"></div>`;
      el.querySelector('.quiz').addEventListener('click', e => {
        const b = e.target.closest('[data-k]'); if (!b || el.querySelector('.quiz').dataset.done) return;
        el.querySelector('.quiz').dataset.done = 1;
        const k = +b.dataset.k, ok = k === Q.right; if (ok) score++;
        for (const x of el.querySelectorAll('.quiz button')) { x.setAttribute('aria-disabled', 'true'); if (+x.dataset.k === Q.right) x.classList.add('right'); }
        if (!ok) b.classList.add('wrong');
        el.querySelector('#why').innerHTML = `<div class="banner ${ok ? 'ok' : 'warn'}" style="margin-top:12px">${icon(ok ? 'check' : 'info')}<div><b>${esc(t(ok ? 'learn.right' : 'learn.wrong'))}</b> ${esc(tri(Q.why))}</div></div>
          <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn primary" data-a="qnext" autofocus>${esc(t(q === L.quiz.length - 1 ? 'learn.finish' : 'c.next'))}${icon('right')}</button></div>`;
        el.querySelector('[data-a=qnext]').focus();
      });
    } else {
      const before = badgeState(extraBadges()).filter(b => b.on).map(b => b.id);
      saveLesson(L.id, score);
      const after = badgeState(extraBadges()), fresh = after.filter(b => b.on && !before.includes(b.id));
      for (const b of fresh) toast(esc(t('learn.newBadge', {b: tri(b.name)})), 'ok', 5000);
      const next = LESSONS[LESSONS.indexOf(L) + 1];
      el.innerHTML = `<div style="text-align:center;padding:10px 0"><div class="lesson" style="justify-content:center"><div class="ico">${icon(L.icon)}</div></div><h2 style="margin-top:8px">${esc(t('learn.done'))}</h2><p class="muted">${esc(t('learn.score', {s: score, n: L.quiz.length}))}</p>
        ${fresh.length ? `<div class="row" style="justify-content:center;gap:14px;margin:12px 0">${fresh.map(b => `<div class="badge on"><div class="b">${icon(b.icon)}</div><b style="color:var(--text)">${esc(tri(b.name))}</b></div>`).join('')}</div>` : ''}
        <div class="row" style="justify-content:center;margin-top:14px"><a class="btn ghost" href="#/learn">${esc(t('learn.back'))}</a>${next ? `<a class="btn primary" href="#/learn/${next.id}">${esc(t('learn.next'))}${icon('right')}</a>` : `<a class="btn primary" href="#/trade/demo">${esc(t('learn.practise'))}</a>`}</div></div>`;
    }
  };
  v.addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'next') { if (i < n - 1) i++; else phase = 'quiz'; paint(); scrollTo({top: 0}); }
    if (a === 'prev') { i = Math.max(0, i - 1); paint(); }
    if (a === 'qnext') { if (q < L.quiz.length - 1) q++; else phase = 'end'; paint(); }
  });
  paint();
  return () => { if (cleanup) cleanup(); };
}

// ---------------------------------------------------------------- interactive examples (made-up numbers, always labelled)
const W = 560, H = 200;
const sl = (id, label, min, max, step, val, suffix = '') => `<label class="field" style="margin-top:8px"><span class="row between"><span>${esc(label)}</span><b class="num" id="${id}v">${val}${suffix}</b></span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"></label>`;
const bindRange = (root, id, fn) => { const el = root.querySelector('#' + id); const f = () => { rangeFill(el); fn(+el.value); }; el.addEventListener('input', f); f(); return el; };
const pathSVG = (pts, lo, hi, col = 'var(--cy)') => { const X = i => i / (pts.length - 1) * (W - 70), Y = p => 10 + (hi - p) / (hi - lo) * (H - 30); return {d: pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p).toFixed(1)).join(''), X, Y, col}; };
function examplePath(seed, n = 75, start = 100, vol = 0.004, drift = 0.0002, gapAt = null, gap = 0) {
  const r = rng32(seed), out = [start]; let p = start;
  const g = () => { let u = 0, w = 0; while (!u) u = r(); while (!w) w = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
  for (let i = 1; i < n; i++) { p *= Math.exp(drift + vol * g()); if (gapAt === i) p *= 1 + gap; out.push(p); }
  return out;
}
const inr = v => money(v, 'INR', {d: 2});
export const WIDGETS = {
  ownership(el) {
    el.innerHTML = sl('own', t('w.shares'), 1, 1000, 1, 50) + `<div class="row" style="gap:16px;margin-top:10px"><svg viewBox="0 0 200 200" width="140" height="140" id="grid" aria-hidden="true"></svg><div><div class="big" id="ownp">5%</div><div class="small muted">${esc(t('w.ofCompany'))}</div></div></div>`;
    bindRange(el, 'own', v => {
      el.querySelector('#ownv').textContent = v; el.querySelector('#ownp').textContent = round(v / 10, 1) + '%';
      el.querySelector('#grid').innerHTML = Array.from({length: 100}, (_, k) => `<rect x="${(k % 10) * 20 + 1}" y="${Math.floor(k / 10) * 20 + 1}" width="18" height="18" rx="4" fill="${k < Math.round(v / 10) ? 'var(--em)' : 'var(--surface3)'}"/>`).join('');
    });
  },
  clock24(el) {
    const draw = () => {
      const now = istParts(), x = m => 10 + m / 1440 * (W - 20);
      el.innerHTML = `<svg viewBox="0 0 ${W} 120" width="100%" role="img" aria-label="NSE hours vs crypto 24/7">
        ${[0, 360, 720, 1080, 1440].map(m => `<text x="${x(m)}" y="112" font-size="11" fill="var(--text3)" text-anchor="middle">${String(m / 60).padStart(2, '0')}:00</text>`).join('')}
        <text x="10" y="18" font-size="12" fill="var(--text2)">${esc(t('w.nse'))} · IST</text><rect x="10" y="24" width="${W - 20}" height="18" rx="9" fill="var(--surface3)"/><rect x="${x(555)}" y="24" width="${x(930) - x(555)}" height="18" rx="9" fill="var(--cy)"/>
        <text x="10" y="64" font-size="12" fill="var(--text2)">${esc(t('w.cryptoAll'))}</text><rect x="10" y="70" width="${W - 20}" height="18" rx="9" fill="var(--am)"/>
        <line x1="${x(now.min)}" x2="${x(now.min)}" y1="18" y2="96" stroke="var(--text)" stroke-width="2"/><text x="${x(now.min)}" y="104" font-size="11" fill="var(--text)" text-anchor="middle">${esc(t('w.now'))}</text></svg>`;
    };
    draw(); const tm = setInterval(draw, 30000); return () => clearInterval(tm);
  },
  orderbook(el) {
    const asks = [[100.20, 400], [100.15, 300], [100.10, 500]], bids = [[100.00, 400], [99.95, 700], [99.90, 900]];
    el.innerHTML = `<div class="grid g2"><div><div class="small faint">${esc(t('w.ask'))}</div>${asks.map(([p, q]) => `<div class="row between num"><span class="dn">${inr(p)}</span><span class="faint">${q}</span></div>`).join('')}
      <div class="divider" style="margin:6px 0"></div><div class="small faint">${esc(t('w.bid'))}</div>${bids.map(([p, q]) => `<div class="row between num"><span class="up">${inr(p)}</span><span class="faint">${q}</span></div>`).join('')}
      <p class="small muted" style="margin-top:8px">${esc(t('w.spread', {s: inr(0.10)}))}</p></div>
      <div class="stack" style="gap:8px"><button class="btn sm" data-o="buy100">${esc(t('w.buyN', {n: 100}))}</button><button class="btn sm" data-o="sell100">${esc(t('w.sellN', {n: 100}))}</button><button class="btn sm" data-o="buy700">${esc(t('w.buyN', {n: 700}))}</button><div id="obr" class="small" aria-live="polite"></div></div></div>`;
    el.addEventListener('click', e => {
      const o = e.target.closest('[data-o]')?.dataset.o; if (!o) return;
      const side = o.startsWith('buy') ? 'buy' : 'sell', qty = +o.replace(/\D/g, ''), book = side === 'buy' ? [...asks].reverse() : bids;
      let left = qty, cost = 0; for (const [p, q] of book) { const take = Math.min(q, left); cost += take * p; left -= take; if (!left) break; }
      el.querySelector('#obr').innerHTML = `<div class="banner info">${icon('info')}<div>${esc(t('w.fillAt', {p: inr(cost / qty)}))}${qty > 500 ? ' ' + esc(t('w.walk')) : ''}</div></div>`;
    });
  },
  candle(el) {
    const st = {o: 100, h: 104, l: 97, c: 102};
    el.innerHTML = `<div class="grid g2"><svg viewBox="0 0 160 200" height="200" id="cd" aria-hidden="true"></svg><div>${sl('co', t('w.open'), 90, 110, 0.5, st.o)}${sl('ch', t('w.high'), 90, 115, 0.5, st.h)}${sl('cl', t('w.low'), 85, 110, 0.5, st.l)}${sl('cc', t('w.close'), 90, 110, 0.5, st.c)}</div></div><p class="small" id="cdt" aria-live="polite" style="margin-top:8px"></p>`;
    const draw = () => {
      st.h = Math.max(st.h, st.o, st.c); st.l = Math.min(st.l, st.o, st.c);
      for (const k of ['o', 'h', 'l', 'c']) { const inp = el.querySelector('#c' + k); inp.value = st[k]; rangeFill(inp); el.querySelector('#c' + k + 'v').textContent = st[k]; }
      const Y = p => 10 + (115 - p) / 30 * 180, up = st.c >= st.o, col = st.c === st.o ? 'var(--text2)' : up ? 'var(--em)' : 'var(--rd)';
      el.querySelector('#cd').innerHTML = `<line x1="80" x2="80" y1="${Y(st.h)}" y2="${Y(st.l)}" stroke="${col}" stroke-width="3"/><rect x="55" y="${Y(Math.max(st.o, st.c))}" width="50" height="${Math.max(2, Math.abs(Y(st.o) - Y(st.c)))}" rx="4" fill="${col}"/>
        <text x="112" y="${Y(st.h) + 4}" font-size="11" fill="var(--text2)">H ${st.h}</text><text x="112" y="${Y(st.l) + 4}" font-size="11" fill="var(--text2)">L ${st.l}</text>`;
      const d = round(Math.abs(st.c - st.o), 2);
      el.querySelector('#cdt').textContent = st.c === st.o ? t('w.candleFlat') : t(up ? 'w.candleUp' : 'w.candleDn', {d: inr(d)});
    };
    for (const k of ['o', 'h', 'l', 'c']) el.querySelector('#c' + k).addEventListener('input', e => { st[k] = +e.target.value; draw(); });
    draw();
  },
  pnl(el) {
    el.innerHTML = `<div class="grid g2"><label class="field">${esc(t('w.buy'))}<input class="input" type="number" step="0.05" id="pb" value="250"></label><label class="field">${esc(t('w.sell'))}<input class="input" type="number" step="0.05" id="ps" value="256"></label>
      <label class="field">${esc(t('w.qty'))}<input class="input" type="number" step="1" min="1" id="pq" value="20"></label><label class="field">${esc(t('w.product'))}<select class="input" id="pp"><option value="intraday">Intraday</option><option value="delivery">Delivery</option></select></label></div>
      <div class="tiles" style="margin-top:12px" id="pr" aria-live="polite"></div><div class="formula" style="margin-top:10px" id="pf"></div>`;
    const draw = () => {
      const b = +el.querySelector('#pb').value, s = +el.querySelector('#ps').value, q = Math.max(0, Math.floor(+el.querySelector('#pq').value)), pr = el.querySelector('#pp').value;
      const cb = fillCosts({market: 'india', product: pr, side: 'buy', qty: q, price: b}), cs = fillCosts({market: 'india', product: pr, side: 'sell', qty: q, price: s});
      const gross = (s - b) * q, costs = cb.total + cs.total, net = gross - costs;
      el.querySelector('#pr').innerHTML = `<div class="tile"><div class="small muted">${esc(t('w.gross'))}</div><div class="v num ${gross >= 0 ? 'up' : 'dn'}">${money(gross, 'INR', {sign: true})}</div></div><div class="tile"><div class="small muted">${esc(t('w.costs'))}</div><div class="v num">${money(costs, 'INR')}</div></div><div class="tile"><div class="small muted">${esc(t('w.net'))}</div><div class="v num ${net >= 0 ? 'up' : 'dn'}">${money(net, 'INR', {sign: true})}</div></div>`;
      el.querySelector('#pf').innerHTML = `(<b>${s}</b> − <b>${b}</b>) × <b>${q}</b> = ${money(gross, 'INR')}\nbrokerage ${money(cb.brokerage + cs.brokerage, 'INR')} · STT ${money(cb.stt + cs.stt, 'INR')} · exchange+SEBI ${money(cb.exchange + cs.exchange + cb.sebi + cs.sebi, 'INR')} · stamp ${money(cb.stamp, 'INR')} · GST ${money(cb.gst + cs.gst, 'INR')}${cs.dp ? ' · DP ' + money(cs.dp, 'INR') : ''}`;
    };
    el.addEventListener('input', draw); draw();
  },
  stoploss(el) {
    let pct = 1, gap = false;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" id="sv" role="img" aria-label="example price path"></svg>${sl('sp', t('w.stopPct'), 0.3, 3, 0.1, pct, '%')}
      <label class="row" style="margin-top:8px;gap:10px"><span class="switch"><input type="checkbox" id="sg"><span></span></span>${esc(t('w.gap'))}</label><p class="small" id="st" aria-live="polite" style="margin-top:8px"></p>`;
    const draw = () => {
      const pts = examplePath(7, 75, 100, 0.0035, 0.0001, gap ? 40 : null, gap ? -0.035 : 0), stop = 100 * (1 - pct / 100);
      const lo = Math.min(...pts, stop) - 0.5, hi = Math.max(...pts) + 0.5, P = pathSVG(pts, lo, hi);
      let hit = -1; for (let k = 1; k < pts.length; k++) if (pts[k] <= stop) { hit = k; break; }
      const fill = hit > 0 ? (gap && hit === 40 ? pts[40] : stop) : null;
      el.querySelector('#sv').innerHTML = `<path d="${P.d}" fill="none" stroke="var(--cy)" stroke-width="2"/><line x1="0" x2="${W - 70}" y1="${P.Y(100)}" y2="${P.Y(100)}" stroke="var(--text3)" stroke-dasharray="4 4"/><text x="${W - 66}" y="${P.Y(100) + 4}" font-size="11" fill="var(--text2)">Entry 100</text>
        <line x1="0" x2="${W - 70}" y1="${P.Y(stop)}" y2="${P.Y(stop)}" stroke="var(--rd)" stroke-dasharray="6 5"/><text x="${W - 66}" y="${P.Y(stop) + 4}" font-size="11" fill="var(--rd)">Stop ${stop.toFixed(2)}</text>
        ${hit > 0 ? `<circle cx="${P.X(hit)}" cy="${P.Y(fill)}" r="6" fill="none" stroke="var(--rd)" stroke-width="2.5"/>` : ''}`;
      el.querySelector('#st').textContent = hit > 0 ? (gap && hit === 40 && pts[40] < stop ? t('w.gapFill', {p: inr(pts[40]), s: inr(stop)}) : t('w.stopped', {p: inr(stop), m: hit * 5, l: inr(stop - 100)})) : t('w.notStopped', {p: inr(pts[pts.length - 1])});
    };
    bindRange(el, 'sp', v => { pct = v; el.querySelector('#spv').textContent = v + '%'; draw(); });
    el.querySelector('#sg').addEventListener('change', e => { gap = e.target.checked; draw(); });
  },
  target(el) {
    let pct = 1.5;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" id="tv" role="img" aria-label="example price path"></svg>${sl('tp', t('w.targetPct'), 0.3, 4, 0.1, pct, '%')}<p class="small" id="tt" aria-live="polite" style="margin-top:8px"></p>`;
    const pts = examplePath(23, 75, 100, 0.0032, 0.0003);
    const draw = () => {
      const tg = 100 * (1 + pct / 100), lo = Math.min(...pts) - 0.5, hi = Math.max(...pts, tg) + 0.5, P = pathSVG(pts, lo, hi);
      let hit = -1; for (let k = 1; k < pts.length; k++) if (pts[k] >= tg) { hit = k; break; }
      el.querySelector('#tv').innerHTML = `<path d="${P.d}" fill="none" stroke="var(--cy)" stroke-width="2"/><line x1="0" x2="${W - 70}" y1="${P.Y(100)}" y2="${P.Y(100)}" stroke="var(--text3)" stroke-dasharray="4 4"/><text x="${W - 66}" y="${P.Y(100) + 4}" font-size="11" fill="var(--text2)">Entry 100</text>
        <line x1="0" x2="${W - 70}" y1="${P.Y(tg)}" y2="${P.Y(tg)}" stroke="var(--em)" stroke-dasharray="6 5"/><text x="${W - 66}" y="${P.Y(tg) + 4}" font-size="11" fill="var(--em)">Target ${tg.toFixed(2)}</text>${hit > 0 ? `<circle cx="${P.X(hit)}" cy="${P.Y(tg)}" r="6" fill="none" stroke="var(--em)" stroke-width="2.5"/>` : ''}`;
      el.querySelector('#tt').textContent = hit > 0 ? t('w.targetHit', {m: hit * 5}) : t('w.targetMiss', {p: inr(pts[pts.length - 1])});
    };
    bindRange(el, 'tp', v => { pct = v; el.querySelector('#tpv').textContent = v + '%'; draw(); });
  },
  riskreward(el) {
    let r = 2, w = 6, p = 40;
    el.innerHTML = `${sl('rr1', t('w.risk'), 0.5, 10, 0.5, r, '')}${sl('rr2', t('w.reward'), 0.5, 20, 0.5, w, '')}${sl('rr3', t('w.winrate'), 5, 95, 1, p, '%')}<div class="tiles" style="margin-top:12px" id="rro" aria-live="polite"></div>`;
    const draw = () => {
      const rr = w / r, be = 100 / (1 + rr), ev = p / 100 * rr - (1 - p / 100);
      el.querySelector('#rro').innerHTML = `<div class="tile"><div class="small muted">${esc(t('w.rr'))}</div><div class="v num">${rr.toFixed(2)}</div></div><div class="tile"><div class="small muted">${esc(t('w.be'))}</div><div class="v num">${be.toFixed(0)}%</div></div><div class="tile"><div class="small muted">${esc(t('w.perTrade'))}</div><div class="v num ${ev >= 0 ? 'up' : 'dn'}">${ev >= 0 ? '+' : '−'}${Math.abs(ev).toFixed(2)}R</div></div>`;
    };
    bindRange(el, 'rr1', x => { r = x; el.querySelector('#rr1v').textContent = '₹' + x; draw(); });
    bindRange(el, 'rr2', x => { w = x; el.querySelector('#rr2v').textContent = '₹' + x; draw(); });
    bindRange(el, 'rr3', x => { p = x; el.querySelector('#rr3v').textContent = x + '%'; draw(); });
  },
  volatility(el) {
    const run = vol => { let hits = 0; for (let d = 0; d < 200; d++) { const pts = examplePath(1000 + d, 75, 100, vol, 0); if (pts.some(x => x <= 99)) hits++; } return hits; };
    const calm = examplePath(5, 75, 100, 0.0012, 0), wild = examplePath(5, 75, 100, 0.0045, 0);
    const lo = Math.min(...calm, ...wild) - 0.3, hi = Math.max(...calm, ...wild) + 0.3, A = pathSVG(calm, lo, hi), B = pathSVG(wild, lo, hi);
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="calm and wild example paths"><path d="${A.d}" fill="none" stroke="var(--em)" stroke-width="2"/><path d="${B.d}" fill="none" stroke="var(--am)" stroke-width="2"/>
      <line x1="0" x2="${W - 70}" y1="${A.Y(99)}" y2="${A.Y(99)}" stroke="var(--rd)" stroke-dasharray="6 5"/><text x="${W - 66}" y="${A.Y(99) + 4}" font-size="11" fill="var(--rd)">−1%</text></svg>
      <div class="legend"><span><i style="background:var(--em)"></i>${esc(t('w.calm'))}: ${esc(t('w.stopHits', {p: run(0.0012)}))}</span><span><i style="background:var(--am)"></i>${esc(t('w.wild'))}: ${esc(t('w.stopHits', {p: run(0.0045)}))}</span></div>`;
  },
  orders(el) {
    let lim = 99.4;
    const pts = examplePath(11, 75, 100, 0.003, -0.0001);
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" id="ov" role="img" aria-label="example price path"></svg>${sl('ol', t('w.limit'), 97, 100, 0.1, lim)}<p class="small" id="ot" aria-live="polite" style="margin-top:8px"></p><p class="small muted">${esc(t('w.mkt', {p: inr(100 * 1.0005)}))}</p>`;
    const draw = () => {
      const lo = Math.min(...pts, lim) - 0.3, hi = Math.max(...pts) + 0.3, P = pathSVG(pts, lo, hi);
      let hit = -1; for (let k = 1; k < pts.length; k++) if (pts[k] <= lim) { hit = k; break; }
      el.querySelector('#ov').innerHTML = `<path d="${P.d}" fill="none" stroke="var(--cy)" stroke-width="2"/><line x1="0" x2="${W - 70}" y1="${P.Y(lim)}" y2="${P.Y(lim)}" stroke="var(--vi)" stroke-dasharray="6 5"/><text x="${W - 66}" y="${P.Y(lim) + 4}" font-size="11" fill="var(--vi)">Limit ${lim.toFixed(2)}</text>${hit > 0 ? `<circle cx="${P.X(hit)}" cy="${P.Y(lim)}" r="6" fill="none" stroke="var(--vi)" stroke-width="2.5"/>` : ''}`;
      el.querySelector('#ot').textContent = hit > 0 ? t('w.limitFill', {p: inr(lim), m: hit * 5}) : t('w.limitMiss');
    };
    bindRange(el, 'ol', x => { lim = x; el.querySelector('#olv').textContent = x.toFixed(1); draw(); });
  },
  montecarlo(el) {
    el.innerHTML = `<div class="row" style="gap:10px;align-items:flex-end"><label class="field">${esc(t('w.paths'))}<select class="input" id="mn"><option>100</option><option selected>1000</option><option>10000</option></select></label><label class="field">${esc(t('w.seed'))}<input class="input" type="number" id="ms" value="19" style="width:110px"></label><button class="btn primary" id="mr">${icon('dice')}${esc(t('w.run'))}</button></div>
      <svg viewBox="0 0 ${W} ${H}" width="100%" id="mv" role="img" aria-label="simulated paths" style="margin-top:10px"></svg><div class="oddsbar" id="mo" style="margin-top:8px"><i style="background:var(--em)"></i><i style="background:var(--rd)"></i><i style="background:var(--text3)"></i></div><div class="legend" id="ml"></div>
      <p class="small muted" style="margin-top:8px">${esc(t('w.mcNote'))}</p>`;
    const go = () => {
      const n = +el.querySelector('#mn').value, seed = Math.floor(+el.querySelector('#ms').value) || 1, r = rng32(seed);
      const g = () => { let u = 0, w = 0; while (!u) u = r(); while (!w) w = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
      let tf = 0, sf = 0; const keep = [];
      for (let k = 0; k < n; k++) { let p = 100, out = 0; const pts = [p]; for (let s = 0; s < 60; s++) { p *= Math.exp(0.0025 * g()); pts.push(p); if (p <= 99) { out = -1; break; } if (p >= 102) { out = 1; break; } } if (out > 0) tf++; else if (out < 0) sf++; if (k < 60) keep.push([pts, out]); }
      const X = i => i / 60 * (W - 70), Y = p => 10 + (103 - p) / 5 * (H - 30);
      el.querySelector('#mv').innerHTML = keep.map(([pts, o]) => `<path d="${pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(clamp(p, 98.5, 102.5)).toFixed(1)).join('')}" fill="none" stroke="${o > 0 ? 'var(--em)' : o < 0 ? 'var(--rd)' : 'var(--text3)'}" stroke-opacity=".5" stroke-width="1"/>`).join('') +
        `<line x1="0" x2="${W - 70}" y1="${Y(102)}" y2="${Y(102)}" stroke="var(--em)" stroke-dasharray="6 5"/><text x="${W - 66}" y="${Y(102) + 4}" font-size="11" fill="var(--em)">Target +2%</text><line x1="0" x2="${W - 70}" y1="${Y(99)}" y2="${Y(99)}" stroke="var(--rd)" stroke-dasharray="6 5"/><text x="${W - 66}" y="${Y(99) + 4}" font-size="11" fill="var(--rd)">Stop −1%</text>`;
      const bars = el.querySelectorAll('#mo i'); bars[0].style.width = tf / n * 100 + '%'; bars[1].style.width = sf / n * 100 + '%'; bars[2].style.width = (n - tf - sf) / n * 100 + '%';
      el.querySelector('#ml').innerHTML = `<span><i style="background:var(--em)"></i>${esc(t('w.tf'))} ${(tf / n * 100).toFixed(1)}%</span><span><i style="background:var(--rd)"></i>${esc(t('w.sf'))} ${(sf / n * 100).toFixed(1)}%</span><span><i style="background:var(--text3)"></i>${esc(t('w.nei'))} ${((n - tf - sf) / n * 100).toFixed(1)}%</span>`;
    };
    el.querySelector('#mr').addEventListener('click', go); go();
  },
  mistakes(el) {
    el.innerHTML = `<p class="small faint">${esc(t('w.tapFlip'))}</p><div class="grid g3">${MISTAKES.map(([a, b], k) => `<button class="card tight" data-m="${k}" aria-pressed="false" style="text-align:left;cursor:pointer;min-height:110px;font:inherit;color:inherit"><b class="dn">✕ ${esc(tri(a))}</b><div class="small up" hidden>✓ ${esc(tri(b))}</div></button>`).join('')}</div>`;
    el.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.querySelector('div').hidden = !on; });
  }
};
void explainTerm; void BADGES;
