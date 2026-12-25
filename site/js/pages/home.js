// Home: where the market is today, your practice wallet, and one clear next step.
import {t, add, tri} from '../core/i18n.js';
import {settings, setSettings, on, store} from '../core/store.js';
import {D, quote, newestStockDay, engineAgeMs, feed, engineIdeas, ruleStatus, education} from '../core/data.js';
import {nseStatus, fmtIST, fmtDateIST} from '../core/clock.js';
import {esc, pct, cls, ago, money, num, fmtR} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {animateNumbers, seg, onSeg, info, empty} from '../ui/dom.js';
import {gaugeSVG, ringSVG, fillRings, sparkSVG} from '../ui/charts.js';
import {symRow, onRowClick, bindLive, fmtMoney, quoteLabel, quoteDot} from '../ui/common.js';
import {account, marksFor, dayKey, MARKETS, tradable} from '../core/paperctl.js';
import * as P from '../core/paper.js';
import {LESSONS, learnState} from '../content/lessons.js';
import {summary as apSummary} from '../core/autopilot.js';
import {mountStage} from '../ui/stage.js';
import {mountCity, monthName} from '../ui/city.js';
import {askReady, askButton, foresee, openAsk, mountForesee} from '../ui/askbar.js';
import {loadFive, loadHistory} from '../core/five.js';
import {levelCards} from '../main.js';

