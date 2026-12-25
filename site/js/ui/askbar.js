// The ask bar: ⌘K, "/" or a tap. It answers from this browser only (core/ask.js reads the question, core/panel.js
// does the sums), offers questions before anything is typed, completes names while typing, and hands over the next
// question after every answer. It never says what to buy.
import {t, add, tri, getLang} from '../core/i18n.js';
import {settings, store} from '../core/store.js';
import {esc, pct} from '../core/util.js';
import {icon} from './icons.js';
import {sheet, toast} from './dom.js';
import {lines, bindLines} from './lines.js';
import {todayLink} from './common.js';
import {monthName} from './city.js';
import {loadFive, loadHistory} from '../core/five.js';
import {hold, sip, span} from '../core/panel.js';
import {read, monthlyFor, complete, names} from '../core/ask.js';
import {nseStatus, nextNseOpen, nseDay, NSE_HOLIDAYS, fmtIST} from '../core/clock.js';
import {GLOSSARY} from '../content/glossary.js';
import {LESSONS, learnState} from '../content/lessons.js';

add({
  'as.ph': ['Ask anything, like “₹10,000 in Titan in 2015”', 'कुछ भी पूछें, जैसे “2015 में टाइटन में ₹10,000”', 'Kuch bhi poocho, jaise “2015 mein Titan mein ₹10,000”'], 'as.ph.s': ['Ask about any share', 'किसी भी शेयर के बारे में पूछें', 'Kisi bhi share ke baare mein poocho'],
  'as.btn': ['Ask', 'पूछें', 'Poocho'], 'as.top': ['Ask anything', 'कुछ भी पूछें', 'Kuch bhi poocho'], 'as.first': ['You might ask', 'आप यह पूछ सकते हैं', 'Aap ye pooch sakte ho'], 'as.next': ['You may want to know next', 'आगे आप यह जानना चाह सकते हैं', 'Aage aap ye jaanna chahoge'], 'as.speak': ['Speak your question', 'बोलकर पूछें', 'Bolkar poocho'],
  'as.mic': ['The microphone is not available here. You can type instead.', 'यहाँ माइक्रोफ़ोन उपलब्ध नहीं है। आप लिख सकते हैं।', 'Yahan microphone available nahi hai. Aap type kar sakte ho.'],
  'as.unknown': ['I did not understand that one. Here is what I can answer.', 'यह समझ नहीं आया। मैं इनके जवाब दे सकता हूँ।', 'Ye samajh nahi aaya. Main inke jawab de sakta hoon.'], 'as.nodata': ['There is no price that far back for {n}. Its history here starts in {d}.', '{n} का इतना पुराना भाव नहीं है। यहाँ इतिहास {d} से शुरू है।', '{n} ka itna purana price nahi hai. Yahan history {d} se shuru hai.'],
  'as.look': ['Chosen looking back, when the answer is already known. Nobody could be sure of it then. Before charges and tax.', 'पीछे मुड़कर चुना गया, जब जवाब पहले से पता है। तब किसी को पक्का नहीं पता था। शुल्क और टैक्स से पहले।', 'Peeche dekhkar chuna gaya, jab jawab pehle se pata hai. Tab kisi ko pakka nahi pata tha. Charges aur tax se pehle.'],
  'as.q.whatif': ['{a} in {n}, {y} years ago', '{y} साल पहले {n} में {a}', '{y} saal pehle {n} mein {a}'], 'as.q.crash': ['How far has {n} fallen before?', '{n} पहले कितना गिरा है?', '{n} pehle kitna gira hai?'], 'as.q.vs': ['Compare {n} and {m}', '{n} और {m} की तुलना', '{n} aur {m} compare karo'], 'as.grew': ['{n} grew more', '{n} ज़्यादा बढ़ा', '{n} zyada badha'], 'as.q.sip': ['{a} every month in {n}', 'हर महीने {n} में {a}', 'Har mahine {n} mein {a}'], 'as.q.about': ['{n} in plain words', '{n}, आसान शब्दों में', '{n}, simple words mein'],
  'as.q.best': ['Which shares grew most in 5 years?', '5 साल में कौन से शेयर सबसे ज़्यादा बढ़े?', '5 saal mein kaun se share sabse zyada badhe?'], 'as.q.worst': ['Which shares fell most in 5 years?', '5 साल में कौन से शेयर सबसे ज़्यादा गिरे?', '5 saal mein kaun se share sabse zyada gire?'], 'as.q.covid': ['What did the 2020 crash look like?', '2020 की गिरावट कैसी थी?', '2020 ka crash kaisa tha?'], 'as.q.goal': ['How much a month for ₹1 crore in 15 years?', '15 साल में ₹1 करोड़ के लिए हर महीने कितना?', '15 saal mein ₹1 crore ke liye har mahine kitna?'],
  'as.q.safe': ['Is my money at risk here?', 'क्या यहाँ मेरा पैसा जोखिम में है?', 'Kya yahan mera paisa risk mein hai?'], 'as.q.open': ['Is the market open now?', 'क्या बाज़ार अभी खुला है?', 'Kya market abhi khula hai?'], 'as.q.bot': ['Does the bot make money?', 'क्या बॉट पैसा बनाता है?', 'Kya bot paisa banata hai?'], 'as.q.build': ['Build my own bot', 'अपना बॉट बनाएँ', 'Apna bot banao'], 'as.q.start': ['Where do I start?', 'कहाँ से शुरू करूँ?', 'Kahan se shuru karu?'], 'as.q.term': ['What is a {n}?', '{n} क्या है?', '{n} kya hai?'], 'as.q.lesson': ['Next lesson: {n}', 'अगला पाठ: {n}', 'Agla lesson: {n}'],
  'as.whatif': ['{a} put in {n} in {f} was worth this by {l}', '{f} में {n} में लगाए {a}, {l} तक इतने हुए', '{f} mein {n} mein lagaye {a}, {l} tak itne hue'], 'as.wi.b': ['That is {c} a year. Along the way it once fell {d} from its peak, so {a} at the top would have shown as {w}.', 'यानी सालाना {c}। बीच में यह अपने शिखर से {d} तक गिरा, यानी शिखर पर {a} घटकर {w} दिखता।', 'Yaani saalana {c}. Beech mein ye apne peak se {d} tak gira, yaani peak pe {a} ghatkar {w} dikhta.'], 'as.wi.n': ['The same money in the Nifty 50 became {v}.', 'वही पैसा Nifty 50 में {v} होता।', 'Wahi paisa Nifty 50 mein {v} hota.'],
  'as.sip': ['{a} every month in {n}, {f} to {l}', '{n} में हर महीने {a}, {f} से {l}', '{n} mein har mahine {a}, {f} se {l}'], 'as.sip.b': ['You would have put in {p} in all. In the months it fell, the same {a} bought more.', 'आप कुल {p} लगाते। जिन महीनों में यह गिरा, उसी {a} से ज़्यादा ख़रीदा गया।', 'Aap total {p} lagate. Jin mahino mein ye gira, usi {a} se zyada khareeda gaya.'], 'as.put': ['Money put in', 'लगाया पैसा', 'Lagaya paisa'], 'as.val': ['Value', 'मूल्य', 'Value'],
  'as.cmp': ['{a} in each, {f} to {l}', 'हर एक में {a}, {f} से {l}', 'Har ek mein {a}, {f} se {l}'], 'as.cmp.b': ['{n} came out ahead. Past order often changes: check the worst falls too.', '{n} आगे रहा। पिछला क्रम अक्सर बदलता है: सबसे बड़ी गिरावटें भी देखें।', '{n} aage raha. Pichhla order aksar badalta hai: worst falls bhi dekho.'], 'as.year': ['A year', 'सालाना', 'Saalana'], 'as.fall': ['Worst fall', 'सबसे बड़ी गिरावट', 'Sabse badi giravat'],
  'as.crash': ['{n} once fell this far from its peak', '{n} एक बार अपने शिखर से इतना गिरा', '{n} ek baar apne peak se itna gira'], 'as.crash.b': ['Counted at month ends from {f} to {l}, so days inside a month were worse at times. To get back from that low it had to rise {u}.', '{f} से {l} के महीने के अंत के भावों पर। महीने के बीच कुछ दिन इससे बुरे थे। उस तल से वापस आने के लिए {u} चढ़ना पड़ता।', '{f} se {l} ke month-end prices pe. Mahine ke beech kuch din isse bure the. Us low se wapas aane ke liye {u} chadhna padta.'],
  'as.2020': ['From January to March 2020 the {i} moved', 'जनवरी से मार्च 2020 में {i}', 'January se March 2020 mein {i}'], 'as.2020.b': ['{k} of {t} names here fell more than that. A year after the low, the {i} was {r} from it. Those who sold at the bottom missed that.', 'यहाँ के {t} में से {k} नाम उससे ज़्यादा गिरे। तल के एक साल बाद {i} वहाँ से {r} था। जिन्होंने तल पर बेचा, उन्होंने यह खो दिया।', 'Yahan ke {t} mein se {k} naam usse zyada gire. Low ke ek saal baad {i} wahan se {r} tha. Jinhone bottom pe becha, unhone ye miss kiya.'], 'as.2020.go': ['Watch it in the 3D market', '3D बाज़ार में देखें', '3D market mein dekho'],
  'as.best': ['Grew most, {f} to {l}', 'सबसे ज़्यादा बढ़े, {f} से {l}', 'Sabse zyada badhe, {f} se {l}'], 'as.worst': ['Fell most, {f} to {l}', 'सबसे ज़्यादा गिरे, {f} से {l}', 'Sabse zyada gire, {f} se {l}'], 'as.list.b': ['Of the {k} names on this site. This is history, not a list to buy: last period\'s winners are often not the next one\'s.', 'इस साइट के {k} नामों में से। यह इतिहास है, ख़रीदने की सूची नहीं: पिछले विजेता अक्सर अगले नहीं होते।', 'Is site ke {k} naamon mein se. Ye history hai, kharidne ki list nahi: pichhle winners aksar agle nahi hote.'],
  'as.about': ['{n}, by {d}', '{n}, {d} तक', '{n}, {d} tak'], 'as.about.b': ['It changed {y} over 12 months and {c} a year since {f}. Its worst fall from a peak was {w}.', '12 महीनों में {y} और {f} से सालाना {c} बदला। शिखर से सबसे बड़ी गिरावट {w} थी।', '12 mahino mein {y} aur {f} se saalana {c} badla. Peak se sabse badi giravat {w} thi.'],
  'as.noadvice': ['I can\'t tell you to buy or sell. In India only SEBI-registered advisers and analysts may do that. What I can do is show how it has behaved, so you can judge.', 'मैं ख़रीदने या बेचने को नहीं कह सकता। भारत में यह सिर्फ़ SEBI-पंजीकृत सलाहकार और विश्लेषक कर सकते हैं। मैं दिखा सकता हूँ कि इसका व्यवहार कैसा रहा, ताकि आप ख़ुद तय करें।', 'Main kharidne ya bechne ko nahi keh sakta. India mein ye sirf SEBI-registered advisers aur analysts kar sakte hain. Main dikha sakta hoon ki iska behaviour kaisa raha, taaki aap khud decide karo.'],
  'as.late': ['Indian prices here are at least 30 days old, by SEBI\'s rule for educational sites. For today\'s price, use the button below or your broker\'s app.', 'SEBI के शैक्षणिक नियम के कारण यहाँ भारतीय भाव कम से कम 30 दिन पुराने हैं। आज के भाव के लिए नीचे का बटन या अपना ब्रोकर ऐप देखें।', 'SEBI ke educational rule ki wajah se yahan Indian prices kam se kam 30 din purane hain. Aaj ke price ke liye neeche ka button ya apna broker app dekho.'], 'as.late1': ['Prices here are at least 30 days old.', 'यहाँ के भाव कम से कम 30 दिन पुराने हैं।', 'Yahan ke prices kam se kam 30 din purane hain.'],
  'as.goal': ['A month, for {g} in {y} years', '{y} साल में {g} के लिए, हर महीने', '{y} saal mein {g} ke liye, har mahine'], 'as.goal.b': ['If the money grew {r}% every year, which nobody can promise. At {q}% it would take {b} a month. Real years jump up and down.', 'अगर पैसा हर साल {r}% बढ़े, जिसका कोई वादा नहीं कर सकता। {q}% पर हर महीने {b} लगेंगे। असली साल ऊपर-नीचे होते हैं।', 'Agar paisa har saal {r}% badhe, jiska koi promise nahi kar sakta. {q}% pe har mahine {b} lagenge. Asli saal upar-neeche hote hain.'],
  'as.open': ['The NSE is open now', 'NSE अभी खुला है', 'NSE abhi khula hai'], 'as.closed': ['The NSE is closed now', 'NSE अभी बंद है', 'NSE abhi band hai'], 'as.open.b': ['It opens next on {o}. Share hours are 9:15 AM to 3:30 PM IST, Monday to Friday.', 'अगली बार {o} को खुलेगा। समय: सोमवार से शुक्रवार, सुबह 9:15 से दोपहर 3:30।', 'Agli baar {o} ko khulega. Timing: Monday se Friday, 9:15 AM se 3:30 PM.'], 'as.open.c': ['It closes at 3:30 PM IST.', 'दोपहर 3:30 बजे बंद होगा।', '3:30 PM pe band hoga.'], 'as.hol': ['Next holiday: {h}, {d}.', 'अगली छुट्टी: {h}, {d}।', 'Agli chhutti: {h}, {d}.'], 'as.crypto': ['Crypto trades all day, every day.', 'क्रिप्टो हर दिन, चौबीसों घंटे चलता है।', 'Crypto har din, 24 ghante chalta hai.'],
  'as.safe': ['No real money is used here', 'यहाँ असली पैसा नहीं लगता', 'Yahan asli paisa nahi lagta'], 'as.safe.b': ['Practice money is virtual, and Tradomania cannot reach your bank or broker. It is a learning site, not registered with SEBI, and gives no advice. In real trading you can lose money, and anyone who guarantees profit is breaking the rules.', 'अभ्यास का पैसा वर्चुअल है और Tradomania आपके बैंक या ब्रोकर तक नहीं पहुँच सकता। यह सीखने की साइट है, SEBI में पंजीकृत नहीं है और सलाह नहीं देती। असली ट्रेडिंग में पैसा डूब सकता है, और मुनाफ़े की गारंटी देने वाला नियम तोड़ रहा है।', 'Practice ka paisa virtual hai aur Tradomania aapke bank ya broker tak nahi pahunch sakta. Ye seekhne ki site hai, SEBI mein registered nahi hai aur advice nahi deti. Real trading mein paisa doob sakta hai, aur profit ki guarantee dene wala rules tod raha hai.'],
  'as.start': ['Three steps, about ten minutes', 'तीन कदम, क़रीब दस मिनट', 'Teen steps, karib das minute'], 'as.start.b': ['Read the first lesson, fly through the 3D market to see what a crash looks like, then place one practice trade with a stop-loss.', 'पहला पाठ पढ़ें, 3D बाज़ार में गिरावट देखें, फिर स्टॉप-लॉस के साथ एक अभ्यास ट्रेड करें।', 'Pehla lesson padho, 3D market mein crash dekho, phir stop-loss ke saath ek practice trade karo.'],
  'as.bot': ['The bot: {b} a year. Its whole list: {e}.', 'बॉट: सालाना {b}। पूरी सूची: {e}।', 'Bot: saalana {b}. Poori list: {e}.'], 'as.bot.b': ['Simulated on Indian shares from {f} to {l}, after charges and before tax. The {i} made {x}. The lead over simply holding the whole list could still be luck, and on crypto the bot lost money.', 'भारतीय शेयरों पर {f} से {l} का सिमुलेशन, शुल्क के बाद, टैक्स से पहले। {i} ने {x} दिया। पूरी सूची रखने पर बढ़त अब भी संयोग हो सकती है, और क्रिप्टो पर बॉट ने पैसा गँवाया।', 'Indian shares pe {f} se {l} ka simulation, charges ke baad, tax se pehle. {i} ne {x} diya. Poori list rakhne pe lead abhi bhi luck ho sakti hai, aur crypto pe bot ne paisa ganwaya.'],
  'as.plans.b': ['Nothing is on sale here yet, so there is nothing to pay, cancel or refund. If anyone took money from you in Tradomania\'s name, it was not us: call 1930 at once.', 'यहाँ अभी कुछ बिक नहीं रहा, इसलिए न कुछ देना है, न रद्द करना, न वापस लेना। अगर किसी ने Tradomania के नाम पर आपसे पैसे लिए हैं तो वह हम नहीं थे: तुरंत 1930 पर फ़ोन करें।', 'Yahan abhi kuch bik nahi raha, isliye na kuch pay karna hai, na cancel, na refund. Agar kisi ne Tradomania ke naam pe aapse paise liye hain to wo hum nahi the: turant 1930 pe call karo.'],
  'as.plans': ['Learning, the map and practice are free', 'सीखना, मैप और अभ्यास मुफ़्त हैं', 'Seekhna, map aur practice free hain'],
  'as.act.lesson': ['Open the lesson', 'पाठ खोलें', 'Lesson kholo'], 'as.act.learn': ['Open the Academy', 'अकादमी खोलें', 'Academy kholo'], 'as.act.map': ['Open the 3D market', '3D बाज़ार खोलें', '3D market kholo'], 'as.act.trade': ['Practise with virtual money', 'वर्चुअल पैसे से अभ्यास', 'Virtual paise se practice'], 'as.act.proof': ['See the full test', 'पूरी जाँच देखें', 'Poora test dekho'], 'as.act.studio': ['Open Bot Studio', 'बॉट स्टूडियो खोलें', 'Bot Studio kholo'], 'as.act.plans': ['See the plans', 'प्लान देखें', 'Plans dekho'],
  'fo.h': ['Answers waiting for you', 'आपके लिए तैयार जवाब', 'Aapke liye taiyar jawab'], 'fo.s': ['Picked from what you looked at last and what you have not tried yet.', 'आपने पिछली बार क्या देखा और क्या अभी नहीं आज़माया, उसके हिसाब से।', 'Aapne last time kya dekha aur kya abhi try nahi kiya, us hisaab se.']
});
let PN = null, F5 = null, loading = null;
export const panels = () => PN, houseBot = () => F5;
export const askReady = () => loading ||= Promise.all([loadHistory('india'), loadHistory('crypto'), loadFive()]).then(([india, crypto, f]) => { PN = {india, crypto}; F5 = f; }).catch(e => { loading = null; throw e; });
const NIFTY = {sym: 'INDEX', market: 'india', name: 'Nifty 50'}, COLS = ['var(--cy)', 'var(--am)', 'var(--em)', 'var(--text2)'];
export const cashOf = (v, market) => market === 'crypto' ? Math.round(v).toLocaleString('en-US') + ' USD' : v >= 1e7 ? '₹' + (v / 1e7).toFixed(2).replace(/\.?0+$/, '') + (getLang() === 'hi' ? ' करोड़' : ' crore') : '₹' + Math.round(v).toLocaleString('en-IN');
const p0 = x => pct(x * 100, 0), p1 = x => pct(x * 100, 1), neg = x => pct(-x * 100, 0).replace('−', ''), link = (label, href) => ({label, href});
const remember = w => { if (w && w.sym !== 'INDEX') store.set('lastAsk', {sym: w.sym, market: w.market, name: w.name}); };
const yearsBack = (P, y) => Math.max(0, P.dates.length - 1 - Math.round(y * 12));

