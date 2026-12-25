// First-visit onboarding: five questions (all skippable), then an optional guided tour.
import {t, add, setLang, LANGS} from '../core/i18n.js';
import {settings, setSettings, store} from '../core/store.js';
import {icon} from '../ui/icons.js';
import {esc} from '../core/util.js';
import {$} from '../ui/dom.js';
import {account, resetAccount, tradable} from '../core/paperctl.js';

add({
  'onb.welcome': ['Welcome to Tradomania', 'Tradomania में आपका स्वागत है', 'Tradomania mein welcome'],
  'onb.intro': ['Learn how markets work, see exactly how every analysis is checked, and practise with pretend money at real prices. No real money, no broker account, no sign-up.', 'बाज़ार कैसे चलता है सीखें, हर विश्लेषण कैसे जाँचा जाता है देखें, और असली भावों पर नकली पैसे से अभ्यास करें। न असली पैसा, न ब्रोकर खाता, न साइन-अप।', 'Market kaise chalta hai seekho, har analysis kaise check hota hai dekho, aur real prices pe pretend money se practice karo. No real money, no broker account, no sign-up.'],
  'onb.q1': ['What would you like to explore?', 'आप क्या देखना चाहेंगे?', 'Aap kya explore karna chahoge?'],
  'onb.q1.india': ['Indian stocks', 'भारतीय शेयर', 'Indian stocks'], 'onb.q1.india.s': ['NSE companies like Reliance, TCS, HDFC Bank', 'NSE कंपनियाँ जैसे रिलायंस, TCS, HDFC बैंक', 'NSE companies jaise Reliance, TCS, HDFC Bank'],
  'onb.q1.crypto': ['Crypto', 'क्रिप्टो', 'Crypto'], 'onb.q1.crypto.s': ['Bitcoin, Ethereum and more, trading 24/7', 'बिटकॉइन, एथेरियम और भी, 24/7 ट्रेडिंग', 'Bitcoin, Ethereum aur bhi, 24/7 trading'],
  'onb.q1.both': ['Both', 'दोनों', 'Dono'], 'onb.q1.both.s': ['See everything, switch any time', 'सब देखें, कभी भी बदलें', 'Sab dekho, kabhi bhi switch karo'],
  'onb.q2': ['How experienced are you?', 'आपको कितना अनुभव है?', 'Aapka experience kitna hai?'],
  'onb.q2.beginner': ['Complete beginner', 'बिल्कुल नया', 'Bilkul beginner'], 'onb.q2.beginner.s': ['Never traded. Explain everything simply.', 'कभी ट्रेड नहीं किया। सब कुछ आसान भाषा में समझाएँ।', 'Kabhi trade nahi kiya. Sab simple mein samjhao.'],
  'onb.q2.intermediate': ['Intermediate', 'थोड़ा अनुभव', 'Intermediate'], 'onb.q2.intermediate.s': ['I know the basics: orders, charts, stop-losses.', 'बुनियादी बातें पता हैं: ऑर्डर, चार्ट, स्टॉप-लॉस।', 'Basics pata hain: orders, charts, stop-loss.'],
  'onb.q2.experienced': ['Experienced', 'अनुभवी', 'Experienced'], 'onb.q2.experienced.s': ['Show me every number and setting.', 'हर अंक और सेटिंग दिखाएँ।', 'Har number aur setting dikhao.'],
  'onb.q3': ['What would you like to do first?', 'पहले आप क्या करना चाहेंगे?', 'Pehle aap kya karna chahoge?'],
  'onb.q3.learn': ['Learn', 'सीखना', 'Seekhna'], 'onb.q3.learn.s': ['Short interactive lessons from zero', 'शून्य से छोटे इंटरैक्टिव पाठ', 'Zero se chhote interactive lessons'],
  'onb.q3.research': ['Research', 'रिसर्च', 'Research'], 'onb.q3.research.s': ['Watch a stock get analysed step by step', 'किसी शेयर का कदम-दर-कदम विश्लेषण देखें', 'Stock ka step-by-step analysis dekho'],
  'onb.q3.practice': ['Practise trading', 'ट्रेडिंग का अभ्यास', 'Trading practice'], 'onb.q3.practice.s': ['Buy and sell with pretend money', 'नकली पैसे से ख़रीदें और बेचें', 'Pretend money se buy aur sell'],
  'onb.q4': ['Pick your practice money', 'अभ्यास के लिए रक़म चुनें', 'Practice money chuno'],
  'onb.q4.s': ['Pretend money for your practice wallet. You can reset it any time.', 'आपके अभ्यास वॉलेट के लिए नकली पैसा। कभी भी रीसेट कर सकते हैं।', 'Practice wallet ke liye pretend money. Kabhi bhi reset kar sakte ho.'],
  'onb.q4.custom': ['Custom amount', 'अपनी रक़म', 'Custom amount'],
  'onb.q5': ['Choose your language', 'अपनी भाषा चुनें', 'Apni language chuno'],
  'onb.name': ['What should we call you? (optional)', 'आपको किस नाम से बुलाएँ? (वैकल्पिक)', 'Aapko kis naam se bulayein? (optional)'],
  'onb.ready': ['You are all set', 'सब तैयार है', 'Sab ready hai'],
  'onb.ready.s': ['Everything you do here uses pretend money. Real-money trading is switched off.', 'यहाँ सब कुछ नकली पैसे से होता है। असली पैसे की ट्रेडिंग बंद है।', 'Yahan sab kuch pretend money se hota hai. Real-money trading band hai.'],
  'onb.tour': ['Take the 1-minute tour', '1 मिनट का टूर लें', '1-minute tour lo'], 'onb.go': ['Start exploring', 'शुरू करें', 'Shuru karo'],
  'onb.start': ['Get started', 'शुरू करें', 'Shuru karo'], 'onb.skipAll': ['Skip setup', 'सेटअप छोड़ें', 'Setup skip karo'],
});