add({
  'h4.h1': ['Fly through the market.|Ask it anything.', 'बाज़ार के बीच से उड़ें।|कुछ भी पूछें।', 'Market ke beech se udo.|Kuch bhi poocho.'],
'h4.say': ['Every tower is a real Indian share, growing from 2012. Rewind a crash, ask what ₹10,000 became, or describe a bot and see if it would have worked.', 'हर टावर एक असली भारतीय शेयर है, जो 2012 से बढ़ रहा है। कोई गिरावट फिर देखें, पूछें कि ₹10,000 कितने हुए, या एक बॉट बताएँ और देखें कि वह चलता या नहीं।', 'Har tower ek asli Indian share hai, 2012 se badhta hua. Koi crash rewind karo, poocho ₹10,000 kitne hue, ya ek bot batao aur dekho wo chalta ya nahi.'],
  'fl.cue': ['Scroll to fly', 'उड़ने के लिए स्क्रॉल करें', 'Udne ke liye scroll karo'], 'fl.again': ['Fly the three stops again', 'तीनों पड़ाव फिर से देखें', 'Teeno stops phir se dekho'], 'fl.skip': ['Skip to the desk', 'सीधे डेस्क पर जाएँ', 'Seedha desk pe jao'],
  'fl.1': ['The month the city turned red', 'जिस महीने शहर लाल हो गया', 'Jis mahine sheher laal ho gaya'],
  'fl.1s': ['{a} of {n} shares stood below their price of a year before, and the Nifty 50 was {p}% under its high. It was back above that high by {d}.', '{n} में से {a} शेयर एक साल पहले के भाव से नीचे थे, और Nifty 50 अपने शिखर से {p}% नीचे था। {d} तक वह उस शिखर के ऊपर लौट आया।', '{n} mein se {a} shares ek saal pehle ke price se neeche the, aur Nifty 50 apne high se {p}% neeche tha. {d} tak woh us high ke upar wapas aa gaya.'],
  'fl.1b': ['Rewind it yourself', 'ख़ुद पीछे जाकर देखें', 'Khud rewind karke dekho'],
  'fl.2': ['The tallest tower', 'सबसे ऊँचा टावर', 'Sabse ooncha tower'],
  'fl.2s': ['₹10,000 in {b} in {d} had become {g} by {e}, before costs. The same ₹10,000 in {w} had become {l}. In {y} nobody could tell which was which.', '{d} में {b} में लगाए ₹10,000, लागत से पहले, {e} तक {g} हो गए। वही ₹10,000 {w} में {l} रह गए। {y} में कोई नहीं बता सकता था कि कौन सा कौन है।', '{d} mein {b} mein lagaye ₹10,000, costs se pehle, {e} tak {g} ho gaye. Wahi ₹10,000 {w} mein {l} reh gaye. {y} mein koi nahi bata sakta tha ki kaun sa kaun hai.'],
  'fl.2b': ['See the whole story', 'पूरी कहानी देखें', 'Poori story dekho'],
  'fl.3': ['Five towers carry a light', 'पाँच टावरों पर रोशनी है', 'Paanch towers pe light hai'],
  'fl.3s': ['Once a month the house bot ranks every share. On {d} it held most of {l}. Its test does not prove it beats the market, and the next page shows why.', 'हाउस बॉट महीने में एक बार हर शेयर को रैंक करता है। {d} को उसके पास सबसे ज़्यादा {l} थे। इसकी जाँच यह साबित नहीं करती कि यह बाज़ार से बेहतर है, और अगला पेज बताता है क्यों।', 'House bot mahine mein ek baar har share ko rank karta hai. {d} ko uske paas sabse zyada {l} the. Iska test ye saabit nahi karta ki ye market se behtar hai, aur agla page batata hai kyun.'],
  'fl.3b': ['Meet the five', 'पाँचों से मिलें', 'Paanchon se milo'],
  'tp.label': ['Live crypto prices', 'लाइव क्रिप्टो भाव', 'Live crypto prices'], 'tp.pause': ['Pause the moving prices', 'चलते भाव रोकें', 'Chalte prices roko'], 'tp.play': ['Move the prices', 'भाव चलाएँ', 'Prices chalao'],
  'h4.watch': ['Watch the site run itself', 'साइट को ख़ुद चलते देखें', 'Site ko khud chalte dekho'], 'h4.map': ['Open the stock map', 'शेयर मैप खोलें', 'Stock map kholo'],
  'h4.setup': ['Set your practice amount and language', 'अभ्यास राशि और भाषा चुनें', 'Practice amount aur language chuno'],
  'h4.three': ['Three steps to begin', 'शुरू करने के तीन कदम', 'Shuru karne ke teen steps'],
  'h4.s1': ['Look around', 'देखें', 'Dekho'], 'h4.s1.s': ['Open the 3D market and tap a tower you recognise.', '3D बाज़ार खोलें और किसी जाने-पहचाने टावर पर टैप करें।', '3D market kholo aur kisi jaane-pehchaane tower pe tap karo.'],
  'h4.s2': ['Learn one thing', 'एक बात सीखें', 'Ek cheez seekho'], 'h4.s2.s': ['A five-minute lesson, no jargon.', 'पाँच मिनट का पाठ, बिना कठिन शब्दों के।', 'Paanch minute ka lesson, bina mushkil shabdon ke.'],
  'h4.s3': ['Practise', 'अभ्यास करें', 'Practice karo'], 'h4.s3.s': ['Place a pretend trade with virtual money.', 'वर्चुअल पैसे से नकली ट्रेड लगाएँ।', 'Virtual paise se nakli trade lagao.'],
  'home.cta': ['Start an analysis', 'विश्लेषण शुरू करें', 'Analysis shuru karo'],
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
  'home.engine': ['Intelligence Centre', 'इंटेलिजेंस सेंटर', 'Intelligence Centre'],
  'home.engine.s': ['Last run {when}: {n} symbols checked, {q} quarantined, {c} candidates, {k} paper trades. See every stage and why.', 'पिछला रन {when}: {n} सिंबल जाँचे, {q} अलग किए, {c} उम्मीदवार, {k} पेपर ट्रेड। हर चरण और कारण देखें।', 'Last run {when}: {n} symbols check hue, {q} quarantine, {c} candidates, {k} paper trades. Har stage aur reason dekho.'],
  'home.alerts': ['Latest alerts', 'ताज़ा अलर्ट', 'Latest alerts'],
  'home.opps': ['Opportunities', 'अवसर', 'Opportunities'],
  'home.opps.cand': ['Symbols whose breakout fired on the engine\'s last run, and whether they passed every check.', 'जिनका ब्रेकआउट इंजन के पिछले रन में हुआ, और क्या वे हर जाँच में पास हुए।', 'Jinka breakout engine ke last run mein hua, aur kya wo har check mein pass hue.'],
  'home.opps.none': ['No opportunity right now. Nothing broke out on the engine\'s last run, and that is normal: most of the time the right move is to wait.', 'अभी कोई अवसर नहीं। इंजन के पिछले रन में कुछ भी ब्रेकआउट नहीं हुआ, और यह सामान्य है: ज़्यादातर समय सही कदम इंतज़ार है।', 'Abhi koi opportunity nahi. Engine ke last run mein kuch bhi breakout nahi hua, aur ye normal hai: zyada tar time sahi kadam wait karna hai.'],
  'home.opps.suspended': ['The breakout rule is also suspended for {m}: over {n} tested trades it averaged {r} a trade after costs, so nothing here can be traded automatically until that changes.', '{m} के लिए ब्रेकआउट नियम भी निलंबित है: {n} जाँचे ट्रेडों में लागत के बाद औसत {r} प्रति ट्रेड रहा, इसलिए जब तक यह न बदले, यहाँ कुछ भी अपने-आप ट्रेड नहीं होगा।', '{m} ke liye breakout rule bhi suspended hai: {n} test hue trades mein costs ke baad average {r} per trade raha, isliye jab tak ye na badle, yahan kuch bhi automatically trade nahi hoga.'],
  'home.watch': ['Being watched', 'निगरानी में', 'Nazar mein'], 'home.watch.s': ['Ordered by the engine\'s ranking score. Each one\'s past record is short, so a good number is often luck.', 'इंजन के रैंकिंग स्कोर के क्रम में। हर एक का पिछला रिकॉर्ड छोटा है, इसलिए अच्छा अंक अक्सर संयोग होता है।', 'Engine ke ranking score ke order mein. Har ek ka pichhla record chhota hai, isliye achha number aksar luck hota hai.'],
  'home.watchLine': ['{n} past breakouts, tested walk-forward: target first {t}, stop first {s}, average {r} a trade after costs.', '{n} पुराने ब्रेकआउट, वॉक-फ़ॉरवर्ड जाँचे: टारगेट पहले {t}, स्टॉप पहले {s}, लागत के बाद औसत {r} प्रति ट्रेड।', '{n} purane breakouts, walk-forward test: target pehle {t}, stop pehle {s}, costs ke baad average {r} per trade.'],
  'home.passed': ['Passed every check', 'हर जाँच पास', 'Har check pass'], 'home.failed': ['Stopped at: {g}', 'यहाँ रुका: {g}', 'Yahan ruka: {g}'],
  'home.ap': ['AutoPilot', 'ऑटोपायलट', 'AutoPilot'], 'home.ap.none': ['Not set up. It can follow the engine\'s approved plans in a separate practice book, under strict limits, and only on paper.', 'सेट नहीं है। यह इंजन की मंज़ूर योजनाओं को अलग अभ्यास बुक में, सख़्त सीमाओं के साथ और केवल पेपर पर, अपना सकता है।', 'Set nahi hai. Ye engine ke approved plans ko alag practice book mein, strict limits ke saath aur sirf paper pe, follow kar sakta hai.'],
  'home.ap.off': ['Off', 'बंद', 'Off'], 'home.ap.running': ['Running', 'चल रहा है', 'Chal raha hai'], 'home.ap.paused': ['Paused', 'रुका हुआ', 'Paused'], 'home.ap.stopped': ['Stopped', 'बंद किया', 'Stopped'], 'home.ap.emergency': ['Emergency stop', 'आपात रोक', 'Emergency stop'],
  'home.ap.review': ['asks you before each trade', 'हर ट्रेड से पहले पूछता है', 'har trade se pehle poochhta hai'], 'home.ap.auto': ['places approved trades itself', 'मंज़ूर ट्रेड ख़ुद लगाता है', 'approved trades khud lagata hai'],
  'home.ap.line': ['{o} open · {c} closed · net after costs {n}', '{o} खुले · {c} बंद · लागत के बाद शुद्ध {n}', '{o} open · {c} closed · costs ke baad net {n}'], 'home.ap.pending': ['{n} proposals wait for your answer', '{n} प्रस्ताव आपके जवाब की राह देख रहे हैं', '{n} proposals aapke jawab ka wait kar rahe hain'],
  'home.ap.tab': ['Works only while a Tradomania tab is open.', 'केवल Tradomania टैब खुला रहने पर काम करता है।', 'Sirf Tradomania tab khula rehne pe kaam karta hai.'], 'home.ap.open': ['Open AutoPilot', 'ऑटोपायलट खोलें', 'AutoPilot kholo'],
  'home.next.lesson': ['Start with the first lesson: {t}', 'पहले पाठ से शुरू करें: {t}', 'Pehle lesson se shuru karo: {t}'], 'home.next.lesson.s': ['Five minutes, no money involved. It explains everything this site shows.', 'पाँच मिनट, कोई पैसा नहीं। यह साइट पर दिखी हर चीज़ समझाता है।', 'Paanch minute, koi paisa nahi. Ye site pe dikhi har cheez samjhata hai.'],
  'home.next.trade': ['Place your first practice trade', 'अपना पहला अभ्यास ट्रेड लगाएँ', 'Apna pehla practice trade lagao'], 'home.next.trade.s': ['Virtual money only. Set a stop before you buy and watch what costs do to a small move.', 'केवल वर्चुअल पैसा। ख़रीदने से पहले स्टॉप लगाएँ और देखें कि लागत छोटी चाल पर क्या असर डालती है।', 'Sirf virtual paisa. Kharidne se pehle stop lagao aur dekho costs chhoti chaal pe kya asar daalti hain.'],
  'home.next.review': ['Answer {n} AutoPilot proposals', '{n} ऑटोपायलट प्रस्तावों का जवाब दें', '{n} AutoPilot proposals ka jawab do'], 'home.next.review.s': ['Each one expires in 10 minutes if you do nothing.', 'कुछ न करने पर हर एक 10 मिनट में समाप्त होता है।', 'Kuch na karne pe har ek 10 minute mein expire hota hai.'],
  'home.next.lab': ['See why the engine is staying out', 'देखें इंजन बाहर क्यों है', 'Dekho engine bahar kyun hai'], 'home.next.lab.s': ['Every strategy it tested lost money or was inconclusive after costs. The Strategy Lab shows the numbers.', 'इसकी जाँची हर रणनीति लागत के बाद घाटे में या अनिर्णीत रही। स्ट्रैटेजी लैब अंक दिखाती है।', 'Iski test ki har strategy costs ke baad loss mein ya inconclusive rahi. Strategy Lab numbers dikhati hai.'],
  'home.next.learn': ['Continue: {t}', 'जारी रखें: {t}', 'Jaari rakho: {t}'], 'home.next.learn.s': ['{d} of {n} lessons done.', '{n} में से {d} पाठ पूरे।', '{n} mein se {d} lessons done.'],
  'home.nextOpen': ['Opens {when}', '{when} खुलेगा', '{when} khulega'],
  'home.closesIn': ['Closes 3:30 PM IST', '3:30 PM IST पर बंद', '3:30 PM IST pe band'],
  'home.dataStale': ['Prices may be old: the last update was {ago}.', 'भाव पुराने हो सकते हैं: पिछला अपडेट {ago} हुआ।', 'Prices purane ho sakte hain: last update {ago} hua.'],
  'home.ideaLine': ['In {n} replays the stop came first {sf}% of the time and the target {tf}%. The target is {tR}× as far as the stop, so the average was {ev} times the risk, after costs.', '{n} रीप्ले में स्टॉप {sf}% बार पहले आया और टारगेट {tf}% बार। टारगेट स्टॉप से {tR} गुना दूर है, इसलिए औसत जोखिम का {ev} गुना रहा, लागत के बाद।', '{n} replays mein stop {sf}% baar pehle aaya aur target {tf}% baar. Target stop se {tR} guna door hai, isliye average risk ka {ev} guna raha, costs ke baad.'],
  'home.plannedFor': ['Planned for the next session', 'अगले सत्र के लिए योजना', 'Next session ke liye plan'],
  'home.plannedNow': ['Planned from the latest bars', 'ताज़ा बार से योजना', 'Latest bars se plan'],
  'home.sessionNote': ['NSE is closed. Practice orders placed now wait for the next session.', 'NSE बंद है। अभी दिए गए अभ्यास ऑर्डर अगले सत्र का इंतज़ार करेंगे।', 'NSE band hai. Abhi diye practice orders next session ka wait karenge.'],
  'home.cryptoNote': ['Crypto trades all day, every day. Prices move fast.', 'क्रिप्टो हर दिन, हर समय चलता है। भाव तेज़ी से बदलते हैं।', 'Crypto har din, har waqt chalta hai. Prices tezi se badalte hain.']
});