// ---------------------------------------------------------------- questions offered as buttons: {label, do: intent}
export const Q = {
  whatif: (w, y = 10, a) => { const P = PN[w.market], s = span(P, w.sym)[0], yy = Math.min(y, Math.max(1, Math.floor((P.dates.length - 1 - s) / 12))); a ||= w.market === 'crypto' ? 100 : 10000; return {label: t('as.q.whatif', {a: cashOf(a, w.market), n: w.name, y: yy}), icon: 'history', do: {kind: 'whatif', who: w, amount: a, at: yearsBack(P, yy)}}; },
  crash: w => ({label: t('as.q.crash', {n: w.name}), icon: 'trend', do: {kind: 'crash', who: w}}), vs: (w, m) => ({label: t('as.q.vs', {n: w.name, m: m.name}), icon: 'swap', do: {kind: 'compare', who: [w, m], amount: w.market === 'crypto' ? 100 : 10000}}),
  sip: (w, a = w.market === 'crypto' ? 50 : 5000) => ({label: t('as.q.sip', {a: cashOf(a, w.market), n: w.name}), icon: 'cal', do: {kind: 'sip', who: w, amount: a, years: 10}}), about: w => ({label: t('as.q.about', {n: w.name}), icon: 'info', do: {kind: 'about', who: w}}),
  best: () => ({label: t('as.q.best'), icon: 'trend', do: {kind: 'list', dir: 1, market: 'india', years: 5}}), worst: () => ({label: t('as.q.worst'), icon: 'warn', do: {kind: 'list', dir: -1, market: 'india', years: 5}}), covid: () => ({label: t('as.q.covid'), icon: 'warn', do: {kind: 'crash2020', market: 'india'}}), goal: () => ({label: t('as.q.goal'), icon: 'target', do: {kind: 'goal', amount: 1e7, years: 15, rate: 12}}),
  safe: () => ({label: t('as.q.safe'), icon: 'shield', do: {kind: 'safe'}}), open: () => ({label: t('as.q.open'), icon: 'clock', do: {kind: 'open'}}), bot: () => ({label: t('as.q.bot'), icon: 'ai', do: {kind: 'botinfo'}}), build: () => ({label: t('as.q.build'), icon: 'lab', do: {kind: 'nav', to: 'studio'}}), start: () => ({label: t('as.q.start'), icon: 'flag', do: {kind: 'start'}}),
  term: k => ({label: t('as.q.term', {n: tri(GLOSSARY[k].n).toLowerCase()}), icon: 'book', do: {kind: 'term', term: k}})
};
export const rowOf = sym => { for (const m of ['india', 'crypto']) { const r = PN?.[m].syms.find(x => x.sym === sym); if (r) return {sym, market: m, name: r.name}; } return null; };
export const rival = w => { const P = PN[w.market], r = P.syms.find(x => x.sym === w.sym), o = P.syms.filter(x => x !== r && x.sector === r?.sector && x.c[Math.max(0, P.dates.length - 121)]).sort((a, b) => (b.tv.at(-1) || 0) - (a.tv.at(-1) || 0))[0]; return o ? {sym: o.sym, market: w.market, name: o.name} : w.market === 'crypto' ? null : NIFTY; };
/** What this visitor is likely to want next, best guess first. Uses only what is stored in this browser. */
export function foresee(n = 6) {
  const s = settings(), out = [], last = store.get('lastAsk', null) || rowOf(store.get('lastSym', '')), asked = store.get('asked', []), done = Object.keys(learnState?.()?.done || {});
  const lw = last && rowOf(last.sym); if (lw) { out.push(Q.crash(lw)); const v = rival(lw); if (v) out.push(Q.vs(lw, v)); out.push(Q.sip(lw), Q.whatif(lw)); }
  const base = {beginner: () => [Q.whatif(rowOf('TITAN') || NIFTY), Q.safe(), Q.start(), Q.covid(), Q.sip(NIFTY), Q.term('stopLoss'), Q.goal(), Q.bot()], intermediate: () => [Q.sip(NIFTY), Q.vs(rowOf('TCS'), rowOf('INFY')), Q.covid(), Q.bot(), Q.best(), Q.goal(), Q.term('drawdown'), Q.build()], elite: () => [Q.build(), Q.bot(), Q.worst(), Q.vs(rowOf('RELIANCE'), NIFTY), Q.covid(), Q.best(), Q.whatif(rowOf('BTC'), 5), Q.term('sharpe')]}[s.mode]();
  if (s.goal === 'learn' && !done.length) base.splice(1, 0, Q.start());
  const seen = new Set(); return [...out, ...base].filter(q => { const k = JSON.stringify(q.do); if (seen.has(k) || seen.has(q.label)) return false; seen.add(k); seen.add(q.label); return true; }).sort((a, b) => asked.includes(JSON.stringify(a.do)) - asked.includes(JSON.stringify(b.do))).slice(0, n);
}

