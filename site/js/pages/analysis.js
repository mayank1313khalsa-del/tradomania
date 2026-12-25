// Market analysis (no AI model runs here): the signature screen. Eleven real checks run in a Web Worker on real data; each
// step lights up when the worker actually starts it and settles when the worker reports back.
// Guided pace pauses the worker between steps so a beginner can read; it never fakes progress.
import {t, add, tri, getLang} from '../core/i18n.js';
import {settings, setSettings, store, on} from '../core/store.js';
import {D, quote, findSym, newestStockDay, engineIdeas, education} from '../core/data.js';
import {statusFor, fmtIST, fmtUTC, dayKeyIST} from '../core/clock.js';
import {esc, num, pct, money, round, hm, ago, download, cls, dp, clamp, fmtR, qtyFmt} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {seg, onSeg, info, empty, skel, countUp, toast, rangeFill, animateNumbers} from '../ui/dom.js';
import {Candles, Fan, Histo} from '../ui/charts.js';
import {symRow, onRowClick, bindLive, fmtPx, fmtMoney, quoteLabel, quoteDot, marketOf, symBadge, CUR_OF, todayLink} from '../ui/common.js';
import {account, rulesFor, todayFor, tradable} from '../core/paperctl.js';
import {sizePosition, riskChecks, roundTripCosts, fillCosts} from '../core/fin.js';
import {STEPS} from '../core/analysis.js';

const BASE = new URL('../../', import.meta.url).href;
const STEP_ICON = {data: 'data', chart: 'candle', volume: 'volume', news: 'news', trend: 'trend', entry: 'entry', exit: 'exit', history: 'history', montecarlo: 'dice', risk: 'shield', summary: 'summary'};