// ---------------------------------------------------------------- the flight: three stops, each worked out from the same monthly prices the towers use
function stops(H) {
  const D0 = H.dates, last = D0.length - 1, ix = H.index.c, m = D0.findIndex(d => d.startsWith('2020-03')), inr = x => '₹' + Math.round(x).toLocaleString('en-IN');
  const S = H.syms.map((r, i) => ({r, i, a: r.c.findIndex(Boolean)})), out = [];
  if (m > 12) {
    const was = S.filter(x => x.a >= 0 && x.a < m && x.r.c[m]), red = was.filter(x => x.r.c[m] < x.r.c[Math.max(x.a, m - 12)]).length, hi = Math.max(...ix.slice(0, m)), back = ix.findIndex((c, i) => i > m && c >= hi);
    out.push({k: 1, date: monthName(D0[m], true), text: t('fl.1s', {a: red, n: was.length, p: Math.round((1 - ix[m] / hi) * 100), d: back > 0 ? monthName(D0[back], true) : '–'}), go: `<a class="btn primary" href="#/map/2020-03">${esc(t('fl.1b'))}${icon('right')}</a>`, cue: {month: m, az: -1.02, el: .3, d: .8, x: 0, z: 0}});
  }
  const full = S.filter(x => x.a === 0 && x.r.c[last]).map(x => ({...x, g: x.r.c[last] / x.r.c[0]})).sort((p, q) => q.g - p.g), best = full[0], worst = full[full.length - 1];
  if (best) out.push({k: 2, date: monthName(D0[last], true), text: t('fl.2s', {b: best.r.name, d: monthName(D0[0], true), g: inr(1e4 * best.g), e: monthName(D0[last], true), w: worst.r.name, l: inr(1e4 * worst.g), y: D0[0].slice(0, 4)}), go: `<button type="button" class="btn primary" data-about="${esc(best.r.sym)}" data-name="${esc(best.r.name)}">${esc(t('fl.2b'))}${icon('right')}</button>`, sym: best.r.sym, cue: {month: last}});
  const top = H.bot?.top[H.bot.top.length - 1] || [];
  if (top.length) out.push({k: 3, date: monthName(D0[last], true), text: t('fl.3s', {d: fmtDay(D0[last]), l: top.map(i => H.syms[i].name).join(', ')}), go: `<a class="btn primary" href="#/five">${esc(t('fl.3b'))}${icon('right')}</a>`, cue: {month: last, az: .62, el: .4, d: 1.12, x: 0, z: 0}});
  return out;
}
const fmtDay = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-IN', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'});
const wide = () => innerWidth >= 900 + 92;
function flight(v, text, H, city) {
  const st = stops(H), sec = v.querySelector('.flight'); if (!st.length) return () => {};
  text.insertAdjacentHTML('beforeend', st.map((x, i) => `<div class="chap" data-ch="${i + 1}"><article class="chapcard"><p class="chapdate">${esc(x.date)}</p><h2>${esc(t('fl.' + x.k))}</h2><p>${esc(x.text)}</p><div class="row">${x.go}${i === st.length - 1 ? `<button type="button" class="linkbtn" data-desk>${esc(t('fl.skip'))}${icon('chevron')}</button>` : ''}</div></article></div>`).join(''));
  sec.querySelector('.flightstage').insertAdjacentHTML('beforeend', `<div class="flightcue"><button type="button" data-next>${esc(t('fl.cue'))}${icon('chevron')}</button><span class="dotsv" aria-hidden="true">${[0, ...st].map(() => '<i></i>').join('')}</span></div>`);
  const chaps = [...text.querySelectorAll('.chap')], dots = [...sec.querySelectorAll('.dotsv i')], home = {az: -.5, el: .4, d: 1, x: 0, z: 0};
  let at = 0;
  const go = i => {
    if (i === at) return; at = i; sec.dataset.at = i; dots.forEach((d, k) => d.classList.toggle('on', k === i)); const c = city(); if (!c) return;
    if (!i) c.cue({...home, sx: wide() ? .4 : 0, sy: wide() ? -.02 : -.36, play: true});
    else { const x = st[i - 1]; if (x.sym) { c.cue({...x.cue, sx: wide() ? .5 : 0, sy: wide() ? -.12 : .46}); c.focus(x.sym, .3); } else c.cue({...x.cue, sx: wide() ? (x.k === 3 ? .56 : .42) : 0, sy: wide() ? -.04 : .44}); }
    if (i === st.length) store.set('flown', true);
  };
  dots[0].classList.add('on'); sec.dataset.at = 0;
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) go(chaps.indexOf(e.target)); }, {rootMargin: '-48% 0px -48% 0px'}); chaps.forEach(c => io.observe(c));
  const click = e => {
    const b = e.target.closest('[data-about]'); if (b) openAsk({label: b.dataset.name, do: {kind: 'about', who: {sym: b.dataset.about, market: 'india', name: b.dataset.name}}});
    if (e.target.closest('[data-next]')) chaps[Math.min(chaps.length - 1, at + 1)].scrollIntoView({behavior: 'smooth'});
    if (e.target.closest('[data-desk]')) { const d = v.querySelector('#desk'); d.scrollIntoView({behavior: 'smooth'}); d.focus({preventScroll: true}); }
  };
  sec.addEventListener('click', click);
  return () => { io.disconnect(); sec.removeEventListener('click', click); text.querySelectorAll('.chap:not(.hero5)').forEach(x => x.remove()); sec.querySelector('.flightcue')?.remove(); };
}
// ---------------------------------------------------------------- the tape: live coin prices, which this site may show as they happen
function tape() {
  const l = D.market?.crypto || []; if (!l.length) return '';
  const one = dup => l.map(r => { const q = quote(r.sym), p = q?.price ?? r.price, c = q?.open24 ? (q.price / q.open24 - 1) * 100 : r.chg; return `<a href="#/discover/${esc(r.sym)}" ${dup ? 'tabindex="-1"' : ''}><b>${esc(r.sym)}</b><span class="num" data-px="${esc(r.sym)}">${p ? fmtMoney(p, 'crypto') : '–'}</span><span class="num ${cls(c)}" data-chg="${esc(r.sym)}">${c != null ? pct(c) : ''}</span></a>`; }).join('');
  return `<section class="tape bleed" aria-label="${esc(t('tp.label'))}"><button type="button" class="tapebtn" aria-label="${esc(t('tp.pause'))}">${icon('pause')}</button><div class="tapeview"><div class="tapeline"><div>${one()}</div><div aria-hidden="true">${one(true)}</div></div></div></section>`;
}
function bindTape(v) {
  const el = v.querySelector('.tape'); if (!el) return () => {};
  const b = el.querySelector('.tapebtn'), set = on => { el.classList.toggle('still', !on); b.innerHTML = icon(on ? 'pause' : 'play'); b.setAttribute('aria-label', t(on ? 'tp.pause' : 'tp.play')); store.set('tape', on); };
  set(store.get('tape', true)); b.addEventListener('click', () => set(el.classList.contains('still')));
  const io = new IntersectionObserver(es => el.classList.toggle('off', !es[es.length - 1].isIntersecting)); io.observe(el);
  return () => io.disconnect();
}