const CAP = {india: [25000, 100000, 500000], crypto: [100, 1000, 10000]};
export function start() {
  let i = 0;
  // A budget carried over from Tradomania 1.x becomes the suggested practice amount.
  const kept = store.get('rules', {}), fit = (v, lo, hi, d) => +v >= lo && +v <= hi ? +v : d;
  const ans = {markets: 'both', experience: {intermediate: 'intermediate', elite: 'experienced'}[settings().mode] || 'beginner', goal: 'learn', capIndia: fit(kept.india?.budget, 1000, 1e8, 100000), capCrypto: fit(kept.crypto?.budget, 10, 1e6, 1000), lang: settings().lang || 'en', name: ''};
  const root = document.createElement('div'); root.className = 'onb'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', t('onb.welcome'));
  const behind = [...document.body.children];   // keyboard and screen-reader focus stay in the setup until it closes
  for (const x of behind) x.inert = true;
  document.body.append(root);
  const opt = (k, v, em) => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${ans[k] === v}"><span class="em">${icon(em)}</span><div><b>${esc(t(`onb.${qid(k)}.${v}`))}</b><span>${esc(t(`onb.${qid(k)}.${v}.s`))}</span></div></button>`;
  const qid = k => ({markets: 'q1', experience: 'q2', goal: 'q3'}[k]);
  const steps = [
    () => `<div class="illus" aria-hidden="true">${illus(0)}</div><h1>${esc(t('onb.welcome'))}</h1><p class="muted" style="font-size:16px">${esc(t('onb.intro'))}</p>
      <div class="banner ok">${icon('shield')}<div>${esc(t('c.paperOnly'))}</div></div>`,
    () => `<h1>${esc(t('onb.q1'))}</h1><div class="choice">${opt('markets', 'india', 'trend')}${opt('markets', 'crypto', 'block')}${opt('markets', 'both', 'globe')}</div>`,
    () => `<h1>${esc(t('onb.q2'))}</h1><div class="choice">${opt('experience', 'beginner', 'book')}${opt('experience', 'intermediate', 'candle')}${opt('experience', 'experienced', 'target')}</div>`,
    () => `<h1>${esc(t('onb.q3'))}</h1><div class="choice">${opt('goal', 'learn', 'learn')}${opt('goal', 'research', 'search')}${opt('goal', 'practice', 'trade')}</div>`,
    () => `<h1>${esc(t('onb.q4'))}</h1><p class="muted">${esc(t('onb.q4.s'))}</p>${ans.markets !== 'crypto' && tradable('india') ? capBlock('india') : ''}${ans.markets !== 'india' || !tradable('india') ? capBlock('crypto') : ''}`,
    () => `<h1>${esc(t('onb.q5'))}</h1><div class="choice">${LANGS.map(([k, l]) => `<button type="button" data-k="lang" data-v="${k}" aria-pressed="${ans.lang === k}"><span class="em">${k === 'en' ? 'Aa' : k === 'hi' ? 'अ' : 'Hi'}</span><div><b>${l}</b><span>${k === 'hl' ? 'Hindi + English' : ''}</span></div></button>`).join('')}</div>
      <label class="field" style="margin-top:8px">${esc(t('onb.name'))}<input class="input" id="onbname" maxlength="40" autocomplete="given-name" value="${esc(ans.name)}"></label>`,
    () => `<div class="illus" aria-hidden="true">${illus(1)}</div><h1>${esc(t('onb.ready'))}${ans.name ? ', ' + esc(ans.name) : ''}</h1><p class="muted" style="font-size:16px">${esc(t('onb.ready.s'))}</p>`
  ];
  const capBlock = m => `<div class="card flat" style="margin-top:10px"><h3 style="margin-bottom:10px">${esc(t('market.' + m))}</h3><div class="chips">${CAP[m].map(v => `<button type="button" class="chip" data-cap="${m}" data-v="${v}" aria-pressed="${(m === 'india' ? ans.capIndia : ans.capCrypto) === v}">${m === 'india' ? '₹' + v.toLocaleString('en-IN') : v.toLocaleString('en-US') + ' USDT'}</button>`).join('')}</div>
    <label class="field" style="margin-top:10px">${esc(t('onb.q4.custom'))}<input class="input" type="number" inputmode="decimal" min="${m === 'india' ? 1000 : 10}" step="any" data-capin="${m}" value="${m === 'india' ? ans.capIndia : ans.capCrypto}"></label></div>`;
  const paint = () => {
    const last = i === steps.length - 1;
    root.innerHTML = `<div class="inner"><div class="row between"><div class="progress" style="flex:1" aria-hidden="true">${steps.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div>${!last ? `<button class="linkbtn" data-a="skipall" style="margin-left:14px">${esc(t('onb.skipAll'))}</button>` : ''}</div>
      <div class="slide stack view-enter">${steps[i]()}</div>
      <div class="foot">${i > 0 && !last ? `<button class="btn ghost" data-a="back">${icon('left')}${esc(t('c.back'))}</button>` : ''}<span class="grow"></span>
      ${last ? `<button class="btn ghost" data-a="go">${esc(t('onb.go'))}</button><button class="btn primary" data-a="tour" autofocus>${icon('play')}${esc(t('onb.tour'))}</button>` : `${i > 0 ? `<button class="btn ghost" data-a="next">${esc(t('c.skip'))}</button>` : ''}<button class="btn primary" data-a="next" autofocus>${esc(t(i ? 'c.next' : 'onb.start'))}${icon('right')}</button>`}</div></div>`;
    root.querySelector('[autofocus]')?.focus();
  };
  root.addEventListener('click', e => {
    const c = e.target.closest('[data-k]');
    if (c) { ans[c.dataset.k] = c.dataset.v; if (c.dataset.k === 'lang') { setLang(c.dataset.v); paint(); return; } for (const x of c.parentElement.children) x.setAttribute('aria-pressed', x === c); return; }
    const cap = e.target.closest('[data-cap]');
    if (cap) { const v = +cap.dataset.v; if (cap.dataset.cap === 'india') ans.capIndia = v; else ans.capCrypto = v; for (const x of cap.parentElement.children) x.setAttribute('aria-pressed', x === cap); const inp = root.querySelector(`[data-capin="${cap.dataset.cap}"]`); if (inp) inp.value = v; return; }
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    const nm = root.querySelector('#onbname'); if (nm) ans.name = nm.value.trim();
    if (a === 'back') { i = Math.max(0, i - 1); paint(); }
    else if (a === 'next') { i = Math.min(steps.length - 1, i + 1); paint(); }
    else if (a === 'skipall') finish(false, true);
    else if (a === 'go') finish(false);
    else if (a === 'tour') finish(true);
  });
  root.addEventListener('input', e => { const inp = e.target.closest('[data-capin]'); if (!inp) return; const v = +inp.value; if (v > 0) { if (inp.dataset.capin === 'india') ans.capIndia = Math.max(1000, v); else ans.capCrypto = Math.max(10, v); } for (const b of root.querySelectorAll(`[data-cap="${inp.dataset.capin}"]`)) b.setAttribute('aria-pressed', +b.dataset.v === v); });
  async function finish(tour, skipped) {
    const s = {onboarded: true, lang: ans.lang, name: ans.name.slice(0, 40)};
    if (!skipped) Object.assign(s, {markets: ans.markets, experience: ans.experience, goal: ans.goal, mode: {beginner: 'beginner', intermediate: 'intermediate', experienced: 'elite'}[ans.experience], homeMarket: ans.markets === 'crypto' ? 'crypto' : 'india'});
    setSettings(s);
    if (!skipped) {
      store.set('capital', {india: ans.capIndia, crypto: ans.capCrypto});
      for (const [m, v] of [['india', ans.capIndia], ['crypto', ans.capCrypto]]) { const acc = account(m); if (acc && !acc.fills.length && acc.start !== v) await resetAccount(m, v); }
    }
    for (const x of behind) x.inert = false;
    root.remove();
    const mod = await import('../main.js'); mod.rerender();
    if (tour) import('../ui/autotour.js').then(m => setTimeout(m.startTour, 500));
  }
  paint();
}
function illus(k) {
  if (k === 0) return `<svg viewBox="0 0 400 120" width="100%" height="120" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="oa" x1="0" x2="1"><stop offset="0" stop-color="var(--cy)"/><stop offset="1" stop-color="var(--vi)"/></linearGradient></defs>
    ${Array.from({length: 16}, (_, j) => { const x = 20 + j * 23, up = [1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1][j], h = 14 + (j * 37 % 22), y = 80 - j * 3 - (up ? h : 0); return `<g style="animation:fadeUp .5s ${j * 0.06}s both"><line x1="${x + 5}" x2="${x + 5}" y1="${y - 8}" y2="${y + h + 8}" stroke="${up ? 'var(--em)' : 'var(--rd)'}"/><rect x="${x}" y="${y}" width="10" height="${h}" rx="2" fill="${up ? 'var(--em)' : 'var(--rd)'}"/></g>`; }).join('')}
    <path d="M10 100 C 120 90, 200 70, 390 20" stroke="url(#oa)" stroke-width="3" fill="none" stroke-dasharray="500" stroke-dashoffset="500" style="animation:dash 2s .4s forwards"/><style>@keyframes dash{to{stroke-dashoffset:0}}</style></svg>`;
  return `<svg viewBox="0 0 400 120" width="100%" height="120"><circle cx="200" cy="60" r="34" fill="var(--em-soft)" stroke="var(--em)" stroke-width="2"/><path d="m184 60 11 11 22-22" fill="none" stroke="var(--em)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="60" stroke-dashoffset="60" style="animation:dash .8s .2s forwards"/><style>@keyframes dash{to{stroke-dashoffset:0}}</style></svg>`;
}