add({
  'an.sub': ['Pick a stock or coin. Eleven real checks run in your browser on real market data, one after another. Open any step to see the data, the source, the maths and what it means.', 'कोई शेयर या कॉइन चुनें। आपके ब्राउज़र में असली बाज़ार डेटा पर ग्यारह असली जाँचें एक के बाद एक चलती हैं। किसी भी कदम को खोलकर डेटा, स्रोत, गणित और उसका मतलब देखें।', 'Koi stock ya coin chuno. Aapke browser mein real market data pe gyarah real checks ek ke baad ek chalte hain. Kisi bhi step ko khol ke data, source, maths aur matlab dekho.'],
  'an.how': ['The eleven steps', 'ग्यारह कदम', 'Gyarah steps'],
  'an.honest': ['Nothing is staged: a step lights up when the work really starts and shows how long it really took. Guided pace only adds a short pause between steps so you can read.', 'कुछ भी दिखावटी नहीं: कदम तभी चमकता है जब काम सच में शुरू होता है, और बताता है कि असल में कितना समय लगा। गाइडेड गति बस पढ़ने के लिए कदमों के बीच छोटा ठहराव जोड़ती है।', 'Kuch bhi fake nahi: step tabhi chamakta hai jab kaam sach mein shuru hota hai, aur batata hai asal mein kitna time laga. Guided pace bas padhne ke liye steps ke beech chhota pause jodta hai.'],
  'an.choose': ['Choose what to analyse', 'विश्लेषण के लिए चुनें', 'Analyse karne ke liye chuno'],
  'an.ideas': ['From the engine\'s last run', 'इंजन के पिछले रन से', 'Engine ke last run se'], 'an.watch': ['watching', 'निगरानी', 'watching'],
  'an.settings': ['Analysis settings', 'विश्लेषण सेटिंग्स', 'Analysis settings'],
  'an.pace': ['Pace', 'गति', 'Pace'], 'an.guided': ['Guided', 'गाइडेड', 'Guided'], 'an.full': ['Full speed', 'पूरी गति', 'Full speed'],
  'an.sims': ['Simulated sessions', 'सिमुलेटेड सत्र', 'Simulated sessions'], 'an.seed': ['Random seed', 'रैंडम सीड', 'Random seed'],
  'an.stopRule': ['Stop-loss rule', 'स्टॉप-लॉस नियम', 'Stop-loss rule'], 'an.rule.auto': ['Opening-range midpoint when possible, else a % stop', 'संभव हो तो ओपनिंग-रेंज का बीच, नहीं तो % स्टॉप', 'Possible ho to opening-range ka beech, warna % stop'],
  'an.rule.or_mid': ['Opening-range midpoint', 'ओपनिंग-रेंज का बीच', 'Opening-range midpoint'], 'an.rule.or_low': ['Opening-range low', 'ओपनिंग-रेंज का निचला', 'Opening-range low'], 'an.rule.pct': ['A fixed % below entry', 'एंट्री से तय % नीचे', 'Entry se fixed % neeche'], 'an.rule.custom': ['Your own price', 'आपका अपना भाव', 'Aapka apna price'],
  'an.stopPct': ['Stop distance (%)', 'स्टॉप दूरी (%)', 'Stop distance (%)'], 'an.tR': ['Target (in R)', 'टारगेट (R में)', 'Target (R mein)'],
  'an.back': ['Choose another', 'दूसरा चुनें', 'Doosra chuno'],
  'an.running': ['Running now in your browser · started {t}', 'अभी आपके ब्राउज़र में चल रहा · शुरू {t}', 'Abhi aapke browser mein chal raha · shuru {t}'],
  'an.paused': ['Step {i} of 11 finished · pausing so you can read', '11 में से कदम {i} पूरा · पढ़ने के लिए ठहराव', '11 mein se step {i} done · padhne ke liye pause'],
  'an.finished': ['Finished: {s} of computing, at {t}', 'पूरा: {s} की गणना, {t} पर', 'Done: {s} ki calculation, {t} pe'],
  'an.failedRun': ['Stopped: {e}', 'रुका: {e}', 'Ruka: {e}'],
  'an.again': ['Run again', 'फिर चलाएँ', 'Phir chalao'],
  'an.chartLive': ['Chart', 'चार्ट', 'Chart'], 'an.chartWait': ['The chart appears as soon as the data step finishes.', 'डेटा कदम पूरा होते ही चार्ट दिखेगा।', 'Data step poora hote hi chart dikhega.'],
  'an.counters': ['Live counters', 'लाइव गिनती', 'Live counters'], 'an.c.bars': ['bars checked', 'बार जाँचे', 'bars check hue'], 'an.c.sessions': ['past sessions', 'पिछले सत्र', 'past sessions'], 'an.c.replays': ['replays run', 'रीप्ले चले', 'replays chale'], 'an.c.checks': ['risk checks', 'जोखिम जाँच', 'risk checks'],
  'an.pending': ['Waiting', 'इंतज़ार', 'Wait'], 'an.runningTag': ['Running', 'चल रहा', 'Chal raha'], 'an.doneTag': ['Done', 'पूरा', 'Done'], 'an.warnTag': ['Warning', 'चेतावनी', 'Warning'], 'an.failTag': ['Failed', 'विफल', 'Fail'], 'an.skipTag': ['Skipped', 'छोड़ा', 'Skip'],
  'an.took': ['computed in {ms}', '{ms} में गणना', '{ms} mein calculate'],
  'ev.checked': ['What we checked', 'हमने क्या जाँचा', 'Humne kya check kiya'], 'ev.why': ['Why it matters', 'यह क्यों ज़रूरी है', 'Ye kyun zaroori hai'], 'ev.data': ['Data used', 'इस्तेमाल हुआ डेटा', 'Use hua data'],
  'ev.source': ['Source', 'स्रोत', 'Source'], 'ev.time': ['Retrieved', 'प्राप्त', 'Retrieved'], 'ev.calc': ['Calculation', 'गणना', 'Calculation'], 'ev.means': ['What it means', 'इसका मतलब', 'Iska matlab'], 'ev.inval': ['What could change this', 'क्या इसे बदल सकता है', 'Kya ise badal sakta hai'],
  // step titles and what they check
  's.data': ['Data verification', 'डेटा की जाँच', 'Data verification'], 's.chart': ['Chart analysis', 'चार्ट विश्लेषण', 'Chart analysis'], 's.volume': ['Volume and liquidity', 'वॉल्यूम और लिक्विडिटी', 'Volume aur liquidity'],
  's.news': ['News check', 'ख़बरों की जाँच', 'News check'], 's.trend': ['Trend', 'ट्रेंड', 'Trend'], 's.entry': ['Entry condition', 'एंट्री की शर्त', 'Entry condition'], 's.exit': ['Exit planning', 'निकास योजना', 'Exit planning'],
  's.history': ['Historical comparison', 'ऐतिहासिक तुलना', 'Historical comparison'], 's.montecarlo': ['Monte Carlo simulation', 'मोंटे कार्लो सिमुलेशन', 'Monte Carlo simulation'], 's.risk': ['Sizing and risk checks', 'साइज़ और जोखिम जाँच', 'Sizing aur risk checks'], 's.summary': ['Final summary', 'अंतिम सारांश', 'Final summary'],
  'w.data': ['Are the prices complete, consistent and fresh enough to use?', 'क्या भाव पूरे, सही और इतने ताज़ा हैं कि इस्तेमाल हों?', 'Kya prices poore, sahi aur fresh hain?'],
  'w.chart': ['Where is the price compared with today\'s first 15 minutes and recent days?', 'आज के पहले 15 मिनट और हाल के दिनों की तुलना में भाव कहाँ है?', 'Aaj ke pehle 15 minute aur recent dinon ke comparison mein price kahan hai?'],
  'w.volume': ['Is it trading more than usual, and is it easy to get in and out?', 'क्या सामान्य से ज़्यादा ट्रेड हो रहा है, और आना-जाना आसान है?', 'Kya normal se zyada trade ho raha hai, aur aana-jaana aasan hai?'],
  'w.news': ['What headlines did the engine collect, and what is their tone?', 'इंजन ने कौन-सी सुर्खियाँ जुटाईं और उनका टोन क्या है?', 'Engine ne kaunsi headlines collect ki aur unka tone kya hai?'],
  'w.trend': ['Is the bigger trend up, and is the stock stretched or unusually jumpy?', 'क्या बड़ा ट्रेंड ऊपर है, और क्या शेयर खिंचा हुआ या बहुत उछलने वाला है?', 'Kya bada trend upar hai, aur kya stock stretched ya bahut jumpy hai?'],
  'w.entry': ['Has a 5-minute candle closed above the opening-range high inside the entry window?', 'क्या एंट्री समय में कोई 5-मिनट कैंडल ओपनिंग-रेंज के ऊपर बंद हुई?', 'Kya entry window mein koi 5-minute candle opening-range high ke upar band hui?'],
  'w.exit': ['Where would the stop and the target go, and is the stop wider than normal noise?', 'स्टॉप और टारगेट कहाँ होंगे, और क्या स्टॉप सामान्य हलचल से दूर है?', 'Stop aur target kahan honge, aur kya stop normal noise se door hai?'],
  'w.history': ['What happened when the same rule fired on real past sessions?', 'असली पिछले सत्रों में यही नियम लगने पर क्या हुआ?', 'Asli past sessions mein yahi rule lagne pe kya hua?'],
  'w.montecarlo': ['Replaying the rest of the day thousands of times from the stock\'s own past moves.', 'शेयर की अपनी पुरानी चालों से बाकी दिन को हज़ारों बार दोहराना।', 'Stock ke apne purane moves se baaki din ko hazaron baar replay karna.'],
  'w.risk': ['How much to buy so a stop-out stays within your rules, and does every rule pass?', 'कितना ख़रीदें कि स्टॉप लगने पर भी नियम न टूटें, और क्या हर नियम पास है?', 'Kitna kharidein ki stop lagne pe bhi rules na tootein, aur kya har rule pass hai?'],
  'w.summary': ['Putting it together in plain words.', 'सब मिलाकर सरल शब्दों में।', 'Sab milake simple words mein.'],
  // step result lines
  'l.data': ['{bars} bars over {sessions} sessions ({full} complete). {issues}', '{sessions} सत्रों में {bars} बार ({full} पूरे)। {issues}', '{sessions} sessions mein {bars} bars ({full} complete). {issues}'],
  'l.data.ok': ['No problems found.', 'कोई समस्या नहीं मिली।', 'Koi problem nahi mili.'],
  'l.data.issues': ['Found: {list}.', 'मिला: {list}।', 'Mila: {list}.'],
  'i.invalid': ['{n} inconsistent bars (dropped)', '{n} गड़बड़ बार (हटाए)', '{n} galat bars (hataye)'], 'i.gaps': ['{n} missing 5-minute slots', '{n} ग़ायब 5-मिनट स्लॉट', '{n} missing 5-minute slots'], 'i.outliers': ['{n} unusually large jumps', '{n} असामान्य बड़ी छलाँगें', '{n} unusual badi jumps'],
  'i.stale': ['the newest bar is {m} min old while the market is open', 'बाज़ार खुला है पर ताज़ा बार {m} मिनट पुराना', 'market open hai par latest bar {m} min purana'], 'i.noVol': ['no volume in this data', 'इस डेटा में वॉल्यूम नहीं', 'is data mein volume nahi'],
  'i.ref': ['the quote differs from the last close by {p}', 'भाव पिछले क्लोज़ से {p} अलग', 'quote last close se {p} alag'], 'i.few': ['only {n} complete sessions (15 needed)', 'सिर्फ़ {n} पूरे सत्र (15 चाहिए)', 'sirf {n} complete sessions (15 chahiye)'],
  'l.chart.or': ['Opening range {lo} to {hi}. The price ({last}) is {where} it.', 'ओपनिंग रेंज {lo} से {hi}। भाव ({last}) इसके {where} है।', 'Opening range {lo} se {hi}. Price ({last}) iske {where} hai.'],
  'l.chart.nor': ['Session {day}: {chg} from the open; day range {rng} (usual {avg}).', 'सत्र {day}: ओपन से {chg}; दिन की रेंज {rng} (सामान्य {avg})।', 'Session {day}: open se {chg}; din ki range {rng} (usual {avg}).'],
  'where.above': ['above', 'ऊपर', 'upar'], 'where.below': ['below', 'नीचे', 'neeche'], 'where.inside': ['inside', 'अंदर', 'andar'],
  'l.vol': ['Volume so far is {x}× the usual for this time of day. Liquidity: {tier}.', 'अब तक वॉल्यूम दिन के इस समय के सामान्य का {x}× है। लिक्विडिटी: {tier}।', 'Ab tak volume is time ke usual ka {x}× hai. Liquidity: {tier}.'],
  'l.vol.none': ['This data has no volume, so liquidity could not be checked here.', 'इस डेटा में वॉल्यूम नहीं, इसलिए लिक्विडिटी यहाँ नहीं जाँची जा सकी।', 'Is data mein volume nahi, isliye liquidity yahan check nahi ho payi.'],
  'tier.high': ['high', 'ऊँची', 'high'], 'tier.medium': ['medium', 'मध्यम', 'medium'], 'tier.low': ['low', 'कम', 'low'], 'tier.unknown': ['unknown', 'अज्ञात', 'unknown'],
  'l.news': ['{n} headlines: {p} with positive words, {m} with negative words. Newest {age}.', '{n} सुर्खियाँ: {p} सकारात्मक शब्दों वाली, {m} नकारात्मक। सबसे नई {age}।', '{n} headlines: {p} positive words wali, {m} negative. Sabse nayi {age}.'],
  'l.news.none': ['No headlines were collected for this symbol. The engine fetches news only for its 20 strongest candidates.', 'इस सिंबल की कोई सुर्ख़ी नहीं जुटी। इंजन सिर्फ़ अपने 20 सबसे मज़बूत उम्मीदवारों की ख़बरें लाता है।', 'Is symbol ki koi headline collect nahi hui. Engine sirf apne 20 strongest candidates ki news laata hai.'],
  'l.trend': ['{n} of 3 trend checks up, RSI {rsi}, daily range {atr}%.', '3 में से {n} ट्रेंड जाँच ऊपर, RSI {rsi}, दैनिक रेंज {atr}%।', '3 mein se {n} trend checks upar, RSI {rsi}, daily range {atr}%.'],
  'l.trend.none': ['No daily history for this symbol, so the trend was not checked.', 'इस सिंबल का दैनिक इतिहास नहीं, इसलिए ट्रेंड नहीं जाँचा।', 'Is symbol ki daily history nahi, isliye trend check nahi hua.'],
  'l.entry.next': ['NSE is closed. Planning for the next session at the latest close, {px}, from {t} IST.', 'NSE बंद है। अगले सत्र के लिए ताज़ा क्लोज़ {px} पर, {t} IST से योजना।', 'NSE band hai. Next session ke liye latest close {px} pe, {t} IST se plan.'],
  'l.entry.trig': ['Triggered: the {t} candle closed at {px}, above the range high.', 'शर्त पूरी: {t} की कैंडल {px} पर रेंज के ऊपर बंद हुई।', 'Trigger: {t} ki candle {px} pe range high ke upar band hui.'],
  'l.entry.rebased': ['Triggered at {t} ({ago} min ago). The practice plan is re-based on the price now, {px}.', '{t} पर शर्त पूरी ({ago} मिनट पहले)। अभ्यास योजना अभी के भाव {px} पर।', '{t} pe trigger ({ago} min pehle). Practice plan abhi ke price {px} pe.'],
  'l.entry.waiting': ['Not yet: needs a 5-minute close above {lvl}, {d} away.', 'अभी नहीं: {lvl} के ऊपर 5-मिनट क्लोज़ चाहिए, {d} दूर।', 'Abhi nahi: {lvl} ke upar 5-minute close chahiye, {d} door.'],
  'l.entry.wait': ['The opening range is still forming (first 15 minutes).', 'ओपनिंग रेंज अभी बन रही है (पहले 15 मिनट)।', 'Opening range abhi ban rahi hai (pehle 15 minute).'],
  'l.entry.expired': ['The entry window closed at {t} without a breakout.', 'एंट्री समय {t} पर बिना ब्रेकआउट ख़त्म हुआ।', 'Entry window {t} pe bina breakout khatam hua.'],
  'l.entry.noToday': ['NSE is open but today\'s bars are not in the latest snapshot yet (newest: {d}).', 'NSE खुला है पर आज के बार ताज़ा स्नैपशॉट में अभी नहीं (नवीनतम: {d})।', 'NSE open hai par aaj ke bars latest snapshot mein abhi nahi (latest: {d}).'],
  'l.exit': ['Stop {stop} ({rule}), target {target} = {tR}R. Risk {rp} of the price.', 'स्टॉप {stop} ({rule}), टारगेट {target} = {tR}R। जोखिम भाव का {rp}।', 'Stop {stop} ({rule}), target {target} = {tR}R. Risk price ka {rp}.'],
  'l.hist': ['Fired on {f} of {s} past sessions: {tg} targets, {st} stops, {n} neither. Average {r} after costs.', '{s} पिछले सत्रों में से {f} पर लगा: {tg} टारगेट, {st} स्टॉप, {n} कोई नहीं। लागत के बाद औसत {r}।', '{s} past sessions mein se {f} pe laga: {tg} targets, {st} stops, {n} neither. Costs ke baad average {r}.'],
  'l.mc': ['{n} replays: target first {tf}, stop first {sf}, neither {ne}. Average {ev} after costs.', '{n} रीप्ले: टारगेट पहले {tf}, स्टॉप पहले {sf}, कोई नहीं {ne}। लागत के बाद औसत {ev}।', '{n} replays: target pehle {tf}, stop pehle {sf}, neither {ne}. Costs ke baad average {ev}.'],
  'l.mc.fail': ['Could not simulate: {why}.', 'सिमुलेशन नहीं हो सका: {why}।', 'Simulation nahi ho saka: {why}.'], 'mc.few': ['fewer than 15 complete past sessions', '15 से कम पूरे पिछले सत्र', '15 se kam complete past sessions'], 'mc.late': ['too little of the session is left', 'सत्र में बहुत कम समय बचा', 'session mein bahut kam time bacha'],
  'l.risk': ['{q} {u}, about {cost}. Loss at the stop about {loss} including costs. {p} of {n} checks passed.', '{q} {u}, लगभग {cost}। स्टॉप पर नुकसान लागत सहित लगभग {loss}। {n} में से {p} जाँच पास।', '{q} {u}, lagbhag {cost}. Stop pe loss costs ke saath lagbhag {loss}. {n} mein se {p} checks pass.'],
  // evidence: checked / why / meaning / invalidation
  'e.data.c': ['Every bar\'s prices are positive and consistent (low ≤ open, close ≤ high); missing 5-minute slots; one-bar moves over 8 standard deviations; the age of the newest bar; whether volume is present; that the quote you see matches the last close.', 'हर बार के भाव धनात्मक और सुसंगत (लो ≤ ओपन, क्लोज़ ≤ हाई); ग़ायब 5-मिनट स्लॉट; 8 मानक विचलन से बड़ी चाल; ताज़ा बार की उम्र; वॉल्यूम है या नहीं; दिख रहा भाव पिछले क्लोज़ से मेल खाता है या नहीं।', 'Har bar ke prices positive aur consistent (low ≤ open, close ≤ high); missing 5-minute slots; 8 standard deviation se badi moves; latest bar ki age; volume hai ya nahi; dikhta quote last close se match karta hai ya nahi.'],
  'e.data.w': ['Every later number is built on these bars. Bad data quietly makes every result wrong.', 'आगे का हर अंक इन्हीं बार पर बनता है। ख़राब डेटा चुपचाप हर नतीजे को ग़लत कर देता है।', 'Aage ka har number inhi bars pe banta hai. Kharab data chupchaap har result galat kar deta hai.'],
  'e.data.i': ['A trading halt, a split or bonus not adjusted in the data, or a feed that stopped updating.', 'ट्रेडिंग रुकना, डेटा में बिना समायोजन का स्प्लिट या बोनस, या रुका हुआ फ़ीड।', 'Trading halt, data mein bina adjust kiya split ya bonus, ya ruka hua feed.'],
  'e.chart.c': ['The opening range (first 15 minutes: highest high and lowest low), where the price is now against it, today\'s range against the usual daily range, and the previous day\'s and 5-day highs and lows.', 'ओपनिंग रेंज (पहले 15 मिनट: सबसे ऊँचा हाई और सबसे नीचा लो), अभी भाव उसके मुक़ाबले कहाँ है, आज की रेंज बनाम सामान्य दैनिक रेंज, और पिछले दिन व 5 दिन के हाई-लो।', 'Opening range (pehle 15 minute: highest high aur lowest low), price abhi uske against kahan hai, aaj ki range vs usual daily range, aur pichhle din aur 5 din ke high-low.'],
  'e.chart.w': ['The opening-range breakout rule the engine uses is defined by these levels.', 'इंजन का ओपनिंग-रेंज ब्रेकआउट नियम इन्हीं स्तरों से तय होता है।', 'Engine ka opening-range breakout rule inhi levels se define hota hai.'],
  'e.chart.i': ['A fast reversal back inside the range, or a gap the next morning.', 'तेज़ी से रेंज के अंदर वापसी, या अगली सुबह का गैप।', 'Tezi se range ke andar wapas aana, ya agli subah ka gap.'],
  'e.vol.c': ['Volume traded so far today against the median for the same time of day over the last 20 sessions, and the average daily traded value.', 'आज अब तक का वॉल्यूम बनाम पिछले 20 सत्रों में दिन के इसी समय का मीडियन, और औसत दैनिक ट्रेड मूल्य।', 'Aaj ab tak ka volume vs pichhle 20 sessions mein same time ka median, aur average daily traded value.'],
  'e.vol.w': ['Breakouts on heavy volume are more often followed through; thin names cost more to trade (wider spreads, more slippage).', 'भारी वॉल्यूम वाले ब्रेकआउट ज़्यादा टिकते हैं; कम ट्रेड वाले शेयरों में आना-जाना महँगा (चौड़ा स्प्रेड, ज़्यादा स्लिपेज)।', 'Heavy volume wale breakouts zyada tikte hain; thin stocks mein aana-jaana mehenga (wide spread, zyada slippage).'],
  'e.vol.i': ['A block deal or index rebalancing can inflate one day\'s volume.', 'ब्लॉक डील या इंडेक्स बदलाव एक दिन का वॉल्यूम बढ़ा सकते हैं।', 'Block deal ya index rebalancing ek din ka volume badha sakti hai.'],
  'e.news.c': ['Headlines the engine collected from Google News and Yahoo Finance for this symbol, each tagged by counting positive and negative words.', 'इंजन ने इस सिंबल के लिए Google News और Yahoo Finance से जो सुर्खियाँ जुटाईं, हर एक में सकारात्मक-नकारात्मक शब्द गिनकर।', 'Engine ne is symbol ke liye Google News aur Yahoo Finance se jo headlines collect ki, har ek mein positive-negative words gin ke.'],
  'e.news.w': ['News explains many big moves. A word count is crude: it cannot read sarcasm, context or importance.', 'ख़बरें कई बड़ी चालों की वजह होती हैं। शब्द गिनती मोटा तरीका है: व्यंग्य, संदर्भ या महत्व नहीं समझती।', 'News kai badi moves ki wajah hoti hai. Word count crude hai: sarcasm, context ya importance nahi samajhta.'],
  'e.news.i': ['Results, a regulator\'s order, or market-wide news after the engine\'s last run.', 'इंजन के पिछले रन के बाद नतीजे, नियामक का आदेश, या पूरे बाज़ार की ख़बर।', 'Engine ke last run ke baad results, regulator ka order, ya poore market ki news.'],
  'e.trend.c': ['Price against its 20-, 50- and 200-day averages; RSI (14) for stretched moves; ATR % for how jumpy it is; returns over 1 week to 1 year.', 'भाव बनाम 20, 50 और 200-दिन औसत; खिंचाव के लिए RSI (14); उछाल के लिए ATR %; 1 हफ़्ते से 1 साल तक का रिटर्न।', 'Price vs 20, 50 aur 200-day average; stretch ke liye RSI (14); jumpiness ke liye ATR %; 1 week se 1 year tak ke returns.'],
  'e.trend.w': ['Breakouts with the bigger trend tend to work more often than those against it.', 'बड़े ट्रेंड की दिशा में ब्रेकआउट अक्सर उल्टी दिशा वालों से ज़्यादा चलते हैं।', 'Bade trend ki direction mein breakouts aksar ulti direction walon se zyada chalte hain.'],
  'e.trend.i': ['A sharp reversal, or an index-wide sell-off.', 'तेज़ पलटाव, या पूरे इंडेक्स में बिकवाली।', 'Tez reversal, ya poore index mein selling.'],
  'e.entry.c': ['Whether a completed 5-minute candle closed above the opening-range high, between {a} and {b}.', 'क्या {a} और {b} के बीच कोई पूरी 5-मिनट कैंडल ओपनिंग-रेंज के ऊपर बंद हुई।', 'Kya {a} aur {b} ke beech koi complete 5-minute candle opening-range high ke upar band hui.'],
  'e.entry.w': ['This is the trigger of the opening-range breakout rule. Without it there is no setup.', 'यह ओपनिंग-रेंज ब्रेकआउट नियम का ट्रिगर है। इसके बिना कोई सेटअप नहीं।', 'Ye opening-range breakout rule ka trigger hai. Iske bina koi setup nahi.'],
  'e.entry.i': ['The candle that confirms can still be followed by a fall back into the range.', 'पुष्टि वाली कैंडल के बाद भी भाव रेंज के अंदर लौट सकता है।', 'Confirm karne wali candle ke baad bhi price range ke andar laut sakta hai.'],
  'e.exit.c': ['The stop from the rule you chose, the target as a multiple of the risk, and the typical high-to-low wiggle of one 5-minute bar at this time of day.', 'आपके चुने नियम से स्टॉप, जोखिम के गुणक के रूप में टारगेट, और दिन के इस समय एक 5-मिनट बार की सामान्य हलचल।', 'Aapke chune rule se stop, risk ke multiple ke roop mein target, aur din ke is time ek 5-minute bar ki typical hilne ki range.'],
  'e.exit.w': ['A stop narrower than normal noise gets hit by chance; a very wide one makes each loss big.', 'सामान्य हलचल से पास का स्टॉप संयोग से लग जाता है; बहुत दूर का हर नुकसान बड़ा करता है।', 'Normal noise se paas ka stop chance se lag jaata hai; bahut door wala har loss bada karta hai.'],
  'e.exit.i': ['Gaps: a stop is an order, not a promise. It can fill below the stop.', 'गैप: स्टॉप एक ऑर्डर है, वादा नहीं। यह स्टॉप से नीचे भी भर सकता है।', 'Gap: stop ek order hai, promise nahi. Ye stop se neeche bhi fill ho sakta hai.'],
  'e.hist.c': ['The same entry, stop and target rule applied to every complete past session in the data. Each day is listed below the results.', 'वही एंट्री, स्टॉप और टारगेट नियम डेटा के हर पूरे पिछले सत्र पर। हर दिन नतीजों के नीचे सूचीबद्ध है।', 'Wahi entry, stop aur target rule data ke har complete past session pe. Har din results ke neeche list hai.'],
  'e.hist.w': ['These are real past days, not a model. They show how the rule actually behaved on this stock.', 'ये असली पिछले दिन हैं, मॉडल नहीं। ये दिखाते हैं कि इस शेयर पर नियम असल में कैसा चला।', 'Ye asli past days hain, model nahi. Ye dikhate hain ki is stock pe rule asal mein kaisa chala.'],
  'e.hist.i': ['A small sample: a few lucky or unlucky days can swing the average a lot.', 'छोटा नमूना: कुछ अच्छे-बुरे दिन औसत को बहुत बदल सकते हैं।', 'Chhota sample: kuch lucky ya unlucky din average ko bahut badal sakte hain.'],
  'e.mc.c': ['The rest of the session rebuilt {n} times by drawing the stock\'s own past 5-minute moves from the same time of day (±10 minutes). A bar that touches both the stop and the target counts as the stop.', 'बाकी सत्र {n} बार दोबारा बनाया, शेयर की अपनी पुरानी 5-मिनट चालें दिन के उसी समय (±10 मिनट) से लेकर। जो बार स्टॉप और टारगेट दोनों छुए, उसे स्टॉप गिना।', 'Baaki session {n} baar dobara banaya, stock ke apne purane 5-minute moves din ke same time (±10 minute) se leke. Jo bar stop aur target dono chhue, use stop gina.'],
  'e.mc.w': ['It shows the range of outcomes this stock\'s own behaviour allows, including costs. It is a model of the past, not a forecast.', 'यह दिखाता है कि इस शेयर का अपना व्यवहार किन नतीजों की गुंजाइश देता है, लागत सहित। यह अतीत का मॉडल है, भविष्यवाणी नहीं।', 'Ye dikhata hai ki is stock ka apna behaviour kin results ki gunjaish deta hai, costs ke saath. Ye past ka model hai, forecast nahi.'],
  'e.mc.i': ['Anything the past 5-minute moves do not contain: results, policy news, a market crash, a halt.', 'जो कुछ पुरानी 5-मिनट चालों में नहीं: नतीजे, नीतिगत ख़बर, बाज़ार गिरावट, ट्रेडिंग रुकना।', 'Jo kuch purane 5-minute moves mein nahi: results, policy news, market crash, halt.'],
  'e.risk.c': ['The quantity is the smallest of four limits: your max loss per trade ÷ risk per unit, the position cap, the max order and your available cash. Then every rule in your risk settings.', 'मात्रा चार सीमाओं में सबसे छोटी: प्रति ट्रेड अधिकतम नुकसान ÷ प्रति यूनिट जोखिम, पोज़िशन सीमा, अधिकतम ऑर्डर और उपलब्ध नक़द। फिर आपकी जोखिम सेटिंग्स का हर नियम।', 'Quantity chaar limits mein sabse chhoti: max loss per trade ÷ risk per unit, position cap, max order aur available cash. Phir aapki risk settings ka har rule.'],
  'e.risk.w': ['Sizing from the stop keeps one bad trade from doing outsized damage.', 'स्टॉप से साइज़ तय करना एक बुरे ट्रेड को बहुत नुकसान करने से रोकता है।', 'Stop se size decide karna ek bure trade ko bahut nuksaan karne se rokta hai.'],
  'e.risk.i': ['A gap past the stop, extra slippage, or costs from your actual broker.', 'स्टॉप के पार गैप, ज़्यादा स्लिपेज, या आपके असली ब्रोकर की लागत।', 'Stop ke paar gap, zyada slippage, ya aapke asli broker ki costs.'],
  // states and results
  'st.met.p': ['Every hard rule passed and no warning sign fired. That makes it a valid practice setup under these rules. It is not a prediction or a recommendation.', 'हर ज़रूरी नियम पास हुआ और कोई चेतावनी नहीं। इन नियमों के तहत यह एक मान्य अभ्यास सेटअप है। यह भविष्यवाणी या सलाह नहीं है।', 'Har zaroori rule pass hua aur koi warning nahi. In rules ke hisaab se ye valid practice setup hai. Ye prediction ya recommendation nahi hai.'],
  'st.waiting.p': ['No 5-minute candle has closed above the opening-range high ({lvl}) yet. The plan below is priced at that level and only applies if one does before {t}.', 'अभी तक कोई 5-मिनट कैंडल ओपनिंग-रेंज हाई ({lvl}) के ऊपर बंद नहीं हुई। नीचे की योजना उसी स्तर पर है और तभी लागू होगी जब {t} से पहले ऐसा हो।', 'Abhi tak koi 5-minute candle opening-range high ({lvl}) ke upar band nahi hui. Neeche ka plan usi level pe hai aur tabhi lagu hoga jab {t} se pehle aisa ho.'],
  'st.wait.p': ['The opening range is still forming. Come back after the first 15 minutes.', 'ओपनिंग रेंज अभी बन रही है। पहले 15 मिनट के बाद लौटें।', 'Opening range abhi ban rahi hai. Pehle 15 minute ke baad aao.'],
  'st.elevated.p': ['The setup exists, but warning signs fired (see "Against"). If you practise it, do it with care, or skip it.', 'सेटअप है, पर चेतावनियाँ मिलीं ("विरुद्ध" देखें)। अभ्यास करें तो सावधानी से, या छोड़ दें।', 'Setup hai, par warnings mili ("Against" dekho). Practice karo to dhyan se, ya chhod do.'],
  'st.failed.p': ['At least one hard rule failed: {list}. Under your rules this is not a valid setup.', 'कम से कम एक ज़रूरी नियम फ़ेल हुआ: {list}। आपके नियमों के तहत यह मान्य सेटअप नहीं है।', 'Kam se kam ek zaroori rule fail hua: {list}. Aapke rules ke hisaab se ye valid setup nahi hai.'],
  'st.expired.p': ['The entry window closed at {t} without a breakout. Nothing to practise today under this rule.', 'एंट्री समय {t} पर बिना ब्रेकआउट ख़त्म। इस नियम से आज अभ्यास के लिए कुछ नहीं।', 'Entry window {t} pe bina breakout khatam. Is rule se aaj practice ke liye kuch nahi.'],
  'st.insufficient.p': ['There is not enough clean data to judge this setup: {why}.', 'इस सेटअप को परखने के लिए पर्याप्त साफ़ डेटा नहीं: {why}।', 'Is setup ko judge karne ke liye kaafi clean data nahi: {why}.'],
  'st.closed.p': ['The NSE is closed. This plan uses the latest close ({px}) for the next session\'s first entry window ({t} IST). The next open can be far from this price.', 'NSE बंद है। यह योजना अगले सत्र की पहली एंट्री खिड़की ({t} IST) के लिए ताज़ा क्लोज़ ({px}) पर है। अगला ओपन इस भाव से काफ़ी दूर हो सकता है।', 'NSE band hai. Ye plan next session ki pehli entry window ({t} IST) ke liye latest close ({px}) pe hai. Agla open is price se kaafi door ho sakta hai.'],
  'why.noToday': ['today\'s bars have not arrived yet', 'आज के बार अभी नहीं आए', 'aaj ke bars abhi nahi aaye'],
  'r.plan': ['The practice plan', 'अभ्यास योजना', 'Practice plan'], 'r.planNote': ['Hypothetical numbers for practice. Tap any ⓘ or "Show me how".', 'अभ्यास के लिए काल्पनिक अंक। कोई ⓘ या "कैसे निकला" टैप करें।', 'Practice ke liye hypothetical numbers. Koi ⓘ ya "Show me how" tap karo.'],
  'p.entryS': ['Entry', 'एंट्री', 'Entry'],
  'p.observed': ['Observed price', 'देखा गया भाव', 'Observed price'], 'p.entry': ['Hypothetical entry', 'काल्पनिक एंट्री', 'Hypothetical entry'], 'p.stop': ['Stop-loss', 'स्टॉप-लॉस', 'Stop-loss'], 'p.target': ['Target', 'टारगेट', 'Target'],
  'p.size': ['Position size', 'पोज़िशन साइज़', 'Position size'], 'p.loss': ['Estimated loss at stop', 'स्टॉप पर अनुमानित नुकसान', 'Stop pe estimated loss'], 'p.gain': ['Potential gain at target', 'टारगेट पर संभावित फ़ायदा', 'Target pe possible gain'],
  'p.rr': ['Reward-to-risk', 'रिवॉर्ड-टू-रिस्क', 'Reward-to-risk'], 'p.window': ['Time window', 'समय सीमा', 'Time window'],
  'p.how': ['Show me how', 'कैसे निकला', 'Show me how'],
  'p.lossNote': ['Including costs. A gap can make the real loss bigger; this is not a maximum.', 'लागत सहित। गैप असली नुकसान बड़ा कर सकता है; यह अधिकतम सीमा नहीं है।', 'Costs ke saath. Gap asli loss bada kar sakta hai; ye maximum nahi hai.'],
  'p.gainNote': ['After costs, if the target is reached. Not a forecast.', 'लागत के बाद, अगर टारगेट पहुँचे। भविष्यवाणी नहीं।', 'Costs ke baad, agar target pahunche. Forecast nahi.'],
  'p.decided': ['Decided by: {k}', 'तय किया: {k}', 'Decide kiya: {k}'], 'lim.maxLoss': ['your max loss per trade', 'प्रति ट्रेड अधिकतम नुकसान', 'max loss per trade'], 'lim.positionCap': ['the position cap', 'पोज़िशन सीमा', 'position cap'], 'lim.maxOrder': ['the max order size', 'अधिकतम ऑर्डर', 'max order size'], 'lim.cash': ['your available cash', 'उपलब्ध नक़द', 'available cash'],
  'p.windowTxt': ['Entries {a}–{b}, out by {c} ({tz})', 'एंट्री {a}–{b}, {c} तक बाहर ({tz})', 'Entry {a}–{b}, {c} tak bahar ({tz})'],
  'r.whatif': ['What if?', 'अगर ऐसा हो तो?', 'Agar aisa ho to?'], 'r.whatif.s': ['Move the stop and target here or drag the lines on the chart. Size, loss and gain update instantly.', 'स्टॉप और टारगेट यहाँ खिसकाएँ या चार्ट पर रेखाएँ खींचें। साइज़, नुकसान और फ़ायदा तुरंत बदलते हैं।', 'Stop aur target yahan move karo ya chart pe lines drag karo. Size, loss aur gain turant update hote hain.'],
  'r.stopAt': ['Stop at', 'स्टॉप', 'Stop'], 'r.targetAt': ['Target at', 'टारगेट', 'Target'], 'r.maxLoss': ['Max loss per trade', 'प्रति ट्रेड अधिकतम नुकसान', 'Max loss per trade'],
  'r.stale': ['The simulation and history below were run for stop {s} and target {g}. Re-run them for your new levels:', 'नीचे का सिमुलेशन और इतिहास स्टॉप {s} और टारगेट {g} के लिए चला। नए स्तरों के लिए दोबारा चलाएँ:', 'Neeche ka simulation aur history stop {s} aur target {g} ke liye chala. Naye levels ke liye dobara chalao:'],
  'r.resim': ['Re-run steps 7 to 11', 'कदम 7 से 11 दोबारा चलाएँ', 'Steps 7 se 11 dobara chalao'], 'r.reset': ['Back to the rule', 'नियम पर वापस', 'Rule pe wapas'],
  'r.noneFor': ['Nothing in the checks argues for this plan right now.', 'अभी जाँचों में इस योजना के पक्ष में कुछ नहीं।', 'Abhi checks mein is plan ke favour mein kuch nahi.'], 'r.noneAgainst': ['Nothing flagged.', 'कुछ चिह्नित नहीं।', 'Kuch flag nahi hua.'],
  'r.for': ['For', 'पक्ष में', 'Favour mein'], 'r.against': ['Against', 'विरुद्ध', 'Against'], 'r.inval': ['It is wrong if…', 'यह ग़लत है अगर…', 'Ye galat hai agar…'],
  'r.tm': ['Time Machine', 'टाइम मशीन', 'Time Machine'], 'r.tm.s': ['Simulated outcomes (a model) and real past sessions (what actually happened), kept apart.', 'सिमुलेटेड नतीजे (मॉडल) और असली पिछले सत्र (जो असल में हुआ), अलग-अलग।', 'Simulated results (model) aur asli past sessions (jo asal mein hua), alag-alag.'],
  'r.sim': ['Simulated: {n} replays', 'सिमुलेटेड: {n} रीप्ले', 'Simulated: {n} replays'],
  'r.method.block': ['Block replays: runs of bars copied from one past session (about 6 bars at a time), so calm or wild afternoons stay calm or wild', 'ब्लॉक रीप्ले: एक पिछले सत्र से लगातार बार (लगभग 6 एक बार में) कॉपी होते हैं, ताकि शांत या तूफ़ानी दोपहर वैसी ही रहे', 'Block replays: ek past session se lagataar bars (lagbhag 6 ek baar mein) copy hote hain, taaki shaant ya toofani dopahar waisi hi rahe'],
  'r.method.iid': ['Bar-by-bar replays: each 5-minute move drawn on its own (the simpler method)', 'बार-दर-बार रीप्ले: हर 5-मिनट चाल अलग से चुनी गई (सरल तरीका)', 'Bar-by-bar replays: har 5-minute move alag se chuna gaya (simple tareeka)'],
  'r.conv': ['Standard error of the average: ±{se}R ({ok})', 'औसत की मानक त्रुटि: ±{se}R ({ok})', 'Average ki standard error: ±{se}R ({ok})'],
  'r.convOk': ['small enough to trust the second decimal', 'दूसरे दशमलव पर भरोसा करने लायक छोटी', 'doosre decimal pe bharosa karne layak chhoti'],
  'r.convNo': ['still wide after the maximum replays; read the average loosely', 'अधिकतम रीप्ले के बाद भी चौड़ी; औसत को मोटे तौर पर पढ़ें', 'maximum replays ke baad bhi wide; average ko mote taur pe padho'],
  'r.es': ['Worst 5% average', 'सबसे बुरे 5% का औसत', 'Sabse bure 5% ka average'], 'r.pLoss': ['Chance of a net loss', 'शुद्ध नुकसान की संभावना', 'Net loss ka chance'],
  'r.gap': ['{g} of replays gapped through the stop and filled worse than it.', '{g} रीप्ले स्टॉप के पार गैप हुए और उससे बुरे भाव पर भरे।', '{g} replays stop ke paar gap hue aur usse bure bhav pe bhare.'],
  'r.base': ['A simpler Time Machine on the same plan (bar by bar, exits at exactly the stop or target, before costs) said {a}; minus a flat cost {b}. The full method prices every exit after spread, slippage and charges: {c}.', 'एक सरल टाइम मशीन ने इसी योजना पर (बार-दर-बार, ठीक स्टॉप या टारगेट पर निकास, लागत से पहले) {a} कहा; एक समान लागत घटाकर {b}। पूरा तरीका हर निकास को स्प्रेड, स्लिपेज और शुल्क के बाद आँकता है: {c}।', 'Ek simple Time Machine ne isi plan pe (bar-by-bar, exactly stop ya target pe exit, costs se pehle) {a} kaha; flat cost ghata ke {b}. Poora tareeka har exit ko spread, slippage aur charges ke baad aankta hai: {c}.'], 'r.real': ['Real past sessions, same rule', 'असली पिछले सत्र, वही नियम', 'Asli past sessions, same rule'],
  'r.fan': ['Where the price went in the replays', 'रीप्ले में भाव कहाँ गया', 'Replays mein price kahan gaya'], 'r.fanNote': ['Bands hold the middle 50% and 90% of replays; the bright line is the median. Green paths reached the target first, red the stop.', 'पट्टियाँ बीच के 50% और 90% रीप्ले दिखाती हैं; चमकीली रेखा मीडियन है। हरे रास्ते पहले टारगेट पर, लाल पहले स्टॉप पर पहुँचे।', 'Bands beech ke 50% aur 90% replays dikhate hain; bright line median hai. Green paths pehle target pe, red pehle stop pe pahunche.'],
  'r.dist': ['Result of each replay, in R', 'हर रीप्ले का नतीजा, R में', 'Har replay ka result, R mein'],
  'r.evGross': ['Average before costs', 'लागत से पहले औसत', 'Costs se pehle average'], 'r.evNet': ['Average after costs', 'लागत के बाद औसत', 'Costs ke baad average'], 'r.median': ['Median replay', 'मीडियन रीप्ले', 'Median replay'],
  'r.mae': ['Typical dip against you', 'आम तौर पर उल्टी गिरावट', 'Typical ulta dip'], 'r.maeNote': ['Median {m} of the risk; 1 in 10 replays dipped more than {p} before the end.', 'जोखिम का मीडियन {m}; 10 में से 1 रीप्ले अंत से पहले {p} से ज़्यादा गिरा।', 'Risk ka median {m}; 10 mein se 1 replay end se pehle {p} se zyada gira.'],
  'r.costs': ['Costs per round trip ≈ {c}R', 'प्रति आने-जाने लागत ≈ {c}R', 'Per round trip cost ≈ {c}R'],
  'r.verdict': ['Verdict', 'निष्कर्ष', 'Verdict'],
  'v.tooFew': ['Too few outcomes to judge', 'परखने को बहुत कम नतीजे', 'Judge karne ko bahut kam results'], 'v.coinFlip': ['A coin flip', 'सिक्का उछालने जैसा', 'Coin flip jaisa'], 'v.breakEven': ['Close to break-even', 'बराबरी के क़रीब', 'Break-even ke kareeb'],
  'v.leansTarget': ['Above break-even in replays', 'रीप्ले में बराबरी से ऊपर', 'Replays mein break-even se upar'], 'v.stronglyTarget': ['Well above break-even in replays', 'रीप्ले में बराबरी से काफ़ी ऊपर', 'Replays mein break-even se kaafi upar'], 'v.leansStop': ['Below break-even in replays', 'रीप्ले में बराबरी से नीचे', 'Replays mein break-even se neeche'], 'v.stronglyStop': ['Well below break-even in replays', 'रीप्ले में बराबरी से काफ़ी नीचे', 'Replays mein break-even se kaafi neeche'],
  'v.note': ['Of replays that hit the stop or the target, {s} hit the target first. To break even at {r}R it needs {b} before costs and {bn} after costs.', 'जो रीप्ले स्टॉप या टारगेट पर पहुँचे, उनमें {s} पहले टारगेट पर। {r}R पर बराबरी के लिए लागत से पहले {b} और लागत के बाद {bn} चाहिए।', 'Jo replays stop ya target pe pahunche, unme {s} pehle target pe. {r}R pe break-even ke liye costs se pehle {b} aur costs ke baad {bn} chahiye.'],
  'r.sessions': ['Each past session', 'हर पिछला सत्र', 'Har past session'], 'r.notFired': ['did not fire', 'नहीं लगा', 'nahi laga'],
  'r.older': ['Older two-thirds', 'पुराने दो-तिहाई', 'Purane do-tihai'], 'r.recent': ['Recent third', 'हाल का एक-तिहाई', 'Recent ek-tihai'],
  'r.oos': ['Out-of-sample check', 'आउट-ऑफ़-सैंपल जाँच', 'Out-of-sample check'],
  'r.oosTxt': ['Model built only from {a} to {b}, then asked about {n} recent sessions it never saw ({c} to {d}) where the rule fired. It expected the target first {e} of the time; it actually happened {g}.', 'मॉडल सिर्फ़ {a} से {b} के डेटा से बना, फिर {n} हाल के अनदेखे सत्रों ({c} से {d}) पर पूछा गया जहाँ नियम लगा। उम्मीद थी कि {e} बार टारगेट पहले आएगा; असल में {g} हुआ।', 'Model sirf {a} se {b} ke data se bana, phir {n} recent unseen sessions ({c} se {d}) pe poocha jahan rule laga. Ummeed thi {e} baar target pehle; asal mein {g} hua.'],
  'r.oosNone': ['Not enough recent sessions where the rule fired to test it out of sample.', 'आउट-ऑफ़-सैंपल जाँच के लिए हाल के पर्याप्त सत्र नहीं जहाँ नियम लगा।', 'Out-of-sample test ke liye kaafi recent sessions nahi jahan rule laga.'],
  'r.oosWorse': ['Recent reality was clearly worse than the model expected. Trust the simulation less.', 'हाल की असलियत मॉडल की उम्मीद से साफ़ ख़राब रही। सिमुलेशन पर कम भरोसा करें।', 'Recent reality model ki ummeed se clearly kharab rahi. Simulation pe kam bharosa karo.'],
  'r.look': ['Look-ahead check', 'लुक-अहेड जाँच', 'Look-ahead check'], 'r.lookOk': ['Passed. The model used sessions from {a} to {b} only; the planned session ({c}) and anything after it were not used.', 'पास। मॉडल ने सिर्फ़ {a} से {b} तक के सत्र इस्तेमाल किए; योजना वाला सत्र ({c}) और उसके बाद का कुछ नहीं।', 'Pass. Model ne sirf {a} se {b} tak ke sessions use kiye; planned session ({c}) aur uske baad ka kuch nahi.'],
  'r.lookBad': ['Failed: the pool includes the planned session or later.', 'फ़ेल: पूल में योजना वाला सत्र या बाद का डेटा है।', 'Fail: pool mein planned session ya baad ka data hai.'],
  'r.grid': ['Sensitivity: other stops and targets', 'संवेदनशीलता: दूसरे स्टॉप और टारगेट', 'Sensitivity: doosre stops aur targets'], 'r.gridNote': ['Average result after costs, in R, for each combination on the same replays. The outlined cell is your plan. If only one cell looks good, the edge is fragile.', 'हर जोड़ी का लागत के बाद औसत नतीजा, R में, उन्हीं रीप्ले पर। घिरा हुआ खाना आपकी योजना है। सिर्फ़ एक खाना अच्छा दिखे तो बढ़त कमज़ोर है।', 'Har combination ka costs ke baad average result, R mein, same replays pe. Outlined cell aapka plan hai. Sirf ek cell achha dikhe to edge fragile hai.'],
  'r.limits': ['Model limits', 'मॉडल की सीमाएँ', 'Model limits'],
  'r.lim1': ['Assumes the future behaves like a reshuffled past; news, trends and shocks outside the data are invisible to it.', 'मानता है कि भविष्य फेंटे हुए अतीत जैसा होगा; डेटा से बाहर की ख़बरें, रुझान और झटके इसे नहीं दिखते।', 'Maanta hai ki future shuffled past jaisa hoga; data se bahar ki news, trends aur shocks ise nahi dikhte.'],
  'r.lim2': ['Copies runs of about 6 bars from one past session at a time. That keeps short streaks and busy spells, but not regimes longer than the data (about 60 sessions for NSE, 30 for crypto).', 'एक बार में एक पिछले सत्र से लगभग 6 बार कॉपी करता है। इससे छोटी लगातार चालें और व्यस्त दौर बचते हैं, पर डेटा से लंबे दौर नहीं (NSE के लगभग 60 सत्र, क्रिप्टो के 30)।', 'Ek baar mein ek past session se lagbhag 6 bars copy karta hai. Isse chhoti streaks aur busy spells bachte hain, par data se lambe regimes nahi (NSE ke lagbhag 60 sessions, crypto ke 30).'],
  'r.lim3': ['Costs are estimates for a typical discount broker; slippage and gaps can be worse in reality.', 'लागत एक आम डिस्काउंट ब्रोकर का अनुमान है; असलियत में स्लिपेज और गैप ज़्यादा हो सकते हैं।', 'Costs ek typical discount broker ka estimate hai; asliyat mein slippage aur gaps zyada ho sakte hain.'],
  'r.lim4': ['NSE data is delayed and limited to about 60 days; crypto data is 30 days from Binance.', 'NSE डेटा देरी वाला है और लगभग 60 दिनों का; क्रिप्टो डेटा Binance से 30 दिनों का।', 'NSE data delayed hai aur lagbhag 60 din ka; crypto data Binance se 30 din ka.'],
  'r.period': ['Data period {a} to {b}, {n} complete sessions, seed {s}, {r} replays, {ms}', 'डेटा अवधि {a} से {b}, {n} पूरे सत्र, सीड {s}, {r} रीप्ले, {ms}', 'Data period {a} se {b}, {n} complete sessions, seed {s}, {r} replays, {ms}'],
  'r.engine': ['The engine\'s recorded result (replay)', 'इंजन का दर्ज नतीजा (रीप्ले)', 'Engine ka recorded result (replay)'],
  'r.engineTxt': ['Recorded by the engine run of {t}, not re-run now. It tested {v} stop and target combinations and kept the best one on the same data it reports, so its numbers are optimistic (in-sample). Its score of {s} is a ranking, not a probability.', '{t} के इंजन रन में दर्ज, अभी दोबारा नहीं चला। इसने {v} स्टॉप-टारगेट जोड़ियाँ आज़माईं और उसी डेटा पर सबसे अच्छी रखी जिसकी रिपोर्ट देता है, इसलिए इसके अंक आशावादी (इन-सैंपल) हैं। इसका {s} स्कोर रैंकिंग है, संभावना नहीं।', '{t} ke engine run mein recorded, abhi dobara nahi chala. Isne {v} stop-target combinations try kiye aur usi data pe best rakha jiski report deta hai, isliye iske numbers optimistic (in-sample) hain. Iska {s} score ranking hai, probability nahi.'],
  'r.practise': ['Practise with paper money', 'नकली पैसे से अभ्यास करें', 'Paper money se practice karo'], 'r.practiseWait': ['Practise it if it triggers', 'शर्त पूरी हो तो अभ्यास करें', 'Trigger ho to practice karo'],
  'r.download': ['Download this analysis', 'यह विश्लेषण डाउनलोड करें', 'Ye analysis download karo'], 'r.another': ['Analyse another', 'दूसरा विश्लेषण', 'Doosra analyse karo'],
  'r.qtyNone': ['0 (the stop is too far for your loss limit)', '0 (आपकी नुकसान सीमा के लिए स्टॉप बहुत दूर)', '0 (aapki loss limit ke liye stop bahut door)'],
  // risk check sentences
  'ck.stopBelow': ['Stop below the entry', 'स्टॉप एंट्री से नीचे', 'Stop entry se neeche'], 'ck.targetAbove': ['Target above the entry', 'टारगेट एंट्री से ऊपर', 'Target entry se upar'], 'ck.size': ['At least one unit fits your rules ({q})', 'नियमों में कम से कम एक यूनिट ({q})', 'Rules mein kam se kam ek unit ({q})'],
  'ck.maxLoss': ['Loss at stop {l} within your {m} limit', 'स्टॉप पर नुकसान {l}, सीमा {m} के भीतर', 'Stop pe loss {l}, limit {m} ke andar'], 'ck.minOrder': ['Order {c} above the minimum {m}', 'ऑर्डर {c}, न्यूनतम {m} से ऊपर', 'Order {c}, minimum {m} se upar'],
  'ck.rewardRisk': ['Reward-to-risk {r} meets your minimum {m}', 'रिवॉर्ड-टू-रिस्क {r}, न्यूनतम {m} पूरा', 'Reward-to-risk {r}, minimum {m} poora'], 'ck.window': ['Entry time {t} inside {a}–{b}', 'एंट्री समय {t}, {a}–{b} के भीतर', 'Entry time {t}, {a}–{b} ke andar'],
  'ck.blocked': ['Not on your blocked list', 'आपकी रोक सूची में नहीं', 'Aapki blocked list mein nahi'], 'ck.tradesToday': ['{n} of {m} trades used today', 'आज {m} में से {n} ट्रेड हुए', 'Aaj {m} mein se {n} trades hue'],
  'ck.dailyLoss': ['Today\'s losses {s} plus this risk {l} within {m}', 'आज का नुकसान {s} और यह जोखिम {l}, {m} के भीतर', 'Aaj ka loss {s} plus ye risk {l}, {m} ke andar'], 'ck.cash': ['Cost {c} within available cash {a}', 'लागत {c}, उपलब्ध नक़द {a} के भीतर', 'Cost {c}, available cash {a} ke andar'],
  'ck.lossWithCosts': ['With costs the loss at stop is {l} (soft check, 10% leeway on {m})', 'लागत सहित स्टॉप पर नुकसान {l} (नरम जाँच, {m} पर 10% छूट)', 'Costs ke saath stop pe loss {l} (soft check, {m} pe 10% leeway)'], 'ck.paper': ['Paper trading only', 'सिर्फ़ पेपर ट्रेडिंग', 'Sirf paper trading'],
  // reasons
  'rs.triggered': ['Triggered: a 5-minute close above the range high at {at}', 'शर्त पूरी: {at} पर रेंज के ऊपर 5-मिनट क्लोज़', 'Trigger: {at} pe range high ke upar 5-minute close'], 'rs.rebased': ['The breakout was {ago} min ago; the price has moved {pct} since', 'ब्रेकआउट {ago} मिनट पहले हुआ; तब से भाव {pct} बदला', 'Breakout {ago} min pehle hua; tab se price {pct} badla'],
  'rs.trendUp': ['{n} of 3 trend checks up', '3 में से {n} ट्रेंड जाँच ऊपर', '3 mein se {n} trend checks upar'], 'rs.trendWeak': ['Only {n} of 3 trend checks up', 'सिर्फ़ 3 में से {n} ट्रेंड जाँच ऊपर', 'Sirf 3 mein se {n} trend checks upar'],
  'rs.volumeHigh': ['Volume {x}× usual for this time', 'इस समय सामान्य का {x}× वॉल्यूम', 'Is time usual ka {x}× volume'], 'rs.thin': ['Low liquidity: costs and slippage are higher', 'कम लिक्विडिटी: लागत और स्लिपेज ज़्यादा', 'Low liquidity: costs aur slippage zyada'],
  'rs.simPositive': ['Simulation average {ev} after costs', 'सिमुलेशन औसत लागत के बाद {ev}', 'Simulation average costs ke baad {ev}'], 'rs.simNegative': ['Simulation average {ev} after costs', 'सिमुलेशन औसत लागत के बाद {ev}', 'Simulation average costs ke baad {ev}'],
  'rs.histPositive': ['{n} real past sessions averaged {r} after costs', '{n} असली पिछले सत्रों का औसत लागत के बाद {r}', '{n} asli past sessions ka average costs ke baad {r}'], 'rs.histNegative': ['{n} real past sessions averaged {r} after costs', '{n} असली पिछले सत्रों का औसत लागत के बाद {r}', '{n} asli past sessions ka average costs ke baad {r}'],
  'rs.histFew': ['Only {n} past sessions where the rule fired: a thin sample', 'सिर्फ़ {n} पिछले सत्र जहाँ नियम लगा: छोटा नमूना', 'Sirf {n} past sessions jahan rule laga: chhota sample'], 'rs.oosWorse': ['Out of sample the target came first {got}, below the {exp} expected', 'आउट-ऑफ़-सैंपल में टारगेट पहले {got}, अपेक्षित {exp} से कम', 'Out of sample mein target pehle {got}, expected {exp} se kam'],
  'rs.newsPos': ['{n} headlines, tone positive (word count)', '{n} सुर्खियाँ, टोन सकारात्मक (शब्द गिनती)', '{n} headlines, tone positive (word count)'], 'rs.newsNeg': ['{n} headlines, tone negative (word count)', '{n} सुर्खियाँ, टोन नकारात्मक (शब्द गिनती)', '{n} headlines, tone negative (word count)'], 'rs.newsNone': ['No news checked for this symbol', 'इस सिंबल की ख़बर नहीं जाँची', 'Is symbol ki news check nahi hui'],
  'rs.flag_overbought': ['RSI {rsi}: stretched after a big run', 'RSI {rsi}: बड़ी तेज़ी के बाद खिंचा हुआ', 'RSI {rsi}: badi tezi ke baad stretched'], 'rs.flag_oversold': ['RSI {rsi}: beaten down', 'RSI {rsi}: दबा हुआ', 'RSI {rsi}: beaten down'], 'rs.flag_downtrend': ['Below all three moving averages', 'तीनों मूविंग एवरेज से नीचे', 'Teeno moving averages se neeche'], 'rs.flag_volatile': ['Unusually jumpy: daily range {atr}%', 'असामान्य उछाल: दैनिक रेंज {atr}%', 'Unusual jumpy: daily range {atr}%'],
  'l.exit.orUnknown': ['The next session has no opening range yet, so the stop is a fixed % below the entry.', 'अगले सत्र की ओपनिंग रेंज अभी नहीं बनी, इसलिए स्टॉप एंट्री से एक तय % नीचे है।', 'Next session ki opening range abhi bani nahi, isliye stop entry se fixed % neeche hai.'],
  'rs.exit_tight': ['The stop is inside normal 5-minute noise', 'स्टॉप सामान्य 5-मिनट हलचल के अंदर', 'Stop normal 5-minute noise ke andar'], 'rs.exit_wide': ['The stop is far away: each loss would be large', 'स्टॉप दूर है: हर नुकसान बड़ा होगा', 'Stop door hai: har loss bada hoga'],
  'rs.dataWarn': ['Data quality warnings (see step 1)', 'डेटा गुणवत्ता चेतावनी (कदम 1 देखें)', 'Data quality warnings (step 1 dekho)'], 'rs.moved': ['The price has run {pct} past the trigger', 'भाव ट्रिगर से {pct} आगे निकल चुका', 'Price trigger se {pct} aage nikal chuka'],
  'iv.stopBreak': ['The price trades at or below the stop ({stop})', 'भाव स्टॉप ({stop}) या नीचे जाए', 'Price stop ({stop}) ya neeche jaaye'], 'iv.flatBy': ['It is still open at {t}: close it (intraday)', '{t} तक खुला रहे: बंद करें (इंट्राडे)', '{t} tak open rahe: band karo (intraday)'], 'iv.backInRange': ['It closes back below the range high ({lvl})', 'रेंज हाई ({lvl}) के नीचे वापस बंद हो', 'Range high ({lvl}) ke neeche wapas band ho'], 'iv.newsShock': ['Major news hits the stock or the market', 'शेयर या बाज़ार पर बड़ी ख़बर आए', 'Stock ya market pe badi news aaye']
});