export function render(v) {
  const s = settings();
  let market = s.homeMarket === 'crypto' || !tradable('india') ? 'crypto' : 'india';
  const offs = [];
  let stage = null, dead = false;
  const flown = !!store.get('flown', false);
  v.innerHTML = `<section class="flight bleed" aria-label="${esc(t('nav.map'))}"><div class="flightstage"><div id="stagehost" class="herocity"></div></div>
    <div class="flighttext"><div class="chap hero5"><div class="herotext"><h1>${t('h4.h1').split('|').map(x => `<span>${esc(x)}</span>`).join(' ')}</h1><p class="say">${esc(t('h4.say'))}</p>${askButton()}<div class="tries" id="heroq"></div><div class="row heroact"><button type="button" class="btn sun" data-tour>${icon('play')}${esc(t('h4.watch'))}</button><a class="btn" href="#/studio">${esc(t('nav.studio'))}</a></div></div></div></div></section>
    ${tape()}<div id="desk" tabindex="-1"></div><section class="section" id="foresee"></section><div id="homebody"></div>`;
  const body = v.querySelector('#homebody'), host = v.querySelector('#stagehost'), text = v.querySelector('.flighttext');
  const flat = () => { if (dead) return; v.querySelector('.flight').classList.add('flat'); text.querySelectorAll('.chap:not(.hero5),.flightcue').forEach(x => x.remove()); loadFive().then(d => { if (!dead) stage = mountStage(host, d.markets.india, {onPick: () => { location.hash = '#/map'; }}); }).catch(() => host.remove()); };
  loadHistory('india').then(h => {
    if (dead) return;
    try { stage = mountCity(host, h, {hero: true, cover: () => wide() ? 0 : (v.querySelector('.heroact')?.getBoundingClientRect().bottom ?? 0) - host.getBoundingClientRect().top, onPick: r => openAsk({label: r.name, do: {kind: 'about', who: {sym: r.sym, market: 'india', name: r.name}}})}); } catch (e) { console.warn('3D is not available here:', e); stage = null; }
    if (!stage) return flat();
    host.addEventListener('citylost', () => { if (dead) return; stage = null; flat(); }, {once: true});
    let off = null; const fly = () => { off?.(); off = flight(v, text, h, () => stage); };
    offs.push(() => off?.());
    if (!flown) fly(); else { v.querySelector('.heroact').insertAdjacentHTML('beforeend', `<button type="button" class="linkbtn" data-again>${icon('refresh')}${esc(t('fl.again'))}</button>`); v.querySelector('[data-again]').addEventListener('click', e => { e.currentTarget.remove(); fly(); text.querySelector('[data-ch="1"]')?.scrollIntoView({behavior: 'smooth'}); }); }
  }).catch(flat);
  offs.push(bindTape(v)); const m1 = setTimeout(() => { const x = v.querySelector('#mood'); if (x) x.outerHTML = moodCard(market); }, 3000); offs.push(() => clearTimeout(m1));
  askReady().then(() => { if (dead) return; const q = foresee(3), el = v.querySelector('#heroq'); el.innerHTML = q.map((x, i) => `<button type="button" class="chipbtn" data-hq="${i}">${esc(x.label)}</button>`).join(''); el.addEventListener('click', e => { const b = e.target.closest('[data-hq]'); if (b) { const x = q[+b.dataset.hq]; x.do.kind === 'nav' ? location.hash = '#/' + x.do.to : openAsk(x); } }); }).catch(() => {});
  mountForesee(v.querySelector('#foresee'));
  body.addEventListener('click', e => { if (e.target.closest('[data-setup]')) import('./onboarding.js').then(m => m.start()); });
  const draw = () => {
    const now = new Date(), st = nseStatus(now, newestStockDay() || null);
    const age = engineAgeMs();
    const lv = settings().mode, st1 = (ic, k, href) => `<a class="card link" href="${href}">${icon(ic)}<h3 style="margin:12px 0 4px">${esc(t(k))}</h3><p class="muted small" style="margin:0">${esc(t(k + '.s'))}</p></a>`;
    body.innerHTML = `
    <section class="section" id="levels"><div class="row between" style="margin-bottom:12px"><h2 style="margin:0">${esc(t('lv.title'))}</h2><button type="button" class="linkbtn" data-setup>${icon('settings')}${esc(t('h4.setup'))}</button></div>${levelCards(settings().onboarded ? lv : '')}</section>
    ${lv === 'beginner' ? `<section class="section"><h2>${esc(t('h4.three'))}</h2><div class="steps3">${st1('data', 'h4.s1', '#/map')}${st1('learn', 'h4.s2', '#/learn')}${st1('trade', 'h4.s3', '#/trade')}</div></section>
      <div class="grid g2 section">${learnCard()}${walletCard(market)}</div>` : `
    <section class="section"><div class="row between" style="margin-bottom:12px"><div class="row small muted" style="gap:14px" id="clockrow">${clockRow(st, age)}</div>${tradable('india') ? seg('hm', [['india', esc(t('market.india'))], ['crypto', esc(t('market.crypto'))]], market) : ''}</div>
      ${!D.engine ? `<div class="banner risk">${icon('warn')}<div>${esc(t('home.noData'))}</div></div>` : age > 3 * 3600e3 && st.open ? `<div class="banner warn">${icon('clock')}<div>${esc(t('home.dataStale', {ago: ago(age, t)}))}</div></div>` : ''}
      ${nextCard(market)}</section>
    <div class="grid g2" style="margin-top:16px">${walletCard(market)}${lv === 'elite' ? pilotCard() : learnCard()}</div>
    ${opportunities(market)}
    <div class="grid g2 section">${overviewCard(market)}${moodCard(market)}</div>
    ${lv === 'elite' ? `<div class="grid g2" style="margin-top:16px">${learnCard()}${engineCard()}</div>` : ''}`}
    <p class="footnote">${esc(t('c.notAdvice'))} ${esc(t(education() ? 'data.eduNote' : 'data.delayedNote'))}</p>`;
    animateNumbers(v); fillRings(v);
    onRowClick(v, sym => location.hash = '#/discover/' + encodeURIComponent(sym));
  };
  draw();
  onSeg(v, 'hm', val => { market = val; setSettings({homeMarket: val}); draw(); });
  offs.push(bindLive(v));
  const tick = setInterval(() => { const el = v.querySelector('#clockrow'); if (el) el.innerHTML = clockRow(nseStatus(new Date(), newestStockDay() || null), engineAgeMs()); const md = v.querySelector('#mood'); if (md) md.outerHTML = moodCard(market); }, 15000);
  const redraw = () => draw();
  addEventListener('t2:data', redraw);
  offs.push(on('paper:changed', () => { const el = v.querySelector('#wallet'); if (el) { el.outerHTML = walletCard(market); animateNumbers(v); } }));
  offs.push(on('autopilot', () => { const el = v.querySelector('#pilot'); if (el) el.outerHTML = pilotCard(); const nx = v.querySelector('#next'); if (nx) nx.outerHTML = nextCard(market); }));
  return () => { dead = true; stage?.stop(); clearInterval(tick); removeEventListener('t2:data', redraw); offs.forEach(f => f()); };
}