// ---------------------------------------------------------------- answers: {h, big, body[], chart, rows, note, next[], act[]}
const nm = (P, k) => monthName(P.dates[k]);
export function answer(a) {
  const P = PN[a.who?.market || a.who?.[0]?.market || a.market || 'india'], L = P.dates.length - 1, w = a.who;
  if (w && !Array.isArray(w)) remember(w); else if (w) remember(w[0]);
  switch (a.kind) {
    case 'whatif': {
      const s = span(P, w.sym)[0], at = Math.min(L - 1, Math.max(a.at, s)), r = hold(P, w.sym, at, L, a.amount), m = w.market; if (!r) return {h: t('as.nodata', {n: w.name, d: nm(P, s)}), next: [Q.about(w)]};
      const ix = m === 'india' && w.sym !== 'INDEX' ? hold(P, 'INDEX', at, L, a.amount) : null, other = rival(w), sr = [ix && {name: 'Nifty 50', col: 'var(--text3)', pts: ix.curve}, {name: w.name, col: COLS[0], pts: r.curve}].filter(Boolean);
      return {h: t('as.whatif', {a: cashOf(a.amount, m), n: w.name, f: nm(P, at), l: nm(P, L)}), big: cashOf(r.end, m), body: [a.at < s ? t('as.nodata', {n: w.name, d: nm(P, s)}) : '', t('as.wi.b', {c: p1(r.cagr), d: neg(r.max_dd), a: cashOf(a.amount, m), w: cashOf(a.amount * (1 - r.max_dd), m)}), ix ? t('as.wi.n', {v: cashOf(ix.end, m)}) : ''], chart: sr, m, note: t('as.look'), next: [Q.crash(w), Q.sip(w), other && Q.vs(w, other), Q.build()]};
    }
    case 'sip': {
      const s = span(P, w.sym)[0], at = Math.min(L - 1, Math.max(a.at ?? yearsBack(P, a.years || 10), s)), r = sip(P, w.sym, at, L, a.amount), m = w.market; if (!r) return {h: t('as.nodata', {n: w.name, d: nm(P, s)}), next: [Q.about(w)]};
      return {h: t('as.sip', {a: cashOf(a.amount, m), n: w.name, f: nm(P, at), l: nm(P, L)}), big: cashOf(r.end, m), body: [t('as.sip.b', {p: cashOf(r.put, m), a: cashOf(a.amount, m)})], chart: [{name: t('as.put'), col: 'var(--text3)', pts: r.curve.slice(1).map(x => [x[0], x[2]])}, {name: t('as.val'), col: COLS[0], pts: r.curve.slice(1).map(x => [x[0], x[1]])}], m, note: t('as.look'), next: [Q.whatif(w), Q.crash(w), Q.goal()]};
    }
    case 'compare': {
      const ws = w.filter((x, i) => x.sym === 'INDEX' || x.market === (w.find(y => y.sym !== 'INDEX') || w[0]).market), M = ws.find(x => x.sym !== 'INDEX')?.market || 'india', Pm = PN[M], Lm = Pm.dates.length - 1, get = x => x.sym === 'INDEX' && M === 'crypto' ? null : x;
      const l = ws.map(get).filter(Boolean), at = Math.min(Lm - 1, Math.max(a.at ?? yearsBack(Pm, a.years || 10), ...l.map(x => span(Pm, x.sym)[0]))), rs = l.map(x => ({x, r: hold(Pm, x.sym, at, Lm, a.amount)})).filter(x => x.r).sort((p, q) => q.r.end - p.r.end);
      if (rs.length < 2) return answer({kind: 'about', who: l[0] || w[0]});
      return {h: t('as.cmp', {a: cashOf(a.amount, M), f: nm(Pm, at), l: nm(Pm, Lm)}), body: [t('as.cmp.b', {n: rs[0].x.name})], rows: {head: ['', t('as.val'), t('as.year'), t('as.fall')], rows: rs.map(({x, r}) => [x.name, cashOf(r.end, M), p1(r.cagr), '−' + neg(r.max_dd)])}, chart: rs.map(({x, r}, i) => ({name: x.name, col: COLS[i], pts: r.curve})).reverse(), m: M, note: t('as.look'), next: [Q.crash(rs[0].x), Q.sip(rs[0].x), Q.build()]};
    }
    case 'crash': { const s = span(P, w.sym)[0], r = hold(P, w.sym, s, L, 100); return {h: t('as.crash', {n: w.name}), big: '−' + neg(r.max_dd), body: [t('as.crash.b', {f: nm(P, s), l: nm(P, L), u: p0(1 / (1 - r.max_dd) - 1)})], chart: [{name: w.name, col: COLS[0], pts: r.curve}], m: w.market, plain: true, next: [Q.term('stopLoss'), Q.whatif(w), Q.covid(), rival(w) && Q.vs(w, rival(w))]}; }
    case 'crash2020': {
      const j = P.dates.findIndex(d => d.startsWith('2020-01')), k = j + 2, i = P.index.c[k] / P.index.c[j] - 1, rs = P.syms.filter(r => r.c[j] && r.c[k]), worse = rs.filter(r => r.c[k] / r.c[j] - 1 < i).length, nmI = P === PN.india ? 'Nifty 50' : 'Bitcoin';
      return {h: t('as.2020', {i: nmI}), big: p0(i), body: [t('as.2020.b', {k: worse, t: rs.length, i: nmI, r: p0(P.index.c[k + 12] / P.index.c[k] - 1)})], rows: {head: ['', nm(P, j) + ' – ' + nm(P, k)], rows: rs.map(r => [r.name, r.c[k] / r.c[j] - 1]).sort((x, y) => x[1] - y[1]).slice(0, 5).map(x => [x[0], p0(x[1])])}, act: [link(t('as.2020.go'), '#/map/2020-03')], next: [Q.crash(NIFTY), Q.sip(NIFTY), Q.term('drawdown')]};
    }
    case 'list': {
      const at = yearsBack(P, a.years), rs = P.syms.filter(r => r.c[at] && r.c[L]).map(r => [r, r.c[L] / r.c[at]]).sort((x, y) => a.dir * (y[1] - x[1])), top = rs.slice(0, 5);
      return {h: t(a.dir > 0 ? 'as.best' : 'as.worst', {f: nm(P, at), l: nm(P, L)}), rows: {head: ['', cashOf(100, a.market === 'crypto' ? 'crypto' : 'india') + ' →', t('as.year')], rows: top.map(([r, g]) => [r.name, cashOf(100 * g, a.market), p1(g ** (12 / (L - at)) - 1)])}, body: [t('as.list.b', {k: rs.length})], next: [Q.crash({sym: top[0][0].sym, market: a.market, name: top[0][0].name}), a.dir > 0 ? Q.worst() : Q.best(), Q.build()]};
    }
    case 'about': {
      if (w.sym === 'INDEX') { const r = answer({kind: 'whatif', who: w, amount: 10000, at: yearsBack(P, 10)}); return {...r, body: [...(r.body || []), t(a.now ? 'as.late' : 'as.late1')], out: todayLink('INDEX', {cls: 'btn sm'}), next: [Q.sip(w), Q.crash(w), Q.covid()]}; }
      const s = span(P, w.sym)[0], r = hold(P, w.sym, s, L, 100), row = P.syms.find(x => x.sym === w.sym), y = row.c[L] && row.c[L - 12] ? row.c[L] / row.c[L - 12] - 1 : null, o = rival(w), bh = w.market === 'india' ? ['stock', 'crypto'] : ['crypto', 'stock']; void bh;
      return {h: t('as.about', {n: w.name, d: nm(P, L)}), body: [a.advice ? t('as.noadvice') : '', t('as.about.b', {y: y == null ? '–' : p0(y), c: p1(r.cagr), f: nm(P, s), w: '−' + neg(r.max_dd)}), w.market === 'india' ? t(a.now ? 'as.late' : 'as.late1') : ''], out: todayLink(w.sym, {market: w.market, cls: 'btn sm'}), chart: [{name: w.name, col: COLS[0], pts: r.curve}], m: w.market, plain: true, act: [link(t('as.act.map'), '#/map/' + w.sym)], next: [Q.crash(w), Q.whatif(w), o && Q.vs(w, o), Q.sip(w)]};
    }
    case 'advice': return {h: t('as.noadvice'), next: [Q.best(), Q.worst(), Q.bot(), Q.build()]};
    case 'goal': { const g = cashOf(a.amount, 'india'), low = Math.max(1, a.rate - 4); return {h: t('as.goal', {g, y: a.years}), big: cashOf(monthlyFor(a.amount, a.years, a.rate), 'india'), body: [t('as.goal.b', {r: a.rate, q: low, b: cashOf(monthlyFor(a.amount, a.years, low), 'india')})], next: [Q.sip(NIFTY, 10000), Q.crash(NIFTY), Q.covid()]}; }
    case 'open': {
      const st = nseStatus(new Date()), hol = Object.keys(NSE_HOLIDAYS || {}).sort().find(k => k > st.key), o = nextNseOpen(new Date());
      return {h: t(st.open ? 'as.open' : 'as.closed'), body: [st.open ? t('as.open.c') : t('as.open.b', {o: o ? fmtIST(o, {date: true}) + ' IST' : '–'}), hol ? t('as.hol', {h: NSE_HOLIDAYS[hol], d: new Date(hol + 'T12:00:00Z').toLocaleDateString('en-IN', {day: 'numeric', month: 'long', timeZone: 'UTC'})}) : '', t('as.crypto')], next: [Q.start(), Q.covid(), Q.build()]};
    }
    case 'safe': return {h: t('as.safe'), body: [t('as.safe.b')], act: [link(t('as.act.trade'), '#/trade')], next: [Q.bot(), Q.term('stopLoss'), Q.start()]};
    case 'start': return {h: t('as.start'), body: [t('as.start.b')], act: [link(t('as.act.lesson'), '#/learn/stock'), link(t('as.act.map'), '#/map'), link(t('as.act.trade'), '#/trade')], next: [Q.safe(), Q.term('stock'), Q.term('stopLoss')]};
    case 'botinfo': { const m = F5.markets.india, T = m.test, S = T.stats; return {h: t('as.bot', {b: p1(S.bot.cagr), e: p1(S.equal.cagr)}), body: [t('as.bot.b', {f: monthName(T.from), l: monthName(T.to), i: 'Nifty 50', x: p1(S.index.cagr)})], act: [link(t('as.act.proof'), '#/five'), link(t('as.act.studio'), '#/studio')], next: [Q.term('backtest'), Q.term('drawdown'), Q.best()]}; }
    case 'plans': return {h: t('as.plans'), body: [Object.values(window.TRADOMANIA_CONFIG?.plans || {}).some(x => x?.price && x.checkoutUrl) ? '' : t('as.plans.b')], act: [link(t('as.act.plans'), '#/plans')], next: [Q.safe(), Q.start()]};
    case 'term': { const g = GLOSSARY[a.term]; return {h: tri(g.n), body: [tri(g.s), g.e ? tri(g.e) : ''], act: g.l ? [link(t('as.act.lesson'), '#/learn/' + g.l)] : [], next: [a.term === 'stopLoss' ? Q.term('target') : Q.term('stopLoss'), Q.term(a.term === 'drawdown' ? 'volatility' : 'drawdown'), Q.start()]}; }
    default: return null;
  }
}
/** An answer as HTML. The help bot leaves out the page links (it does those things itself) and draws a narrow chart. */
export const answerHtml = (r, {links = true, W} = {}) => `<div class="askans"><h3>${esc(r.h)}</h3>${r.big ? `<div class="big">${esc(r.big)}</div>` : ''}${(r.body || []).filter(Boolean).map(x => `<p>${esc(x)}</p>`).join('')}
  ${r.rows ? `<div class="scrollx"><table class="tbl4"><thead><tr>${r.rows.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${r.rows.rows.map(x => `<tr>${x.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
  ${r.chart ? lines(r.chart, v => r.plain ? '×' + (v / 100).toFixed(v < 1000 ? 1 : 0) : cashOf(v, r.m), r.h, 230, W) : ''}${r.note ? `<p class="small faint">${esc(r.note)}</p>` : ''}${r.out ? `<p style="margin:10px 0 0">${r.out}</p>` : ''}
  ${links && r.act?.length ? `<div class="row" style="margin-top:12px;flex-wrap:wrap">${r.act.map((x, i) => `<a class="btn ${i ? '' : 'primary'} sm" href="${esc(x.href)}" data-close>${esc(x.label)}${icon('right')}</a>`).join('')}</div>` : ''}</div>`;
const rows = (qs, cap) => qs.length ? `<p class="small muted" style="margin:14px 0 4px">${esc(cap)}</p>${qs.map((q, i) => `<button type="button" class="askrow" data-q="${i}"><span class="em">${icon(q.icon || 'right')}</span><span>${esc(q.label)}</span>${icon('right')}</button>`).join('')}` : '';

export const bindAnswer = (el, r) => { const box = el.querySelector('[data-lines]'); if (box && r.chart) bindLines(box, r.chart, v => r.plain ? '×' + (v / 100).toFixed(2) : cashOf(v, r.m)); };
let openNow = null;
export async function openAsk(start) {
  if (openNow) return;
  const SR = window.top === window && (window.SpeechRecognition || window.webkitSpeechRecognition);
  const s = openNow = sheet(`<div class="askin">${icon('search')}<input type="text" autofocus autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" maxlength="200" aria-label="${esc(t('as.btn'))}" placeholder="${esc(t('as.ph'))}">${SR ? `<button type="button" class="iconbtn" data-mic aria-label="${esc(t('as.speak'))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" class="ic" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg></button>` : ''}<button type="button" class="iconbtn" data-close aria-label="${esc(t('c.close'))}">${icon('x')}</button></div><div class="askout" aria-live="polite"></div>`, {wide: true, label: t('as.btn'), onClose: () => { openNow = null; }});
  s.el.classList.add('asksheet');
  const inp = s.el.querySelector('input'), out = s.el.querySelector('.askout'); let qs = [], sel = -1;
  const list = (l, cap, head = '') => { qs = l.filter(Boolean); sel = -1; out.innerHTML = head + rows(qs, cap); };
  try { await askReady(); } catch (e) { out.innerHTML = `<p class="muted">${esc(t('home.noData'))}</p>`; return; }
  if (openNow !== s) return;
  const go = a => {
    if (a.kind === 'nav') { s.close(); location.hash = '#/' + a.to; return; }
    if (a.kind === 'bot') { s.close(); store.set('studioText', a.text); location.hash = '#/studio/new'; return; }
    if (a.kind === 'help') { s.close(); import('../main.js').then(m => m.openHelp(a.text)); return; }
    const r = answer(a); if (!r) return list([toHelp(inp.value.trim()), ...foresee(5)], t('as.unknown'));
    store.set('asked', [...store.get('asked', []).filter(x => x !== JSON.stringify(a)), JSON.stringify(a)].slice(-40));
    list((r.next || []).slice(0, 4), t('as.next'), answerHtml(r)); bindAnswer(out, r); s.el.scrollTop = 0;
  };
  const toHelp = v => ({label: t('hb.fromask') + ': ' + v, icon: 'chat', do: {kind: 'help', text: v}});
  const typing = () => {
    const v = inp.value.trim(); if (!v) return list(foresee(6), t('as.first'));
    const a = read(v, PN, {last: store.get('lastAsk', null)}), found = names(v, PN)[0], c = found ? [found] : complete(v, PN, 3), l = [];
    if (a.kind !== 'unknown' && a.kind !== 'none') l.push({label: v, icon: 'search', do: a});
    for (const w of c.slice(0, 2)) l.push(...[Q.about, Q.whatif, Q.crash, Q.sip].slice(0, c.length > 1 ? 2 : 4).map(f => f(w)));
    list(l.length ? l.slice(0, 7) : [toHelp(v), ...foresee(4)], l.length ? t('as.next') : t('as.unknown'));
  };
  inp.addEventListener('input', typing);
  s.el.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target === inp) { e.preventDefault(); const v = inp.value.trim(); if (sel >= 0 && qs[sel]) go(qs[sel].do); else if (v) go(read(v, PN, {last: store.get('lastAsk', null)})); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const b = [...out.querySelectorAll('.askrow')]; if (!b.length) return; sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length; b.forEach((x, i) => x.classList.toggle('on', i === sel)); b[sel].scrollIntoView({block: 'nearest'}); }
  });
  out.addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) { const q = qs[+b.dataset.q]; inp.value = q.label; go(q.do); } });
  s.el.querySelector('[data-mic]')?.addEventListener('click', () => {
    let r; try { r = new SR(); } catch (e) { return toast(esc(t('as.mic')), 'warn'); }
    r.lang = getLang() === 'en' ? 'en-IN' : 'hi-IN'; r.interimResults = true; r.onresult = e => { inp.value = [...e.results].map(x => x[0].transcript).join(''); typing(); if (e.results[e.results.length - 1].isFinal) go(read(inp.value, PN)); }; r.onerror = () => toast(esc(t('as.mic')), 'warn'); try { r.start(); } catch (e) { toast(esc(t('as.mic')), 'warn'); }
  });
  if (start?.do) { inp.value = start.label || ''; go(start.do); } else if (typeof start === 'string' && start) { inp.value = start; go(read(start, PN)); } else typing();
}
export const askButton = () => `<button type="button" class="askbar" data-ask>${icon('search')}<span>${esc(t('as.ph'))}</span><kbd class="kbd">${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl '}K</kbd></button>`;
/** Cards that already hold the answer to the next likely question. */
export async function mountForesee(el, n = 4) {
  try { await askReady(); } catch (e) { return; } if (!el.isConnected) return;
  const l = foresee(12).filter(q => q.do.kind !== 'nav').map(q => { const keep = store.get('lastAsk', null), r = answer(q.do); if (keep) store.set('lastAsk', keep); else store.del('lastAsk'); return {q, r}; }).filter(x => x.r).slice(0, n);
  el.innerHTML = `<h2>${esc(t('fo.h'))}</h2><p class="muted" style="margin:4px 0 14px">${esc(t('fo.s'))}</p><div class="foresee">${l.map(({q, r}, i) => `<button type="button" class="fcard" data-f="${i}"><span class="q">${esc(q.label)}</span><span class="a">${esc(r.big || (q.do.kind === 'compare' && r.rows ? t('as.grew', {n: r.rows.rows[0][0]}) : r.rows?.rows[0][0]) || r.h)}</span></button>`).join('')}</div>`;
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) openAsk(l[+b.dataset.f].q); });
}
document.addEventListener('click', e => { if (e.target.closest('[data-ask]')) openAsk(); });
addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openAsk(); } else if (e.key === '/' && !/^(input|textarea|select)$/i.test(document.activeElement?.tagName || '') && !e.metaKey && !e.ctrlKey) { e.preventDefault(); openAsk(); } });
void LESSONS; void nseDay;