const RULE_OPTS = ['auto', 'or_mid', 'or_low', 'pct'];
export function render(v, [symArg]) {
  if (!symArg) return picker(v);
  return runView(v, decodeURIComponent(symArg).toUpperCase());
}

// ---------------------------------------------------------------- picker
function picker(v) {
  const s = settings();
  const picks = [...engineIdeas('india', 5), ...engineIdeas('crypto', 3)];   // fresh candidates, else what the engine is watching
  v.innerHTML = `<div class="pagehead"><div><h1>${esc(t('nav.analysis'))}</h1><p>${esc(t('an.sub'))}</p></div></div>
  <div class="card accent-vi"><div class="cardhead"><h3>${icon('ai')} ${esc(t('an.how'))}</h3></div>
    <ol class="grid g4" style="list-style:none;margin:0;padding:0;gap:10px">${STEPS.map((k, i) => `<li style="display:flex;align-items:center;gap:10px;min-width:0"><span class="node" style="position:static;width:36px;height:36px;flex:none">${icon(STEP_ICON[k])}</span><span class="small"><b>${i + 1}.</b> ${esc(t('s.' + k))}</span></li>`).join('')}</ol>
    <p class="small muted" style="margin:12px 0 0">${esc(t('an.honest'))}</p></div>
  <div class="grid g2 section" style="margin-top:16px">
    <div class="card"><h3>${esc(t('an.choose'))}</h3><div class="inputwrap" style="margin:10px 0">${icon('search')}<input class="input" id="aq" placeholder="${esc(t('pick.ph'))}" autocomplete="off"></div><ul class="list" id="al" style="max-height:420px;overflow:auto"></ul></div>
    <div class="card"><h3>${esc(t('an.ideas'))}</h3><p class="small faint">${esc(t('score.note'))} ${info('score')}</p><ul class="list" id="ap">${picks.map(p => `<li class="btnrow" data-sym="${esc(p.sym)}" tabindex="0" role="button">${symBadge(p)}<div class="grow"><b class="ellipsis" style="display:block">${esc(p.name)}</b><span class="small faint">${esc(p.sym)}${p.idea === 'watch' ? ', ' + esc(t('an.watch')) : ''}${p.state_text ? '. ' + esc(p.state_text) : ''}</span></div><span class="tag vi">${Math.round(p.score)}/100</span></li>`).join('') || `<li>${empty(esc(t('home.noData')))}</li>`}</ul></div>
  </div>
  <details class="more section"><summary>${icon('settings')} ${esc(t('an.settings'))}</summary><div class="grid g2">
    <div class="field">${esc(t('an.pace'))}${seg('pace', [['paced', t('an.guided')], ['full', t('an.full')]], s.analysisPace)}</div>
    <div class="field"><span class="flabel">${esc(t('an.sims'))} ${info('monteCarlo')}</span>${seg('simn', [['20000', '20,000+'], ['100000', '100,000']], String(s.simN >= 100000 ? 100000 : 20000))}</div>
    <label class="field"><span class="flabel">${esc(t('an.seed'))} ${info('seed')}</span><input class="input" type="number" id="aseed" value="${s.seed}" min="1" step="1"></label>
    <label class="field">${esc(t('an.stopRule'))}<select class="input" id="arule">${RULE_OPTS.map(r => `<option value="${r}" ${s.stopRule === r ? 'selected' : ''}>${esc(t('an.rule.' + r))}</option>`).join('')}</select></label>
    <label class="field">${esc(t('an.stopPct'))}<input class="input" type="number" id="apct" value="${s.stopPct ?? 1}" min="0.1" max="10" step="0.1"></label>
    <label class="field"><span class="flabel">${esc(t('an.tR'))} ${info('R')}</span><input class="input" type="number" id="atr" value="${s.tR ?? 2}" min="0.5" max="6" step="0.5"></label>
  </div></details>`;
  const draw = () => {
    const q = v.querySelector('#aq').value.trim().toLowerCase();
    const rows = D.universe.filter(r => (r.kind === 'stock' || r.kind === 'crypto') && (!q || r.sym.toLowerCase().includes(q) || (r.name || '').toLowerCase().includes(q))).slice(0, 60);
    v.querySelector('#al').innerHTML = rows.map(r => symRow(r, {spark: false})).join('') || `<li class="muted">${esc(t('pick.none', {q}))}</li>`;
  };
  v.querySelector('#aq').addEventListener('input', draw); draw();
  const go = sym => location.hash = '#/analysis/' + encodeURIComponent(sym);
  onRowClick(v.querySelector('#al'), go); onRowClick(v.querySelector('#ap'), go);
  onSeg(v, 'pace', x => setSettings({analysisPace: x}));
  onSeg(v, 'simn', x => setSettings({simN: +x}));
  v.querySelector('#aseed').addEventListener('change', e => setSettings({seed: Math.max(1, Math.floor(+e.target.value) || 19)}));
  v.querySelector('#arule').addEventListener('change', e => setSettings({stopRule: e.target.value}));
  v.querySelector('#apct').addEventListener('change', e => setSettings({stopPct: clamp(+e.target.value || 1, 0.1, 10)}));
  v.querySelector('#atr').addEventListener('change', e => setSettings({tR: clamp(+e.target.value || 2, 0.5, 6)}));
  return bindLive(v);
}