function clockRow(st, age) {
  const nse = st.open ? `<span class="row" style="gap:6px"><span class="dot on"></span><b>${esc(t('status.nseOpen'))}</b> · ${esc(t('home.closesIn'))}</span>`
    : `<span class="row" style="gap:6px"><span class="dot"></span><b>${esc(t('status.nseClosed'))}</b>${st.phase === 'holiday' ? ' (' + esc(st.holiday) + ')' : st.phase === 'weekend' ? ' (' + esc(t('status.weekend')) + ')' : ''}${st.nextOpen ? ' · ' + esc(t('home.nextOpen', {when: fmtIST(st.nextOpen, {date: true})})) : ''}</span>`;
  const live = feed.state === 'live' || feed.state === 'rest';
  return `${nse}<span class="row" style="gap:6px">${icon('clock', '')}${esc(fmtIST(new Date()))} IST</span>
    <span class="row" style="gap:6px"><span class="dot ${live ? 'cy' : ''}"></span>${esc(t(live ? 'status.cryptoLive' : 'status.cryptoDelayed'))}</span>
    ${D.engine && !education() ? `<span>${esc(t('data.stocksUpdated', {ago: ago(age, t)}))}</span>` : ''}`;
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
  return `<div class="card" id="mood"><div class="cardhead"><h3>${icon('trend')} ${esc(t('home.mood'))}</h3></div>
    <div class="row" style="gap:18px;align-items:center">${gaugeSVG(frac, 150)}
      <div class="grow"><div class="mid">${Math.round(frac * 100)}%</div><div class="small muted">${esc(t(market === 'india' ? 'home.breadth' : 'home.breadthC', {up, n: list.length}))}</div></div></div>
    <div class="divider"></div><div class="small muted" style="margin-bottom:6px">${esc(t('home.biggest'))}</div>
    <div class="row between small"><span>${esc(best.name)} <b class="${cls(chg(best))} num">${pct(chg(best))}</b></span><span>${esc(worst.name)} <b class="${cls(chg(worst))} num">${pct(chg(worst))}</b></span></div>
    <p class="small faint" style="margin:10px 0 0">${esc(t('home.moodNote'))}</p></div>`;
}
function learnCard() {
  const st = learnState(), done = LESSONS.filter(l => st.done[l.id]).length, next = LESSONS.find(l => !st.done[l.id]) || LESSONS[0];
  return `<a class="card link accent-vi" href="#/learn/${next.id}" style="text-decoration:none;color:inherit"><div class="cardhead"><h3>${icon('learn')} ${esc(t('home.learn'))}</h3></div>
    <div class="row" style="gap:16px">${ringSVG(done / LESSONS.length, 72, 'var(--vi)', done + '/' + LESSONS.length)}
      <div class="grow"><div class="lesson"><div class="ico">${icon(next.icon)}</div><div><b>${esc(tri(next.title))}</b><div class="small muted">${esc(tri(next.blurb))}</div></div></div></div></div>
    <p class="small faint" style="margin:10px 0 0">${esc(t('home.learnDone', {d: done, n: LESSONS.length}))}</p></a>`;
}
const GATE = {data: 'data checks', trigger: 'entry trigger', variant: 'stop and target choice', plan: 'trade plan', chase: 'price ran away', size: 'position size', friction: 'costs', sim: 'Time Machine', symbol: 'symbol record', market: 'market rule evidence', news: 'news check'};
function opportunities(market) {
  const list = engineIdeas(market, 3), rs = ruleStatus(market), cand = list[0]?.idea === 'candidate';
  if (!D.engine) return `<section class="section"><h2>${esc(t('home.opps'))}</h2><div class="card" style="margin-top:12px">${empty(esc(t('home.noData')), 'wifi')}</div></section>`;
  const sus = rs && rs.status !== 'active' ? `<p class="small" style="margin:6px 0 0">${esc(t('home.opps.suspended', {m: market === 'india' ? 'NSE' : 'crypto', n: num(rs.n), r: fmtR(rs.mean)}))} <a class="linkbtn" href="#/lab">${esc(t('nav.lab'))} ${icon('right')}</a></p>` : '';
  const card = p => {
    const failed = (p.gates || []).find(g => !g.ok), taken = p.decision?.taken;
    return `<a class="card link" href="#/analysis/${encodeURIComponent(p.sym)}" style="text-decoration:none;color:inherit">
    <div class="row" style="gap:10px">${symRowBadge(p)}<div class="grow"><b class="ellipsis" style="display:block">${esc(p.name)}</b><span class="small faint">${esc(p.sym)}${p.sector ? ' · ' + esc(p.sector) : ''}</span></div></div>
    <div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap"><span class="tag vi">${esc(t('home.scoreTag', {s: Math.round(p.score)}))}</span>${info('score')}${p.idea === 'candidate' ? `<span class="tag ${taken || !failed ? 'em' : 'rd'}">${esc(taken || !failed ? t('home.passed') : t('home.failed', {g: GATE[failed.code] || failed.code}))}</span>` : p.state_text ? `<span class="tag">${esc(p.state_text)}</span>` : ''}</div>
    <p class="small muted" style="margin:10px 0 0">${esc(p.idea === 'candidate' ? ideaLine(p) : watchLine(p))}</p>
    <span class="linkbtn" style="margin-top:8px">${esc(t('home.seeAnalysis'))} ${icon('right')}</span></a>`;
  };
  return `<section class="section"><div><h2>${esc(t('home.opps'))}</h2>
      ${cand ? `<p class="small muted" style="margin:4px 0 0">${esc(t('home.opps.cand'))}</p>` : `<div class="banner info" style="margin-top:10px">${icon('info')}<div>${esc(t('home.opps.none'))}${sus}</div></div><h3 style="margin-top:16px">${esc(t('home.watch'))}</h3><p class="small muted" style="margin:4px 0 0">${esc(t('home.watch.s'))}</p>`}
      ${cand && sus ? sus : ''}</div>
    <div class="grid g3" style="margin-top:12px">${list.length ? list.map(card).join('') : `<div class="card">${empty(esc(t('home.noData')))}</div>`}</div></section>`;
}
function pilotState() { const p = store.get('autopilot', null); return p && p.v === 1 && p.books ? p : null; }
function pilotCard() {
  const p = pilotState();
  if (!p) return `<a class="card link" id="pilot" href="#/autopilot" style="text-decoration:none;color:inherit"><div class="cardhead"><h3>${icon('pilot')} ${esc(t('home.ap'))}</h3><span class="tag">${esc(t('home.ap.off'))}</span></div>
    <p class="small muted" style="margin:0">${esc(t('home.ap.none'))}</p><div class="row" style="margin-top:14px"><span class="btn sm ghost">${icon('pilot')}${esc(t('home.ap.open'))}</span></div></a>`;
  const S = apSummary(p, b => P.marks(b, s => quote(s))), pend = (p.proposals || []).filter(x => x.status === 'pending').length;
  const tone = p.status === 'running' ? 'em' : p.status === 'emergency' ? 'rd' : p.status === 'paused' ? 'am' : '';
  return `<a class="card link" id="pilot" href="#/autopilot" style="text-decoration:none;color:inherit"><div class="cardhead"><h3>${icon('pilot')} ${esc(t('home.ap'))}</h3><span class="tag ${tone}">${esc(t('home.ap.' + p.status))}</span></div>
    ${p.status === 'running' ? `<p class="small" style="margin:0 0 8px">${esc(t('home.ap.' + p.mode))}</p>` : ''}
    ${['india', 'crypto'].map(m => `<div class="row between small"><span class="muted">${esc(t('market.' + m))}</span><span class="num">${esc(t('home.ap.line', {o: S[m].open, c: S[m].closed, n: fmtMoney(S[m].net, m, {sign: true})}))}</span></div>`).join('')}
    ${pend ? `<div class="banner warn small" style="margin-top:10px">${icon('bell')}<div>${esc(t('home.ap.pending', {n: pend}))}</div></div>` : ''}
    <p class="small faint" style="margin:10px 0 0">${esc(t('home.ap.tab'))}</p></a>`;
}
function nextCard(market) {
  const st = learnState(), done = LESSONS.filter(l => st.done[l.id]).length, next = LESSONS.find(l => !st.done[l.id]);
  const acc = account(market), traded = acc && (acc.trades.length || Object.keys(acc.positions).length || acc.orders.length);
  const p = pilotState(), pend = p ? (p.proposals || []).filter(x => x.status === 'pending').length : 0;
  const rs = ruleStatus(market);
  let href, ic, title, sub;
  if (pend) { href = '#/autopilot'; ic = 'pilot'; title = t('home.next.review', {n: pend}); sub = t('home.next.review.s'); }
  else if (!done) { href = '#/learn/' + LESSONS[0].id; ic = 'learn'; title = t('home.next.lesson', {t: tri(LESSONS[0].title)}); sub = t('home.next.lesson.s'); }
  else if (!traded) { href = '#/trade/' + market; ic = 'trade'; title = t('home.next.trade'); sub = t('home.next.trade.s'); }
  else if (next) { href = '#/learn/' + next.id; ic = 'learn'; title = t('home.next.learn', {t: tri(next.title)}); sub = t('home.next.learn.s', {d: done, n: LESSONS.length}); }
  else if (rs && rs.status !== 'active') { href = '#/lab'; ic = 'lab'; title = t('home.next.lab'); sub = t('home.next.lab.s'); }
  else { href = '#/intelligence'; ic = 'network'; title = t('home.engine'); sub = t('home.ideas.s'); }
  return `<a class="card link accent-em" id="next" href="${href}" style="text-decoration:none;color:inherit">
    <div class="row between" style="gap:12px;flex-wrap:nowrap"><div class="row" style="gap:12px;flex-wrap:nowrap;min-width:0">${icon(ic)}<div style="min-width:0"><b style="font-size:17px">${esc(title)}</b><div class="small muted">${esc(sub)}</div></div></div>${icon('right')}</div></a>`;
}
// One plain sentence from the engine's replay numbers. The engine's own wording ("leans toward the
// target") confuses beginners when the stop came first more often, so it is spelled out here.
function ideaLine(p) {
  const b = p.tm?.best;
  if (!b || b.tf == null) return p.why?.[0] || '';
  const r = x => Math.round(x * 100);
  return t('home.ideaLine', {n: num(p.tm.replays), sf: r(b.sf), tf: r(b.tf), tR: b.tR, ev: (b.ev >= 0 ? '+' : '−') + Math.abs(b.ev).toFixed(2)});
}
const pc0 = x => x == null ? '–' : Math.round(x * 100) + '%';
function watchLine(x) {
  const o = x.oos || {};
  return t('home.watchLine', {n: o.n ?? x.hist?.fired ?? 0, t: pc0(o.tf ?? x.tf), s: pc0(o.sf ?? x.sf), r: fmtR(o.mean ?? x.ev)});
}
const symRowBadge = p => `<div class="sym ${p.kind === 'crypto' ? 'c' : 's'}" aria-hidden="true">${esc(p.sym.slice(0, 4))}</div>`;
function engineCard() {
  const e = D.engine; if (!e) return '';
  const picks = [...(e.picks?.stock || []), ...(e.picks?.crypto || [])], taken = picks.filter(p => p.decision?.taken).length;
  return `<a class="card link" href="#/intelligence" style="text-decoration:none;color:inherit"><div class="cardhead"><h3>${icon('network')} ${esc(t('home.engine'))}</h3><span class="tag vi">${esc(e.built_ist || '')}</span></div>
    <p class="muted" style="margin:0">${esc(t('home.engine.s', {when: ago(engineAgeMs(), t), n: e.stats?.symbols ?? '–', q: e.stats?.quarantined ?? 0, c: picks.length, k: taken}))}</p>
    ${(e.alerts || []).length ? `<p class="small faint" style="margin:8px 0 0">${icon('bell')} ${esc(t('home.alerts'))}: ${esc(e.alerts.slice(0, 2).map(a => a.text).join(' · '))}</p>` : ''}</a>`;
}
void MARKETS; void money;