// ---------------------------------------------------------------- the run
function runView(v, sym) {
  const row = findSym(sym);
  if (!row || (row.kind !== 'stock' && row.kind !== 'crypto')) { v.innerHTML = `<a class="linkbtn" href="#/analysis">${icon('left')}${esc(t('an.back'))}</a>${empty(esc(t('disc.notFound', {s: sym})))}`; return; }
  const market = marketOf(row), cur = CUR_OF[market], past = market === 'india' && !!education();   // a look back at an old day, never a plan
  const pastDay = past ? new Date((row.day || education().cutoff) + 'T12:00:00Z').toLocaleDateString('en-IN', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}) : '';
  const S = settings();
  let paced = S.analysisPace !== 'full', worker = null, runId = 0, started = 0, stepNo = 0, chart = null, fan = null, histo = null, R = null, whatif = null, pauseTimer = null;
  const lastQ = quoteLabel(sym);
  v.innerHTML = `<a class="linkbtn" href="#/analysis">${icon('left')}${esc(t('an.back'))}</a>
  <div class="pagehead" style="margin-top:8px"><div class="row" style="gap:14px">${symBadge(row)}<div><h1 style="font-size:clamp(24px,5vw,32px)">${esc(row.name)}</h1><div class="small muted">${esc(sym)} · ${esc(row.sector || '')}</div></div></div>
    <div class="right"><div class="mid" data-px="${esc(sym)}">${quote(sym) ? fmtPx(quote(sym).price, market) : '–'}</div><div class="small faint" data-qlabel="${esc(sym)}">${quoteDot(lastQ.kind)}${esc(lastQ.text)}</div></div></div>
  ${past ? `<div class="banner warn">${icon('history')}<div>${esc(t('edu.look', {d: pastDay}))}<div style="margin-top:8px">${todayLink(sym, {cls: 'btn sm'})}</div></div></div>` : ''}
  <div class="pipehead"><span class="runbadge" id="rb" aria-live="polite"></span><span class="grow"></span>${seg('pace2', [['paced', t('an.guided')], ['full', t('an.full')]], paced ? 'paced' : 'full')}<button class="btn sm ghost" id="again">${icon('refresh')}${esc(t('an.again'))}</button></div>
  <div class="cols"><div><ol class="pipeline" id="pipe">${STEPS.map((k, i) => `<li id="st-${k}" data-k="${k}"><span class="wire"></span><div class="node">${icon(STEP_ICON[k])}</div>
      <div class="stepcard"><button type="button" aria-expanded="false" aria-controls="ev-${k}"><div class="grow"><div class="st">${i + 1}. ${esc(t('s.' + k))} <span class="tag" data-tag>${esc(t('an.pending'))}</span><span class="small faint" data-ms></span></div>
        <div class="res" data-res>${esc(t('w.' + k))}</div><div class="meter" hidden><i></i></div></div>${icon('chevron', 'chev')}</button><div class="evidence" id="ev-${k}"></div></div></li>`).join('')}</ol></div>
    <div class="stack sticky"><div class="card"><div class="cardhead"><h3>${icon('candle')} ${esc(t('an.chartLive'))}</h3><span class="small faint" id="ctag"></span></div><div id="ch" class="chart h300"><div style="padding:16px" class="small muted">${esc(t('an.chartWait'))}</div></div>
      <div class="legend"><span><i style="background:var(--cy);opacity:.4"></i>${esc(t('glossary.or') === 'glossary.or' ? 'Opening range' : t('glossary.or'))}</span><span><i style="background:var(--text2)"></i>${esc(t('p.entry'))}</span><span><i style="background:var(--rd)"></i>${esc(t('p.stop'))}</span><span><i style="background:var(--em)"></i>${esc(t('p.target'))}</span></div></div>
      <div class="card tight"><div class="small muted" style="margin-bottom:8px">${esc(t('an.counters'))}</div><div class="tiles" style="grid-template-columns:1fr 1fr">
        <div class="tile"><div class="v num" id="cb">0</div><div class="small faint">${esc(t('an.c.bars'))}</div></div><div class="tile"><div class="v num" id="cs">0</div><div class="small faint">${esc(t('an.c.sessions'))}</div></div>
        <div class="tile"><div class="v num" id="cr">0</div><div class="small faint">${esc(t('an.c.replays'))}</div></div><div class="tile"><div class="v num" id="cc">0</div><div class="small faint">${esc(t('an.c.checks'))}</div></div></div></div></div></div>
  <div id="results"></div>`;
  const $ = s => v.querySelector(s);
  const li = k => $('#st-' + k);
  const setBadge = (html, cls = '') => { const rb = $('#rb'); rb.className = 'runbadge ' + cls; rb.innerHTML = html; };
  $('#pipe').addEventListener('click', e => { const b = e.target.closest('.stepcard>button'); if (!b) return; const c = b.parentElement, open = !c.hasAttribute('data-open'); c.toggleAttribute('data-open', open); b.setAttribute('aria-expanded', open); });
  onSeg(v, 'pace2', x => { paced = x === 'paced'; setSettings({analysisPace: x}); worker?.postMessage({type: 'pace', paced}); if (!paced) { clearTimeout(pauseTimer); worker?.postMessage({type: 'continue', id: runId}); } });
  $('#again').addEventListener('click', () => start());

  const ctxBase = (over = {}) => {
    const acc = account(market), st = past ? {open: false, phase: 'closed', key: row.day, min: 930, nextOpen: null} : statusFor(market, new Date(), newestStockDay() || null);
    const q = quote(sym), liveOk = q && (market === 'india' || String(q.src).startsWith('binance'));
    const sx = settings();
    const pick = [...(D.engine?.picks?.stock || []), ...(D.engine?.picks?.crypto || [])].find(p => p.sym === sym);
    const news = (D.engine?.desks?.news?.items || []).filter(n => n.sym === sym).concat(pick?.news || []).filter((n, i, a) => a.findIndex(x => x.title === n.title) === i);
    return {sym, market, base: BASE, builtAt: D.engine?.built_at || 0, builtIst: D.engine?.built_ist, now: Date.now(), status: {open: st.open, key: st.key, min: st.min, phase: st.phase, nextKey: st.nextOpen ? dayKeyIST(+st.nextOpen) : null},
      rules: {...rulesFor(market), ...(over.rules || {})}, settings: {stopRule: sx.stopRule || 'auto', stopPct: sx.stopPct ?? 1, tR: sx.tR ?? 2, n: sx.simN >= 100000 ? 100000 : 20000, seed: sx.seed || 19, ...(over.settings || {})},
      cash: acc.cash, today: todayFor(acc), news, newsCollected: !!(D.engine?.desks?.news), analyst: (D.engine?.analyst || []).find(a => a.sym === sym) || row.card || null,
      livePrice: liveOk ? q.price : null, refPrice: liveOk ? q.price : null, paced};
  };
  function start(kind = 'run', over = {}) {
    if (!worker) { worker = new Worker(new URL('../workers/analysis-worker.js', import.meta.url), {type: 'module'}); worker.onmessage = e => handle(e.data); worker.onerror = e => fail(e.message || 'worker error'); }
    clearTimeout(pauseTimer);
    const from = kind === 'run' ? 0 : STEPS.indexOf('exit');
    for (const k of STEPS.slice(from)) { const el = li(k); el.className = ''; el.querySelector('[data-tag]').textContent = t('an.pending'); el.querySelector('[data-ms]').textContent = ''; el.querySelector('[data-res]').textContent = t('w.' + k); el.querySelector('.evidence').innerHTML = ''; el.querySelector('.meter').hidden = true; }
    if (kind === 'run') { $('#results').innerHTML = ''; for (const id of ['cb', 'cs', 'cr', 'cc']) { const el = $('#' + id); el.dataset.v = 0; el.textContent = '0'; } }
    started = Date.now(); stepNo = from;
    setBadge(`<span class="dot on"></span>${esc(t('an.running', {t: fmtIST(new Date(), {sec: true})}))}`);
    worker.postMessage({type: kind, ctx: ctxBase(over)});
  }
  let current = 0;
  function handle(m) {
    if (m.type === 'step' && m.status === 'running') current = m.id;
    if (m.id && m.id < current) return;
    runId = m.id || runId;
    if (m.type === 'step') return onStep(m);
    if (m.type === 'progress') { const el = li(m.name), mt = el.querySelector('.meter'); mt.hidden = false; mt.querySelector('i').style.transform = 'scaleX(' + Math.min(1, m.done / m.total) + ')';
      if (m.name === 'data') { $('#cb').textContent = num(m.live); el.querySelector('[data-res]').innerHTML = `<span class="metric-live">${num(m.live)} bars · request ${m.done}/${m.total}</span>`; }
      if (m.name === 'montecarlo') { $('#cr').textContent = num(m.live); el.querySelector('[data-res]').innerHTML = `<span class="metric-live">${num(m.done)} / ${num(m.total)} replays</span>`; }
      return; }
    if (m.type === 'bars') return drawChart(m);
    if (m.type === 'done') return done(m);
    if (m.type === 'error') return fail(m.error);
  }
  function onStep(m) {
    const el = li(m.name); if (!el) return;
    if (m.status === 'running') {
      el.className = 'running'; el.querySelector('[data-tag]').textContent = t('an.runningTag'); el.querySelector('[data-tag]').className = 'tag cy';
      if (!reducedMotion()) el.scrollIntoView({block: 'nearest', behavior: 'smooth'});
      return;
    }
    const tagCls = {done: 'em', warning: 'am', failed: 'rd', skipped: ''}[m.status] || '';
    el.className = m.status; const tag = el.querySelector('[data-tag]'); tag.className = 'tag ' + tagCls; tag.textContent = t({done: 'an.doneTag', warning: 'an.warnTag', failed: 'an.failTag', skipped: 'an.skipTag'}[m.status] || 'an.doneTag');
    if (m.ms != null) el.querySelector('[data-ms]').textContent = t('an.took', {ms: m.ms < 1 ? '<1 ms' : m.ms < 1000 ? Math.round(m.ms) + ' ms' : (m.ms / 1000).toFixed(2) + ' s'});
    el.querySelector('.meter').hidden = true;
    if (m.status === 'failed') { el.querySelector('[data-res]').innerHTML = `<span class="dn">${esc(m.error || '')}</span>`; return; }
    if (m.status === 'skipped' || !m.data) return;
    const D2 = describe(m.name, m.data);
    el.querySelector('[data-res]').innerHTML = D2.line;
    el.querySelector('.evidence').innerHTML = evidence(m.name, m.data, D2);
    // counters and the chart follow the real results
    if (m.name === 'data') { countUp($('#cb'), m.data.bars, x => num(x)); countUp($('#cs'), m.data.full, x => num(x)); }
    if (m.name === 'chart' && chart && m.data.OR) chart.set({OR: m.data.OR});
    if (m.name === 'entry') chartLevels({entry: m.data.entry ?? m.data.need, mark: m.data.barIndex});
    if (m.name === 'exit') chartLevels({entry: m.data.entry, stop: m.data.stop, target: m.data.target});
    if (m.name === 'montecarlo' && m.data.n) countUp($('#cr'), m.data.n, x => num(x));
    if (m.name === 'risk') countUp($('#cc'), m.data.checks.length, x => num(x));
    stepNo = STEPS.indexOf(m.name) + 1;
    if (paced && m.name !== 'summary') {
      setBadge(`<span class="dot cy"></span>${esc(t('an.paused', {i: stepNo}))}`);
      pauseTimer = setTimeout(() => { worker.postMessage({type: 'continue', id: m.id}); setBadge(`<span class="dot on"></span>${esc(t('an.running', {t: fmtIST(new Date(started), {sec: true})}))}`); }, settings().mode === 'advanced' ? 700 : 1300);
    }
  }
  const reducedMotion = () => document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  function drawChart(m) {
    const box = $('#ch'); if (!m.today) return;
    box.innerHTML = '';
    chart = new Candles(box, {bars: m.today.b, times: m.today.t, vols: m.today.v, cur: m.cur, tz: m.tz, orLabel: 'Opening range'});
    $('#ctag').textContent = m.today.d + ' · ' + m.tz;
  }
  let levels = {};
  function chartLevels(x) {
    if (!chart) return;
    levels = {...levels, ...x};
    const lines = [];
    if (levels.entry) lines.push({key: 'entry', v: levels.entry, label: t('p.entry'), color: 'text2'});
    if (levels.stop) lines.push({key: 'stop', v: levels.stop, label: t('p.stop'), color: 'rd', drag: !!R});
    if (levels.target) lines.push({key: 'target', v: levels.target, label: t('p.target'), color: 'em', drag: !!R});
    chart.set({lines, marks: levels.mark != null ? [{i: levels.mark, v: chart.o.bars[levels.mark]?.[3], color: 'cy'}] : []});
  }
  function fail(e) {
    setBadge(`<span class="dot rd"></span>${esc(t('an.failedRun', {e}))}`, 'replay');
    $('#results').innerHTML = `<div class="banner risk section">${icon('warn')}<div>${esc(e)}<div class="row" style="margin-top:8px"><button class="btn sm" data-a="retry">${icon('refresh')}${esc(t('c.retry'))}</button></div></div></div>`;
    $('#results [data-a=retry]').addEventListener('click', () => start());
  }
  function done(m) {
    R = m.result;
    setBadge(`<span class="dot" style="background:var(--em)"></span>${esc(t('an.finished', {s: (R.totalMs / 1000).toFixed(2) + ' s', t: fmtIST(new Date(R.at), {sec: true})}))}`);
    whatif = R.exit ? {stop: R.exit.stop, target: R.exit.target, maxLoss: +R.rules.max_loss_per_trade_usd} : null;
    chartLevels({});
    renderResults();
    saveRun(R);
  }

  // ---------------------------------------------------------------- results
  function renderResults() {
    const box = $('#results'), S2 = R.summary, st = S2.state;
    const head = stateHead(st);
    box.innerHTML = `<section class="section stack" style="gap:16px">
      <div class="state ${st}" role="status"><div class="st-title">${icon(st === 'met' ? 'check' : st === 'waiting' ? 'clock' : st === 'elevated' ? 'warn' : st === 'failed' ? 'x' : st === 'closed' ? 'lock' : 'info')}${esc(t(past && st === 'closed' ? 'edu.case' : 'state.' + st))}</div><p>${head}</p></div>
      ${R.exit ? planBlock() : ''}
      ${reasonsBlock()}
      ${R.mc && R.mc.n ? tmBlock() : ''}
      ${engineBlock()}
      <div class="row">${R.exit && st !== 'insufficient' && tradable(market) ? `<button class="btn primary" data-a="practise">${icon('trade')}${esc(t(st === 'waiting' ? 'r.practiseWait' : 'r.practise'))}</button>` : ''}<button class="btn ghost" data-a="dl">${icon('dl')}${esc(t('r.download'))}</button><a class="btn ghost" href="#/analysis">${esc(t('r.another'))}</a></div>
      <p class="footnote">${esc(t('c.notAdvice'))} ${esc(t('c.simNotPrediction'))}</p></section>`;
    animateNumbers(box);
    if (R.mc && R.mc.n) {
      requestAnimationFrame(() => {
        const bars = box.querySelectorAll('.oddsbar i'); bars[0].style.width = R.mc.tf * 100 + '%'; bars[1].style.width = R.mc.sf * 100 + '%'; bars[2].style.width = R.mc.nei * 100 + '%';
      });
      fan = new Fan(box.querySelector('#fan'), {minutes: R.mc.minutes, ...R.mc.fan, entry: R.exit.entry, stop: R.exit.stop, target: R.exit.target, tz: R.market === 'crypto' ? 'UTC' : 'IST', labels: {entry: t('p.entryS'), stop: t('p.stop'), target: t('p.target')}});
      histo = new Histo(box.querySelector('#histo'), R.mc.hist);
    }
    box.addEventListener('click', onResultsClick);
    box.addEventListener('input', onWhatIf);
    if (R.exit) { chart && chart.set({onDrag: (k, val) => { if (k === 'stop') whatif.stop = Math.min(val, R.exit.entry * 0.9999); if (k === 'target') whatif.target = Math.max(val, R.exit.entry * 1.0001); syncWhatIf(true); }}); chartLevels({}); syncWhatIf(false); }
  }
  function stateHead(st) {
    const e = R.entry || {}, x = R.exit || {};
    if (st === 'met' || st === 'elevated') return esc(t('st.' + st + '.p'));
    if (st === 'waiting') return esc(e.mode === 'wait' ? t('st.wait.p') : t('st.waiting.p', {lvl: fmtPx(e.need, market), t: hm(e.winB)}));
    if (st === 'closed' && past) return esc(t('edu.case.p', {d: pastDay, px: fmtPx(x.entry, market)}));
    if (st === 'closed') return esc(t('st.closed.p', {px: fmtPx(x.entry, market), t: hm(e.entryMin)}));
    if (st === 'insufficient') return esc(t('st.insufficient.p', {why: e.mode === 'noToday' ? t('why.noToday') : R.mc?.reason ? t('mc.' + R.mc.reason) : !R.data?.enough ? t('i.few', {n: R.data?.full ?? 0}) : '–'}));
    if (e.mode === 'expired') return esc(t('st.expired.p', {t: hm(e.winB)}));
    const failed = (R.risk?.checks || []).filter(c => !c.ok && c.hard).map(c => checkText(c)).join('; ');
    return esc(t('st.failed.p', {list: failed}));
  }
  const P = (k, val, note, how, cls2 = '') => `<div class="tile ${cls2}"><div class="k small muted"><span>${esc(t('p.' + k))}</span>${note ? info(note) : ''}</div><div class="v num" data-w="${k}">${val}</div>${how ? `<button class="linkbtn small" data-how="${k}">${esc(t('p.how'))}</button><div class="formula" data-howbox="${k}" hidden></div>` : ''}</div>`;
  function planBlock() {
    const x = R.exit, q = quote(sym), ql = quoteLabel(sym);
    return `<div class="card"><div class="cardhead"><h3>${icon('target')} ${esc(t('r.plan'))}</h3><span class="small faint">${esc(t('r.planNote'))}</span></div>
      <div class="plan">
        <div class="tile"><div class="k small muted"><span>${esc(t('p.observed'))}</span></div><div class="v num" data-px="${esc(sym)}">${q ? fmtPx(q.price, market) : '–'}</div><div class="small faint" data-qlabel="${esc(sym)}">${quoteDot(ql.kind)}${esc(ql.text)}</div></div>
        ${P('entry', fmtPx(x.entry, market), 'breakout', true, 'entry')}${P('stop', fmtPx(x.stop, market), 'stopLoss', true, 'stop')}${P('target', fmtPx(x.target, market), 'target', true, 'target')}
        ${P('size', '', 'positionSize', true)}${P('loss', '', 'stopLoss', true)}${P('gain', '', 'target', true)}${P('rr', '', 'rewardRisk', true)}
        <div class="tile"><div class="k small muted"><span>${esc(t('p.window'))}</span></div><div class="small" style="margin-top:4px">${esc(t('p.windowTxt', {a: hm(R.entry.winA ?? 0), b: hm(R.entry.winB ?? 0), c: hm(x.until), tz: R.summary.window.tz}))}</div></div>
      </div>
      <p class="small faint" data-w="decided" style="margin:10px 0 0"></p><p class="small muted" style="margin:4px 0 0">${esc(t('p.lossNote'))}</p>
      <div class="divider"></div><h4>${esc(t('r.whatif'))}</h4><p class="small muted">${esc(t('r.whatif.s'))}</p>
      <div class="grid g3">
        <label class="field"><span class="row between"><span>${esc(t('r.stopAt'))}</span><b class="num" id="wsv"></b></span><input type="range" id="ws" min="${x.entry * 0.95}" max="${x.entry * 0.999}" step="${x.entry / 5000}" value="${x.stop}" style="--c:var(--rd)"></label>
        <label class="field"><span class="row between"><span>${esc(t('r.targetAt'))}</span><b class="num" id="wtv"></b></span><input type="range" id="wt" min="${x.entry * 1.001}" max="${x.entry * 1.08}" step="${x.entry / 5000}" value="${x.target}" style="--c:var(--em)"></label>
        <label class="field">${esc(t('r.maxLoss'))}<input class="input" type="number" id="wm" min="1" step="any" value="${R.rules.max_loss_per_trade_usd}"></label>
      </div>
      <div id="wstale" hidden class="banner warn" style="margin-top:10px">${icon('refresh')}<div><span id="wstalet"></span><div class="row" style="margin-top:8px"><button class="btn sm primary" data-a="resim">${esc(t('r.resim'))}</button><button class="btn sm ghost" data-a="wreset">${esc(t('r.reset'))}</button></div></div></div>
      <div id="wchecks" class="small" style="margin-top:10px"></div></div>`;
  }
  function calcWhatIf() {
    const x = R.exit, rules = {...R.rules, max_loss_per_trade_usd: whatif.maxLoss};
    const entry = x.entry, stop = whatif.stop, target = whatif.target, product = market === 'india' ? 'intraday' : 'spot';
    const sz = sizePosition({entry, stop, rules, cash: account(market).cash, fractional: market === 'crypto'});
    const costStop = roundTripCosts(market, product, sz.qty, entry, stop), costTarget = roundTripCosts(market, product, sz.qty, entry, target);
    const lossNet = sz.qty * (entry - stop) + costStop, gainNet = sz.qty * (target - entry) - costTarget;
    const rc = riskChecks({market, entry, stop, target, qty: sz.qty, rules, entryMin: x.entryMin, today: todayFor(account(market)), cash: account(market).cash, product, sym});
    return {entry, stop, target, sz, costStop, costTarget, lossNet, gainNet, rr: (target - entry) / (entry - stop), rrNet: lossNet > 0 ? gainNet / lossNet : null, rc, rules, product};
  }
  function syncWhatIf(fromDrag) {
    const box = $('#results'); if (!box || !R.exit) return;
    const c = calcWhatIf(), u = market === 'crypto' ? t('c.coins') : t('c.shares');
    const set = (k, html) => { const el = box.querySelector(`[data-w="${k}"]`); if (el) el.innerHTML = html; };
    set('stop', fmtPx(c.stop, market)); set('target', fmtPx(c.target, market));
    set('size', c.sz.qty > 0 ? `${qtyFmt(c.sz.qty, market === 'crypto' ? 6 : 0)} <span class="small muted">${esc(u)}</span>` : `<span class="small dn">${esc(t('r.qtyNone'))}</span>`);
    set('loss', `<span class="dn">${fmtMoney(-c.lossNet, market)}</span>`); set('gain', `<span class="up">${fmtMoney(c.gainNet, market, {sign: true})}</span>`);
    set('rr', `${c.rr.toFixed(2)} <span class="small muted">(${c.rrNet != null ? c.rrNet.toFixed(2) : '–'} ${esc(t('r.evNet').split(' ').slice(-2).join(' '))})</span>`);
    set('decided', esc(t('p.decided', {k: t('lim.' + c.sz.decidedBy)})));
    const ws = box.querySelector('#ws'), wt = box.querySelector('#wt');
    if (fromDrag) { ws.value = c.stop; wt.value = c.target; }
    rangeFill(ws); rangeFill(wt); box.querySelector('#wsv').textContent = fmtPx(c.stop, market); box.querySelector('#wtv').textContent = fmtPx(c.target, market);
    // formulas behind each number
    const how = {
      entry: R.entry.mode === 'triggered' && !R.entry.rebased ? `entry = close of the ${hm(R.entry.trigMin)} candle = <b>${fmtPx(R.entry.trigPx, market)}</b>` : R.entry.mode === 'waiting' ? `entry = opening-range high = <b>${fmtPx(R.entry.need, market)}</b>\n(only if a 5-minute candle closes above it)` : `entry = ${R.entry.rebased ? 'price now' : 'latest close'} = <b>${fmtPx(c.entry, market)}</b>`,
      stop: R.exit.rule === 'or_mid' && Math.abs(c.stop - R.exit.stop) < 1e-9 ? `stop = (range high + range low) ÷ 2\n     = (${fmtPx(R.chart.OR.hi, market)} + ${fmtPx(R.chart.OR.lo, market)}) ÷ 2 = <b>${fmtPx(c.stop, market)}</b>` : `stop = <b>${fmtPx(c.stop, market)}</b>  (${pct(-(1 - c.stop / c.entry) * 100)} from entry)`,
      target: `risk per unit = entry − stop = ${fmtPx(c.entry, market)} − ${fmtPx(c.stop, market)} = <b>${fmtPx(c.entry - c.stop, market)}</b>\ntarget = entry + ${c.rr.toFixed(2)} × risk = <b>${fmtPx(c.target, market)}</b>`,
      size: c.sz.limits.map(l => `${l.key.padEnd(11)} → ${qtyFmt(l.units, market === 'crypto' ? 6 : 0)}`).join('\n') + `\nsize = smallest = <b>${qtyFmt(c.sz.qty, market === 'crypto' ? 6 : 0)}</b>\n(max loss: ${fmtMoney(whatif.maxLoss, market)} ÷ ${fmtPx(c.entry - c.stop, market)} per unit)`,
      loss: `${qtyFmt(c.sz.qty, market === 'crypto' ? 6 : 0)} × ${fmtPx(c.entry - c.stop, market)} = ${fmtMoney(c.sz.qty * (c.entry - c.stop), market)}\n+ round-trip costs ${fmtMoney(c.costStop, market)}\n= <b>${fmtMoney(c.lossNet, market)}</b> (more after a gap)`,
      gain: `${qtyFmt(c.sz.qty, market === 'crypto' ? 6 : 0)} × ${fmtPx(c.target - c.entry, market)} = ${fmtMoney(c.sz.qty * (c.target - c.entry), market)}\n− round-trip costs ${fmtMoney(c.costTarget, market)}\n= <b>${fmtMoney(c.gainNet, market)}</b>`,
      rr: `(target − entry) ÷ (entry − stop) = ${fmtPx(c.target - c.entry, market)} ÷ ${fmtPx(c.entry - c.stop, market)} = <b>${c.rr.toFixed(2)}</b>\nafter costs: ${fmtMoney(c.gainNet, market)} ÷ ${fmtMoney(c.lossNet, market)} = <b>${c.rrNet != null ? c.rrNet.toFixed(2) : '–'}</b>`
    };
    for (const k in how) { const el = box.querySelector(`[data-howbox="${k}"]`); if (el) el.innerHTML = how[k]; }
    box.querySelector('#wchecks').innerHTML = c.rc.checks.map(ck => `<div class="row" style="gap:8px"><span class="${ck.ok ? 'up' : ck.hard ? 'dn' : 'warn'}">${ck.ok ? '✓' : ck.hard ? '✕' : '!'}</span>${esc(checkText(ck))}</div>`).join('');
    const changed = Math.abs(c.stop - R.exit.stop) > 1e-9 || Math.abs(c.target - R.exit.target) > 1e-9 || +whatif.maxLoss !== +R.rules.max_loss_per_trade_usd;
    box.querySelector('#wstale').hidden = !changed;
    if (changed) box.querySelector('#wstalet').textContent = t('r.stale', {s: fmtPx(R.exit.stop, market), g: fmtPx(R.exit.target, market)});
    if (chart) chartLevels({stop: c.stop, target: c.target});
  }
  function onWhatIf(e) {
    if (e.target.id === 'ws') whatif.stop = +e.target.value;
    else if (e.target.id === 'wt') whatif.target = +e.target.value;
    else if (e.target.id === 'wm') whatif.maxLoss = Math.max(0.01, +e.target.value || +R.rules.max_loss_per_trade_usd);
    else return;
    syncWhatIf(false);
  }
  function onResultsClick(e) {
    const h = e.target.closest('[data-how]'); if (h) { const b = $('#results').querySelector(`[data-howbox="${h.dataset.how}"]`); b.hidden = !b.hidden; return; }
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'resim') { const c = calcWhatIf(); $('#results').innerHTML = ''; start('resim', {settings: {stopPrice: c.stop, targetPrice: c.target}, rules: {max_loss_per_trade_usd: whatif.maxLoss}}); li('exit').scrollIntoView({behavior: 'smooth', block: 'center'}); }
    if (a === 'wreset') { whatif = {stop: R.exit.stop, target: R.exit.target, maxLoss: +R.rules.max_loss_per_trade_usd}; $('#wm').value = whatif.maxLoss; syncWhatIf(true); }
    if (a === 'dl') download(`tradomania-analysis-${sym}-${new Date(R.at).toISOString().slice(0, 16).replace(/[:T]/g, '')}.json`, JSON.stringify({...R, note: 'Educational simulation. Not investment advice.'}, null, 1), 'application/json');
    if (a === 'practise' && !tradable(market)) { toast(esc(t('edu.s')), 'info', 9000); return; }
    if (a === 'practise') {
      const c = calcWhatIf();
      sessionStorage.setItem('t2:ticket', JSON.stringify({sym, side: 'buy', type: R.summary.state === 'closed' ? 'limit' : 'market', limit: round(c.entry, dp(c.entry)), sl: round(c.stop, dp(c.stop)), tp: round(c.target, dp(c.target)), qty: c.sz.qty, product: 'intraday', strategy: 'analysis',
        plan: {from: 'analysis', at: R.at, state: R.summary.state, entry: c.entry, stop: c.stop, target: c.target, tf: R.mc?.tf ?? null, sf: R.mc?.sf ?? null, evNet: R.mc?.evNet ?? null, n: R.mc?.n ?? null, seed: R.mc?.seed ?? null, waitFor: R.summary.state === 'waiting' ? R.entry.need : null}}));
      location.hash = `#/trade/${market}/${encodeURIComponent(sym)}`;
    }
  }
  function reasonsBlock() {
    const S2 = R.summary, li2 = (arr, pre, none) => arr.length ? arr.map(r => `<li>${esc(reasonText(pre, r))}</li>`).join('') : `<li class="faint">${esc(t(none))}</li>`;
    return `<div class="reasons"><div class="card tight accent-em"><h4 class="up">${icon('check')} ${esc(t('r.for'))}</h4><ul>${li2(S2.reasonsFor, 'rs.', 'r.noneFor')}</ul></div>
      <div class="card tight"><h4 class="warn">${icon('warn')} ${esc(t('r.against'))}</h4><ul>${li2(S2.reasonsAgainst, 'rs.', 'r.noneAgainst')}</ul></div>
      <div class="card tight"><h4>${icon('flag')} ${esc(t('r.inval'))}</h4><ul>${li2(S2.invalid, 'iv.', 'r.noneAgainst')}</ul></div></div>`;
  }
  function reasonText(pre, r) {
    const p = {...r.p};
    for (const k of ['ev', 'r']) if (p[k] != null) p[k] = fmtR(p[k]);
    if (p.at != null) p.at = hm(p.at);
    if (p.pct != null) p.pct = pct(p.pct);
    if (p.x != null) p.x = p.x.toFixed(1);
    if (p.exp != null) p.exp = (p.exp * 100).toFixed(0) + '%';
    if (p.got != null) p.got = (p.got * 100).toFixed(0) + '%';
    if (p.rsi != null) p.rsi = Math.round(p.rsi);
    if (p.atr != null) p.atr = (+p.atr).toFixed(1);
    if (p.stop != null) p.stop = fmtPx(p.stop, market);
    if (p.lvl != null) p.lvl = fmtPx(p.lvl, market);
    if (p.px != null) p.px = fmtPx(p.px, market);
    if (p.t != null) p.t = hm(typeof p.t === 'string' ? toMinS(p.t) : p.t);
    return t(pre + r.k, p);
  }
  const toMinS = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  function checkText(ck) {
    const p = {...ck.p}, f = v2 => fmtMoney(v2, market);
    if (ck.id === 'maxLoss' || ck.id === 'lossWithCosts') { p.l = f(p.loss); p.m = f(p.max); }
    if (ck.id === 'minOrder') { p.c = f(p.cost); p.m = f(p.min); }
    if (ck.id === 'rewardRisk') { p.r = Number.isFinite(p.rr) ? p.rr.toFixed(2) : '–'; p.m = p.min; }
    if (ck.id === 'window') { p.t = p.at != null ? hm(p.at) : '–'; p.a = hm(p.a); p.b = hm(p.b); }
    if (ck.id === 'tradesToday') { p.m = p.max; }
    if (ck.id === 'dailyLoss') { p.s = f(p.sofar); p.l = f(p.loss); p.m = f(p.max); }
    if (ck.id === 'cash') { p.c = f(p.cost); p.a = f(p.cash); }
    if (ck.id === 'size') p.q = qtyFmt(p.qty, market === 'crypto' ? 6 : 0);
    return t('ck.' + ck.id, p);
  }
  function tmBlock() {
    const mc = R.mc, H2 = R.history, v2 = mc.verdict, pc = x => (x * 100).toFixed(1) + '%', Rr = x => fmtR(x);
    const cell = g => { const isPlan = Math.abs(g.stop - R.exit.stop) / R.exit.entry < 1e-4 && Math.abs(g.tR - R.exit.tR) < 1e-6; const c = g.evNet; const bg = c > 0 ? `rgba(20,211,154,${Math.min(.45, c * .6)})` : `rgba(251,113,133,${Math.min(.45, -c * .6)})`; return `<td class="h num" style="background:${bg};${isPlan ? 'outline:2px solid var(--cy);outline-offset:-2px' : ''}">${Rr(c)}</td>`; };
    const stops = [...new Set(mc.grid.map(g => g.label))], tRs = [...new Set(mc.grid.map(g => g.tR))];
    const rows = H2.rows;
    return `<div class="card"><div class="cardhead"><h3>${icon('dice')} ${esc(t('r.tm'))}</h3><span class="tag">${esc(t('c.simNotPrediction'))}</span></div><p class="small muted" style="margin-top:-6px">${esc(t('r.tm.s'))}</p>
      <h4 style="margin-top:14px">${esc(t('r.sim', {n: num(mc.n)}))}</h4>
      <p class="small muted" style="margin:4px 0 0">${esc(t('r.method.' + (mc.method === 'iid' ? 'iid' : 'block')))}. ${esc(t('r.conv', {se: (mc.mcSe ?? 0).toFixed(3), ok: t(mc.converged ? 'r.convOk' : 'r.convNo')}))}</p>
      <div class="oddsbar" style="margin-top:10px" role="img" aria-label="${esc(t('w.tf'))} ${pc(mc.tf)}, ${esc(t('w.sf'))} ${pc(mc.sf)}, ${esc(t('w.nei'))} ${pc(mc.nei)}"><i style="background:var(--em)"></i><i style="background:var(--rd)"></i><i style="background:var(--text3)"></i></div>
      <div class="legend"><span><i style="background:var(--em)"></i>${esc(t('w.tf'))} <b>${pc(mc.tf)}</b></span><span><i style="background:var(--rd)"></i>${esc(t('w.sf'))} <b>${pc(mc.sf)}</b></span><span><i style="background:var(--text3)"></i>${esc(t('w.nei'))} <b>${pc(mc.nei)}</b></span></div>
      <p class="small" style="margin:10px 0 0"><b>${esc(t('r.verdict'))}:</b> ${esc(t('v.' + v2.key))}${v2.share != null ? '. ' + esc(t('v.note', {s: v2.share.toFixed(0) + '%', r: mc.tR.toFixed(1), b: v2.be.toFixed(0) + '%', bn: (v2.beNet ?? v2.be).toFixed(0) + '%'})) : ''}</p>
      <div class="grid g2" style="margin-top:14px"><div><div class="small muted">${esc(t('r.fan'))}</div><div id="fan" class="chart h260" style="margin-top:6px"></div><p class="small faint" style="margin:6px 0 0">${esc(t('r.fanNote'))}</p></div>
        <div><div class="small muted">${esc(t('r.dist'))}</div><div id="histo" class="chart h180" style="margin-top:6px"></div>
          <div class="tiles" style="margin-top:10px"><div class="tile"><div class="small muted">${esc(t('r.evGross'))} ${info('expectancy')}</div><div class="v num ${cls(mc.ev)}">${Rr(mc.ev)}</div></div><div class="tile"><div class="small muted">${esc(t('r.evNet'))}</div><div class="v num ${cls(mc.evNet)}">${Rr(mc.evNet)}</div></div>
          <div class="tile"><div class="small muted">${esc(t('r.median'))}</div><div class="v num">${Rr(mc.median)}</div></div><div class="tile"><div class="small muted">${esc(t('r.mae'))} ${info('drawdown')}</div><div class="v num">${(mc.maeMedian * 100).toFixed(0)}%</div></div>
          <div class="tile"><div class="small muted">${esc(t('r.es'))}</div><div class="v num ${cls(mc.es)}">${mc.es != null ? Rr(mc.es) : '–'}</div></div><div class="tile"><div class="small muted">${esc(t('r.pLoss'))}</div><div class="v num">${mc.pLoss != null ? pc(mc.pLoss) : '–'}</div></div></div>
          <p class="small faint" style="margin:6px 0 0">${esc(t('r.maeNote', {m: (mc.maeMedian * 100).toFixed(0) + '%', p: (mc.mae90 * 100).toFixed(0) + '%'}))} ${esc(t('r.costs', {c: mc.costR.toFixed(3)}))}${mc.gapShare ? ' ' + esc(t('r.gap', {g: pc(mc.gapShare)})) : ''}</p>
          ${mc.baseline ? `<p class="small faint adv-only" style="margin:6px 0 0">${esc(t('r.base', {a: Rr(mc.baseline.ev), b: Rr(mc.baseline.evMinusCost), c: Rr(mc.evNet)}))}</p>` : ''}</div></div>
      <div class="divider"></div><h4>${esc(t('r.real'))} ${info('backtest')}</h4>
      <div class="tiles" style="margin-top:10px">${[['r.older', H2.older], ['r.recent', H2.recent]].map(([k, s2]) => `<div class="tile"><div class="small muted">${esc(t(k))}</div><div class="v num">${s2.fired ? `${s2.t}/${s2.s}/${s2.n}` : '–'}</div><div class="small ${cls(s2.avgRNet)}">${s2.avgRNet != null ? Rr(s2.avgRNet) : ''}</div></div>`).join('')}
        <div class="tile"><div class="small muted">${esc(t('r.sessions'))}</div><div class="v num">${H2.all.fired} / ${H2.all.sessions}</div><div class="small ${cls(H2.all.avgRNet)}">${H2.all.avgRNet != null ? Rr(H2.all.avgRNet) : ''}</div></div></div>
      <div class="row" style="gap:4px;margin-top:10px;flex-wrap:wrap" aria-label="${esc(t('r.sessions'))}">${rows.map(r => `<span title="${esc(r.d)}: ${r.fired ? (r.out === 't' ? t('w.tf') : r.out === 's' ? t('w.sf') : t('w.nei')) + ' ' + Rr(r.R) : t('r.notFired')}" style="width:14px;height:14px;border-radius:4px;display:inline-block;background:${!r.fired ? 'var(--surface3)' : r.out === 't' ? 'var(--em)' : r.out === 's' ? 'var(--rd)' : 'var(--text3)'}"></span>`).join('')}</div>
      <div class="legend"><span><i style="background:var(--em)"></i>${esc(t('w.tf'))}</span><span><i style="background:var(--rd)"></i>${esc(t('w.sf'))}</span><span><i style="background:var(--text3)"></i>${esc(t('w.nei'))}</span><span><i style="background:var(--surface3)"></i>${esc(t('r.notFired'))}</span></div>
      <details class="more adv-only" style="margin-top:10px"><summary>${esc(t('r.sessions'))} (${rows.length})</summary><div class="tablewrap"><table class="t"><thead><tr><th>Date</th><th>Entry</th><th class="r">Entry price</th><th class="r">Stop</th><th class="r">Target</th><th>Outcome</th><th class="r">R</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.d)}</td>${r.fired ? `<td>${hm(r.entryMin)}</td><td class="r">${fmtPx(r.entry, market)}</td><td class="r">${fmtPx(r.stop, market)}</td><td class="r">${fmtPx(r.target, market)}</td><td>${r.out === 't' ? esc(t('w.tf')) : r.out === 's' ? esc(t('w.sf')) : esc(t('w.nei'))}</td><td class="r ${cls(r.R)}">${Rr(r.R)}</td>` : `<td colspan="6" class="faint">${esc(t('r.notFired'))}</td>`}</tr>`).join('')}</tbody></table></div></details>
      <div class="divider"></div>
      <div class="grid g2"><div><h4>${esc(t('r.oos'))} ${info('outOfSample')}</h4><p class="small muted" style="margin-top:6px">${mc.oos && mc.oos.tested ? esc(t('r.oosTxt', {a: mc.oos.trainFrom, b: mc.oos.trainTo, c: mc.oos.testFrom, d: mc.oos.testTo, n: mc.oos.tested, e: pc(mc.oos.expTarget), g: pc(mc.oos.gotTarget)})) : esc(t('r.oosNone'))}</p>
          ${mc.oos && mc.oos.tested >= 3 && mc.oos.gotTarget + 0.15 < mc.oos.expTarget ? `<div class="banner warn">${icon('warn')}<div>${esc(t('r.oosWorse'))}</div></div>` : ''}</div>
        <div><h4>${esc(t('r.look'))} ${info('lookAhead')}</h4><p class="small ${mc.lookahead.ok ? 'up' : 'dn'}" style="margin-top:6px">${mc.lookahead.ok ? '✓ ' + esc(t('r.lookOk', {a: mc.lookahead.poolFrom, b: mc.lookahead.poolTo, c: mc.lookahead.entryDay})) : '✕ ' + esc(t('r.lookBad'))}</p></div></div>
      <div class="divider"></div><h4>${esc(t('r.grid'))}</h4><p class="small muted">${esc(t('r.gridNote'))}</p>
      <div class="tablewrap heat" style="margin-top:8px"><table class="t"><thead><tr><th>${esc(t('p.stop'))} \\ ${esc(t('p.target'))}</th>${tRs.map(x => `<th class="r">${x}R</th>`).join('')}</tr></thead><tbody>${stops.map(sl2 => `<tr><td>${esc(sl2)}</td>${tRs.map(x => cell(mc.grid.find(g => g.label === sl2 && g.tR === x))).join('')}</tr>`).join('')}</tbody></table></div>
      <details class="more" style="margin-top:12px"><summary>${esc(t('r.limits'))}</summary><div><ul class="small muted" style="margin:0;padding-left:18px">${['r.lim1', 'r.lim2', 'r.lim3', 'r.lim4'].map(k => `<li>${esc(t(k))}</li>`).join('')}</ul></div></details>
      <p class="small faint" style="margin:10px 0 0">${esc(t('r.period', {a: R.data.first, b: R.data.last, n: mc.sessions, s: mc.seed, r: num(mc.n), ms: (mc.ms / 1000).toFixed(2) + ' s'}))}</p></div>`;
  }
  function engineBlock() {
    const pick = [...(D.engine?.picks?.stock || []), ...(D.engine?.picks?.crypto || [])].find(p => p.sym === sym); if (!pick) return '';
    const b = pick.tm?.best || {};
    return `<details class="more"><summary><span>${icon('engine')} ${esc(t('r.engine'))}</span><span class="runbadge replay">${esc(D.engine.built_ist || '')}</span></summary><div>
      <p class="small muted">${esc(t('r.engineTxt', {t: D.engine.built_ist || '', v: pick.tm?.variants_tested ?? '–', s: Math.round(pick.score)}))}</p>
      <div class="tiles"><div class="tile"><div class="small muted">${esc(t('p.stop'))}</div><div class="v num">${b.stop != null ? fmtPx(b.stop, market) : '–'}</div><div class="small faint">${esc(b.stop_kind === 'pct' ? b.stop_pct + '%' : b.stop_kind || '')}</div></div><div class="tile"><div class="small muted">${esc(t('p.target'))}</div><div class="v num">${b.target != null ? fmtPx(b.target, market) : '–'}</div><div class="small faint">${b.tR ?? ''}R</div></div>
        <div class="tile"><div class="small muted">${esc(t('w.tf'))} / ${esc(t('w.sf'))}</div><div class="v num">${b.tf != null ? (b.tf * 100).toFixed(0) + '% / ' + (b.sf * 100).toFixed(0) + '%' : '–'}</div><div class="small faint">${num(pick.tm?.replays)} replays</div></div></div>
      <ul class="small" style="margin:10px 0 0;padding-left:18px">${(pick.parts || []).map(p => `<li><b>${esc(p.name)}</b> ${p.pts >= 0 ? '+' : ''}${p.pts}: ${esc(p.text)}</li>`).join('')}</ul></div></details>`;
  }
  function saveRun(r) {
    if (!r.summary) return;
    const list = store.get('analyses', []);
    list.unshift({sym: r.sym, market: r.market, at: r.at, state: r.summary.state, entry: r.exit?.entry, stop: r.exit?.stop, target: r.exit?.target, tR: r.exit?.tR, rule: r.exit?.rule,
      n: r.mc?.n, seed: r.mc?.seed, tf: r.mc?.tf, sf: r.mc?.sf, nei: r.mc?.nei, ev: r.mc?.ev, evNet: r.mc?.evNet, sessions: r.mc?.sessions,
      histFired: r.history?.all.fired, histAvgRNet: r.history?.all.avgRNet, oosExp: r.mc?.oos?.expTarget, oosGot: r.mc?.oos?.gotTarget, oosN: r.mc?.oos?.tested, src: r.src});
    store.set('analyses', list.slice(0, 60));
  }
  function describe(name, d) {
    const f = x => fmtPx(x, d.cur === 'USD' ? 'india' : market);
    switch (name) {
      case 'data': {
        const iss = [];
        if (d.full < 15) iss.push(t('i.few', {n: d.full}));
        if (d.invalid) iss.push(t('i.invalid', {n: d.invalid})); if (d.gaps) iss.push(t('i.gaps', {n: d.gaps})); if (d.outliers) iss.push(t('i.outliers', {n: d.outliers}));
        if (d.stale) iss.push(t('i.stale', {m: Math.round(d.ageMin)})); if (!d.hasVolume) iss.push(t('i.noVol')); if (Math.abs(d.refDiffPct || 0) > 1.5) iss.push(t('i.ref', {p: pct(d.refDiffPct)}));
        return {line: esc(t('l.data', {bars: num(d.bars), sessions: d.sessions, full: d.full, issues: iss.length ? t('l.data.issues', {list: iss.join('; ')}) : t('l.data.ok')})),
          data: `${d.first} to ${d.last}, ${num(d.bars)} bars, ${d.full}/${d.sessions} complete sessions`, src: d.source, time: d.retrievedAt,
          calc: `bars checked        ${num(d.bars)}\ninconsistent bars   ${d.invalid}\nmissing 5-min slots ${d.gaps}\njumps > 8σ          ${d.outliers}\nnewest bar ended    ${d.lastBarEnd ? (d.cur === 'INR' || market === 'india' ? fmtIST(new Date(d.lastBarEnd), {date: true}) + ' IST' : fmtUTC(new Date(d.lastBarEnd), {date: true})) : '–'}\nvolume present      ${d.hasVolume ? 'yes' : 'no'}${d.refDiffPct != null ? `\nquote vs last close ${pct(d.refDiffPct)}` : ''}`,
          means: iss.length ? t('l.data.issues', {list: iss.join('; ')}) : t('l.data.ok')};
      }
      case 'chart': return {line: esc(d.OR ? t('l.chart.or', {lo: f(d.OR.lo), hi: f(d.OR.hi), last: f(d.last), where: t('where.' + d.where)}) : t('l.chart.nor', {day: d.day, chg: pct(d.chgFromOpen), rng: pct(d.rangePct, 2, false), avg: d.avgRangePct != null ? pct(d.avgRangePct, 2, false) : '–'})),
        data: `${d.day}: ${d.bars} bars`, calc: `${d.OR ? `opening range = first 15 min\n  high ${f(d.OR.hi)} · low ${f(d.OR.lo)}\n` : ''}open ${f(d.open)} · high ${f(d.hi)} · low ${f(d.lo)} · last ${f(d.last)}\nday range = high ÷ low − 1 = ${pct(d.rangePct, 2, false)} (usual ${d.avgRangePct != null ? pct(d.avgRangePct, 2, false) : '–'})\nprevious day ${d.prevLo != null ? f(d.prevLo) + ' – ' + f(d.prevHi) : '–'} · 5 days ${d.lo5 != null ? f(d.lo5) + ' – ' + f(d.hi5) : '–'}\ngreen candles ${d.ups} · red ${d.downs}`};
      case 'volume': return d.hasVolume ? {line: esc(t('l.vol', {x: d.ratio != null ? d.ratio.toFixed(2) : '–', tier: t('tier.' + d.tier)})), data: `${d.sessions} sessions`,
        calc: `today so far        ${num(d.todayVol)}\nusual by this time  ${d.usualByNow != null ? num(d.usualByNow) : '–'} (median of 20 sessions)\nratio               ${d.ratio != null ? d.ratio.toFixed(2) + '×' : '–'}\navg daily value     ${d.avgDailyValue != null ? fmtMoney(d.avgDailyValue, market, {whole: true}) : '–'}\n→ liquidity tier    ${d.tier}`} : {line: esc(t('l.vol.none'))};
      case 'news': return d.count ? {line: esc(t('l.news', {n: d.count, p: d.pos, m: d.neg, age: d.newestAgeH != null ? ago(d.newestAgeH * 36e5, t) : '–'})), src: (d.sources || []).join(', '),
        calc: (d.items || []).map(n => `${n.sent > 0 ? '+1' : n.sent < 0 ? '−1' : ' 0'}  ${n.title.slice(0, 90)}`).join('\n') + `\ntone = sum = ${d.tone}`} : {line: esc(t(past ? 'edu.news' : 'l.news.none'))};
      case 'trend': return d.missing ? {line: esc(t('l.trend.none'))} : {line: esc(t('l.trend', {n: d.trend, rsi: Math.round(d.rsi), atr: (+d.atr_pct).toFixed(1)})), src: 'Yahoo Finance daily bars via the engine',
        calc: `price vs 20-day avg  ${d.above20 ? 'above' : 'below'} (${f(d.sma20)})\nprice vs 50-day avg  ${d.above50 ? 'above' : 'below'} (${f(d.sma50)})\nprice vs 200-day avg ${d.above200 == null ? '–' : d.above200 ? 'above' : 'below'} (${d.sma200 ? f(d.sma200) : '–'})\nRSI (14)             ${(+d.rsi).toFixed(1)}\nATR % (14)           ${(+d.atr_pct).toFixed(2)}%\nreturns 1W ${pct(d.ret_1w, 1)} · 1M ${pct(d.ret_1m, 1)} · 3M ${pct(d.ret_3m, 1)} · 1Y ${pct(d.ret_1y, 1)}`};
      case 'entry': {
        const line = d.mode === 'next' && past ? t('edu.entry', {d: pastDay, px: f(d.entry)}) : d.mode === 'next' ? t('l.entry.next', {px: f(d.entry), t: hm(d.entryMin)}) : d.mode === 'triggered' ? (d.rebased ? t('l.entry.rebased', {t: hm(d.trigMin), ago: d.agoMin, px: f(d.entry)}) : t('l.entry.trig', {t: hm(d.trigMin), px: f(d.trigPx)}))
          : d.mode === 'waiting' ? t('l.entry.waiting', {lvl: f(d.need), d: pct(d.distPct)}) : d.mode === 'wait' ? t('l.entry.wait') : d.mode === 'noToday' ? t('l.entry.noToday', {d: d.snapshotDay}) : t('l.entry.expired', {t: hm(d.winB)});
        return {line: esc(line), checked: t('e.entry.c', {a: hm(d.winA), b: hm(d.winB)}), calc: d.OR ? `range high ${f(d.OR.hi)}\nrule: first completed 5-min close > range high, ending ${hm(d.winA)}–${hm(d.winB)}\n${d.mode === 'triggered' ? `→ ${hm(d.trigMin)} close ${f(d.trigPx)} > ${f(d.OR.hi)} ✓` : d.mode === 'waiting' ? `→ not yet · price now ${f(d.observed)} (${pct(d.distPct)} below the trigger)` : '→ no close above the high in the window'}` : null};
      }
      case 'exit': return {line: esc(t('l.exit', {stop: f(d.stop), rule: t('an.rule.' + d.rule), target: f(d.target), tR: (+d.tR).toFixed(2).replace(/\.?0+$/, ''), rp: pct(d.riskPct, 2, false)})),
        calc: `entry ${f(d.entry)}\nstop  ${f(d.stop)}  (${t('an.rule.' + d.rule)})\nrisk  = entry − stop = ${f(d.risk)} (${pct(d.riskPct, 2, false)})\ntarget = entry + ${(+d.tR).toFixed(2)} × risk = ${f(d.target)}\ntypical 5-min wiggle now ≈ ${d.typicalWiggle ? f(d.typicalWiggle) : '–'}${d.flags.length ? '\nflags: ' + d.flags.join(', ') : ''}\nout by ${hm(d.until)}${d.orUnknown ? '\n' + t('l.exit.orUnknown') : ''}`};
      case 'history': { const a = d.all, Rr = x => fmtR(x);
        return {line: esc(t('l.hist', {f: a.fired, s: a.sessions, tg: a.t, st: a.s, n: a.n, r: Rr(a.avgRNet)})), data: `${d.rows[0]?.d || '–'} → ${d.rows[d.rows.length - 1]?.d || '–'}`,
          calc: `rule: ${d.rule.mode === 'orb' ? 'first 5-min close above the opening range' : 'enter at ' + hm(d.rule.atMin)}; stop ${d.rule.stopKind === 'pct' ? (+d.rule.stopPct).toFixed(2) + '%' : d.rule.stopKind}; target ${(+d.rule.tR).toFixed(2)}R; out by ${hm(d.rule.until)}\nfired ${a.fired} of ${a.sessions}: targets ${a.t} · stops ${a.s} · neither ${a.n}\naverage ${Rr(a.avgR)} before costs, ${Rr(a.avgRNet)} after\nolder 2/3: ${d.older.fired} fired, ${Rr(d.older.avgRNet)} · recent 1/3: ${d.recent.fired} fired, ${Rr(d.recent.avgRNet)}`}; }
      case 'montecarlo': { if (!d.n) return {line: esc(t('l.mc.fail', {why: t('mc.' + d.reason)}))}; const pc = x => (x * 100).toFixed(1) + '%', Rr = x => fmtR(x, 3);
        return {line: esc(t('l.mc', {n: num(d.n), tf: pc(d.tf), sf: pc(d.sf), ne: pc(d.nei), ev: Rr(d.evNet)})), checked: t('e.mc.c', {n: num(d.n)}), data: `${d.sessions} complete sessions, ${num(d.poolRows)} pooled 5-min moves, ${d.steps} steps per replay`,
          calc: `seed ${d.seed} · ${num(d.n)} replays (mulberry32)\ntarget first ${pc(d.tf)} · stop first ${pc(d.sf)} · neither ${pc(d.nei)}\naverage R = ${pc(d.tf)} × ${d.tR.toFixed(2)} − ${pc(d.sf)} × 1 + neither at the close\n          = ${Rr(d.ev)} before costs\ncosts ≈ ${d.costR.toFixed(3)}R per round trip → ${Rr(d.evNet)} after costs\nmedian ${Rr(d.median)} · 10th pct ${Rr(d.p10)} · 90th pct ${Rr(d.p90)}\nlook-ahead: pool ${d.lookahead.poolFrom} → ${d.lookahead.poolTo}, planned ${d.lookahead.entryDay} ${d.lookahead.ok ? '✓' : '✕'}`}; }
      case 'risk': { const u = market === 'crypto' ? t('c.coins') : t('c.shares'), passed = d.checks.filter(c => c.ok).length;
        return {line: esc(t('l.risk', {q: qtyFmt(d.qty, market === 'crypto' ? 6 : 0), u, cost: fmtMoney(d.cost, market), loss: fmtMoney(d.lossNet, market), p: passed, n: d.checks.length})),
          calc: d.limits.map(l => `${l.key.padEnd(12)} ${qtyFmt(l.units, market === 'crypto' ? 6 : 0)}`).join('\n') + `\n→ size ${qtyFmt(d.qty, market === 'crypto' ? 6 : 0)} (decided by ${d.decidedBy})\ncosts: buy ${fmtMoney(d.buyCosts.total, market)} · round trip at stop ${fmtMoney(d.costStop, market)} · at target ${fmtMoney(d.costTarget, market)}\n` + d.checks.map(c => `${c.ok ? '✓' : c.hard ? '✕' : '!'} ${checkText(c)}`).join('\n')}; }
      case 'summary': return {line: `<b>${esc(t('state.' + d.state))}</b>`};
    }
    return {line: ''};
  }
  function evidence(name, d, X) {
    const key = {montecarlo: 'mc', volume: 'vol'}[name] || name;
    if (name === 'summary') return `<dl class="ev"><dt>${esc(t('ev.means'))}</dt><dd>${stateHeadFrom(d)}</dd></dl>`;
    const row2 = (k, val) => val ? `<dt>${esc(t(k))}</dt><dd>${val}</dd>` : '';
    return `<dl class="ev">${row2('ev.checked', esc(X.checked || t('e.' + key + '.c')))}${row2('ev.why', esc(t('e.' + key + '.w')))}${row2('ev.data', X.data ? esc(X.data) : '')}
      ${row2('ev.source', esc(X.src || (market === 'crypto' ? 'Binance spot market data (public API)' : 'Yahoo Finance (delayed) via the Tradomania engine on GitHub Actions')))}
      ${row2('ev.time', esc(X.time ? fmtIST(new Date(X.time), {date: true, sec: true}) + ' IST' : fmtIST(new Date(), {date: true, sec: true}) + ' IST'))}
      ${X.calc ? `<dt>${esc(t('ev.calc'))}</dt><dd><div class="formula">${X.calc.includes('<b>') ? X.calc : esc(X.calc)}</div></dd>` : ''}
      ${row2('ev.means', X.means ? esc(X.means) : X.line)}${row2('ev.inval', esc(t('e.' + key + '.i')))}</dl>`;
  }
  const stateHeadFrom = d => esc(t('state.' + d.state));

  start();
  const offLive = bindLive(v);
  return () => { offLive(); clearTimeout(pauseTimer); worker && worker.terminate(); chart && chart.destroy(); fan && fan.destroy(); histo && histo.destroy(); };
}
void tri; void getLang; void on; void toast; void skel; void fillCosts; void D;
