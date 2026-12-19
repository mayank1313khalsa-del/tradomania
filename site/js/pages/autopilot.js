// AutoPilot: a practice book that follows the engine's approved plans by itself. Virtual money only.
// The page shows what it is doing and why, what it refused and why, and every result after costs.
import {t, add} from '../core/i18n.js';
import {on} from '../core/store.js';
import {D} from '../core/data.js';
import {fmtIST, fmtUTC} from '../core/clock.js';
import {esc, num, cls, fmtR, ago, hm, toMin} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {seg, onSeg, info, empty, toast, confirmBox, animateNumbers} from '../ui/dom.js';
import {fmtPx, fmtMoney} from '../ui/common.js';
import * as AP from '../core/autopilot.js';
import {LIMITS} from '../core/risk.js';
import {GATES} from '../core/quant.js';
import {pilot} from '../core/apboot.js';

add({
  'ap.title': ['AutoPilot practice', 'ऑटोपायलट अभ्यास', 'AutoPilot practice'],
  'ap.sub': ['Follows the engine\'s approved plans on two practice accounts of its own, with virtual money. Every trade passes an independent risk check first.', 'इंजन की मंज़ूर योजनाओं पर अपने दो अभ्यास खातों में, वर्चुअल पैसे से, चलता है। हर ट्रेड पहले एक अलग जोखिम जाँच से गुज़रता है।', 'Engine ke approved plans pe apne do practice accounts mein, virtual paise se, chalta hai. Har trade pehle ek alag risk check se guzarta hai.'],
  'ap.setup.title': ['Set up AutoPilot practice', 'ऑटोपायलट अभ्यास शुरू करें', 'AutoPilot practice set up karo'],
  'ap.setup.note': ['Two new practice accounts, ₹1,00,000 and 1,000 USDT of virtual money, kept apart from your own practice accounts. They start switched off, in review mode.', 'दो नए अभ्यास खाते, ₹1,00,000 और 1,000 USDT वर्चुअल पैसे, आपके अपने अभ्यास खातों से अलग। ये बंद हालत में, रिव्यू मोड में शुरू होते हैं।', 'Do naye practice accounts, ₹1,00,000 aur 1,000 USDT virtual paisa, aapke apne practice accounts se alag. Ye band haalat mein, review mode mein shuru hote hain.'],
  'ap.setup.btn': ['Create the AutoPilot practice accounts', 'ऑटोपायलट अभ्यास खाते बनाएँ', 'AutoPilot practice accounts banao'],
  'ap.h1': ['Virtual money only. There is no broker connection, and no real order can be placed from here.', 'केवल वर्चुअल पैसा। कोई ब्रोकर कनेक्शन नहीं, यहाँ से कोई असली ऑर्डर नहीं लग सकता।', 'Sirf virtual paisa. Koi broker connection nahi, yahan se koi real order nahi lag sakta.'],
  'ap.h2': ['It runs only while a Tradomania tab is open on this device. With every tab closed nothing watches it; stops and targets are settled from recorded prices when you come back.', 'यह तभी चलता है जब इस डिवाइस पर Tradomania का टैब खुला हो। सब टैब बंद हों तो कोई नहीं देखता; लौटने पर स्टॉप और टारगेट दर्ज भावों से निपटाए जाते हैं।', 'Ye tabhi chalta hai jab is device pe Tradomania ka tab khula ho. Sab tabs band hon to koi nahi dekhta; wapas aane pe stops aur targets recorded prices se settle hote hain.'],
  'ap.h3': ['What runs in the background is the engine\'s own public paper book, on GitHub Actions every 5 minutes in market hours. GitHub can run it late.', 'बैकग्राउंड में इंजन की अपनी सार्वजनिक पेपर बुक चलती है, बाज़ार के समय हर 5 मिनट GitHub Actions पर। GitHub इसे देर से चला सकता है।', 'Background mein engine ki apni public paper book chalti hai, market time mein har 5 minute GitHub Actions pe. GitHub ise late chala sakta hai.'],
  'ap.h4': ['Past results, simulations and passing tests do not show that a strategy will make money. Losses are shown as plainly as gains.', 'पुराने नतीजे, सिमुलेशन और पास हुए टेस्ट यह नहीं दिखाते कि कोई रणनीति पैसा बनाएगी। नुकसान फ़ायदे जितना ही साफ़ दिखाया जाता है।', 'Purane results, simulations aur pass hue tests ye nahi dikhate ki koi strategy paisa banayegi. Loss bhi profit jitna hi saaf dikhaya jata hai.'],
  'ap.h5': ['Crypto plans use Binance USDT prices, the same prices this account trades at. When Binance cannot be reached the engine falls back to Yahoo\'s US dollar prices and flags them, and AutoPilot places nothing on that data.', 'क्रिप्टो योजनाएँ Binance के USDT भाव पर बनती हैं, उन्हीं भावों पर यह खाता ट्रेड करता है। Binance न मिले तो इंजन Yahoo के डॉलर भाव लेता है और उन्हें चिह्नित करता है; उस डेटा पर ऑटोपायलट कुछ नहीं लगाता।', 'Crypto plans Binance ke USDT prices pe bante hain, unhi prices pe ye account trade karta hai. Binance na mile to engine Yahoo ke dollar prices leta hai aur unhe flag karta hai; us data pe AutoPilot kuch nahi lagata.'],
  'ap.st.off': ['Off', 'बंद', 'Band'], 'ap.st.running': ['Running', 'चल रहा है', 'Chal raha hai'], 'ap.st.paused': ['Paused', 'रुका हुआ', 'Ruka hua'], 'ap.st.stopped': ['Stopped', 'बंद किया', 'Stopped'], 'ap.st.emergency': ['Emergency stop', 'आपातकालीन रोक', 'Emergency stop'],
  'ap.sx.off': ['Set up but not started. Nothing happens until you press Start.', 'तैयार है पर शुरू नहीं। Start दबाने तक कुछ नहीं होगा।', 'Ready hai par shuru nahi. Start dabane tak kuch nahi hoga.'],
  'ap.sx.review': ['Watching for plans the engine approves. Each one waits up to 10 minutes for your approval.', 'इंजन की मंज़ूर योजनाओं पर नज़र। हर एक 10 मिनट तक आपकी मंज़ूरी का इंतज़ार करती है।', 'Engine ke approved plans pe nazar. Har ek 10 minute tak aapki approval ka wait karta hai.'],
  'ap.sx.auto': ['Watching for plans the engine approves. A plan that passes every risk check is placed on the practice account by itself.', 'इंजन की मंज़ूर योजनाओं पर नज़र। जो योजना हर जोखिम जाँच पास करे, वह अपने आप अभ्यास खाते में लगती है।', 'Engine ke approved plans pe nazar. Jo plan har risk check pass kare, wo apne aap practice account mein lagta hai.'],
  'ap.sx.paused': ['No new trades. Open practice positions keep their stop and target.', 'कोई नया ट्रेड नहीं। खुली अभ्यास पोज़िशन के स्टॉप और टारगेट बने रहते हैं।', 'Koi naya trade nahi. Open practice positions ke stop aur target bane rehte hain.'],
  'ap.sx.stopped': ['No new trades. Open practice positions keep their stop and target until they close.', 'कोई नया ट्रेड नहीं। खुली पोज़िशन बंद होने तक उनके स्टॉप और टारगेट बने रहते हैं।', 'Koi naya trade nahi. Open positions band hone tak unke stop aur target bane rehte hain.'],
  'ap.sx.emergency': ['Everything is closed at the next available price and new trades are locked. Review what happened, then clear the stop.', 'सब कुछ अगले उपलब्ध भाव पर बंद होता है और नए ट्रेड लॉक हैं। जो हुआ उसे देखें, फिर रोक हटाएँ।', 'Sab kuch agle available price pe band hota hai aur naye trades lock hain. Jo hua use dekho, phir stop hatao.'],
  'ap.why.user': ['You paused it.', 'आपने रोका।', 'Aapne roka.'], 'ap.why.drift': ['It paused itself: recent results fell far below what the engine expected.', 'यह अपने आप रुका: हाल के नतीजे इंजन की उम्मीद से बहुत नीचे गए।', 'Ye apne aap ruka: recent results engine ki ummeed se bahut neeche gaye.'], 'ap.why.afterEmergency': ['Paused after an emergency stop.', 'आपातकालीन रोक के बाद रुका।', 'Emergency stop ke baad ruka.'],
  'ap.b.start': ['Start', 'शुरू करें', 'Start karo'], 'ap.b.pause': ['Pause', 'रोकें', 'Pause karo'], 'ap.b.resume': ['Resume', 'फिर चलाएँ', 'Resume karo'], 'ap.b.stop': ['Stop', 'बंद करें', 'Stop karo'],
  'ap.b.emergency': ['Emergency stop', 'आपातकालीन रोक', 'Emergency stop'], 'ap.b.clear': ['Clear the emergency stop', 'आपातकालीन रोक हटाएँ', 'Emergency stop hatao'],
  'ap.ack': ['I have reviewed what happened', 'मैंने देख लिया कि क्या हुआ', 'Maine dekh liya ki kya hua'],
  'ap.emg.title': ['Emergency stop?', 'आपातकालीन रोक?', 'Emergency stop?'], 'ap.emg.body': ['Closes every AutoPilot practice position at the next available price, cancels its orders and proposals, and locks new trades until you clear it. Your own practice accounts are not touched.', 'हर ऑटोपायलट अभ्यास पोज़िशन अगले उपलब्ध भाव पर बंद, उसके ऑर्डर और प्रस्ताव रद्द, और हटाने तक नए ट्रेड लॉक। आपके अपने अभ्यास खाते नहीं छुए जाते।', 'Har AutoPilot practice position agle available price pe band, uske orders aur proposals cancel, aur hatane tak naye trades lock. Aapke apne practice accounts nahi chhue jaate.'],
  'ap.mode': ['How trades are approved', 'ट्रेड कैसे मंज़ूर हों', 'Trades kaise approve hon'], 'ap.m.review': ['Review each trade', 'हर ट्रेड देखें', 'Har trade dekho'], 'ap.m.auto': ['Automatic', 'स्वचालित', 'Automatic'],
  'ap.now': ['What the engine approves now', 'इंजन अभी क्या मंज़ूर करता है', 'Engine abhi kya approve karta hai'],
  'ap.now.none': ['The engine approves no trades right now. Every strategy it tested is suspended because none shows a positive expected value after costs on unseen data, so AutoPilot stays in cash. That is the risk control working, not a fault.', 'इंजन अभी कोई ट्रेड मंज़ूर नहीं करता। जाँची गई हर रणनीति निलंबित है क्योंकि अनदेखे डेटा पर लागत के बाद किसी का अपेक्षित मूल्य सकारात्मक नहीं, इसलिए ऑटोपायलट नकद में रहता है। यह जोखिम नियंत्रण का काम है, गड़बड़ी नहीं।', 'Engine abhi koi trade approve nahi karta. Test hui har strategy suspended hai kyunki unseen data pe costs ke baad kisi ki expected value positive nahi, isliye AutoPilot cash mein rehta hai. Ye risk control ka kaam hai, galti nahi.'],
  'ap.now.some': ['{n} plan(s) approved in the engine\'s last run.', 'इंजन के पिछले रन में {n} योजना मंज़ूर।', 'Engine ke last run mein {n} plan approve.'],
  'ap.now.age': ['Engine run {a}', 'इंजन रन {a}', 'Engine run {a}'], 'ap.now.lab': ['See the Strategy Lab', 'स्ट्रैटेजी लैब देखें', 'Strategy Lab dekho'],
  'ap.prop': ['Waiting for your approval', 'आपकी मंज़ूरी का इंतज़ार', 'Aapki approval ka wait'], 'ap.prop.none': ['Nothing is waiting.', 'कुछ इंतज़ार में नहीं।', 'Kuch wait mein nahi.'],
  'ap.prop.left': ['{m} min left', '{m} मिनट बाकी', '{m} min baaki'], 'ap.prop.ok': ['Approve (practice)', 'मंज़ूर करें (अभ्यास)', 'Approve karo (practice)'], 'ap.prop.skip': ['Skip', 'छोड़ें', 'Skip'],
  'ap.prop.checks': ['{ok} of {n} risk checks pass', '{n} में से {ok} जोखिम जाँच पास', '{n} mein se {ok} risk checks pass'], 'ap.prop.again': ['Checked again at the moment you approve.', 'मंज़ूरी के समय फिर से जाँचा जाता है।', 'Approve karte waqt phir se check hota hai.'],
  'ap.r.placed': ['Practice order placed: {s}', 'अभ्यास ऑर्डर लगा: {s}', 'Practice order laga: {s}'], 'ap.r.blocked': ['Blocked by the risk check: {l}', 'जोखिम जाँच ने रोका: {l}', 'Risk check ne roka: {l}'],
  'ap.r.refused': ['The practice account refused the order ({e}).', 'अभ्यास खाते ने ऑर्डर लौटाया ({e})।', 'Practice account ne order refuse kiya ({e}).'], 'ap.r.expired': ['That proposal expired.', 'वह प्रस्ताव समाप्त हुआ।', 'Wo proposal expire ho gaya.'], 'ap.r.gone': ['That proposal is no longer waiting.', 'वह प्रस्ताव अब इंतज़ार में नहीं।', 'Wo proposal ab wait mein nahi.'],
  'ap.e.emergencyNeedsReview': ['Clear the emergency stop first.', 'पहले आपातकालीन रोक हटाएँ।', 'Pehle emergency stop hatao.'], 'ap.e.notRunning': ['AutoPilot is not running.', 'ऑटोपायलट नहीं चल रहा।', 'AutoPilot nahi chal raha.'],
  'ap.e.needsAck': ['Tick the box to confirm you reviewed what happened.', 'डिब्बे पर टिक करें कि आपने देख लिया।', 'Box tick karo ki aapne dekh liya.'], 'ap.e.stillClosing': ['Some positions are still open. They close at the next price while the market is open.', 'कुछ पोज़िशन अभी खुली हैं। बाज़ार खुलने पर अगले भाव पर बंद होंगी।', 'Kuch positions abhi open hain. Market khulne pe agle price pe band hongi.'], 'ap.e.storage': ['This browser could not save the change (storage full or blocked).', 'यह ब्राउज़र बदलाव सहेज नहीं सका (स्टोरेज भरा या बंद)।', 'Ye browser change save nahi kar saka (storage full ya blocked).'],
  'ap.book.india': ['NSE practice (₹)', 'NSE अभ्यास (₹)', 'NSE practice (₹)'], 'ap.book.crypto': ['Crypto practice (USDT)', 'क्रिप्टो अभ्यास (USDT)', 'Crypto practice (USDT)'],
  'ap.k.value': ['Value now', 'अभी मूल्य', 'Abhi value'], 'ap.k.ret': ['Return', 'रिटर्न', 'Return'], 'ap.k.open': ['Open', 'खुली', 'Open'], 'ap.k.closed': ['Closed trades', 'बंद ट्रेड', 'Closed trades'], 'ap.k.net': ['Net after costs', 'लागत के बाद शुद्ध', 'Costs ke baad net'], 'ap.k.costs': ['Costs paid', 'चुकाई लागत', 'Costs bhare'],
  'ap.pos': ['Open practice positions', 'खुली अभ्यास पोज़िशन', 'Open practice positions'], 'ap.pos.none': ['No open positions.', 'कोई खुली पोज़िशन नहीं।', 'Koi open position nahi.'],
  'ap.lim': ['Limits it cannot break', 'सीमाएँ जो यह नहीं तोड़ सकता', 'Limits jo ye nahi tod sakta'],
  'ap.lim.note': ['These come from your rules in Settings and from fixed AutoPilot limits. There is no switch to turn them off.', 'ये सेटिंग्स में आपके नियमों और ऑटोपायलट की तय सीमाओं से आती हैं। इन्हें बंद करने का कोई स्विच नहीं।', 'Ye Settings mein aapke rules aur AutoPilot ki fixed limits se aati hain. Inhe band karne ka koi switch nahi.'],
  'ap.l.maxLoss': ['Max loss per trade, after costs', 'प्रति ट्रेड अधिकतम नुकसान, लागत सहित', 'Per trade max loss, costs ke saath'], 'ap.l.daily': ['Max loss per day, counting open risk', 'प्रति दिन अधिकतम नुकसान, खुले जोखिम सहित', 'Per day max loss, open risk ke saath'],
  'ap.l.weekly': ['A week that lost this much stops new trades', 'हफ़्ते में इतना नुकसान हो तो नए ट्रेड बंद', 'Hafte mein itna loss ho to naye trades band'], 'ap.l.dd': ['Book below its peak by', 'बुक अपने शिखर से नीचे', 'Book apne peak se neeche'],
  'ap.l.open': ['Positions open at once', 'एक साथ खुली पोज़िशन', 'Ek saath open positions'], 'ap.l.trades': ['Trades per day', 'प्रति दिन ट्रेड', 'Per day trades'], 'ap.l.window': ['New entries only between', 'नई एंट्री केवल इनके बीच', 'Nayi entry sirf inke beech'],
  'ap.l.chase': ['No entry once the price is past the entry by', 'भाव एंट्री से इतना आगे हो तो एंट्री नहीं', 'Price entry se itna aage ho to entry nahi'], 'ap.l.streak': ['Losses in a row that end the day', 'लगातार हार जिनसे दिन ख़त्म', 'Lagatar haar jinse din khatam'],
  'ap.l.friction': ['Costs at most, as a share of the risk', 'लागत अधिकतम, जोखिम के हिस्से के रूप में', 'Costs maximum, risk ke hisse ke roop mein'], 'ap.l.size': ['Size', 'साइज़', 'Size'], 'ap.l.sizeV': ['from your fixed rules, never larger after a loss', 'आपके तय नियमों से, हार के बाद कभी बड़ा नहीं', 'aapke fixed rules se, haar ke baad kabhi bada nahi'],
  'ap.rep': ['After each trade', 'हर ट्रेड के बाद', 'Har trade ke baad'], 'ap.rep.none': ['No closed AutoPilot trades yet.', 'अभी कोई बंद ऑटोपायलट ट्रेड नहीं।', 'Abhi koi closed AutoPilot trade nahi.'],
  'ap.rep.exp': ['Expected', 'अपेक्षित', 'Expected'], 'ap.rep.res': ['Result', 'नतीजा', 'Result'], 'ap.rep.slip': ['Entry vs plan', 'एंट्री बनाम योजना', 'Entry vs plan'], 'ap.rep.exit': ['Exit', 'निकास', 'Exit'],
  'ap.x.stop': ['Stop', 'स्टॉप', 'Stop'], 'ap.x.target': ['Target', 'टारगेट', 'Target'], 'ap.x.squareOff': ['3:20 PM square-off', '3:20 PM स्क्वेयर-ऑफ़', '3:20 PM square-off'], 'ap.x.emergency': ['Emergency stop', 'आपातकालीन रोक', 'Emergency stop'], 'ap.x.manual': ['Closed', 'बंद', 'Closed'],
  'ap.drift': ['Drift check', 'ड्रिफ़्ट जाँच', 'Drift check'], 'ap.drift.need': ['Compares results with what the engine expected once {need} trades have closed ({n} so far).', '{need} ट्रेड बंद होने पर नतीजों की तुलना इंजन की उम्मीद से होती है (अभी {n})।', '{need} trades band hone pe results ka comparison engine ki ummeed se hota hai (abhi {n}).'],
  'ap.drift.ok': ['Last {n} trades: average {real} against {exp} expected. Within range.', 'पिछले {n} ट्रेड: औसत {real}, उम्मीद {exp}। सीमा में।', 'Last {n} trades: average {real}, expected {exp}. Range mein.'], 'ap.drift.flag': ['Last {n} trades: average {real} against {exp} expected. AutoPilot paused itself.', 'पिछले {n} ट्रेड: औसत {real}, उम्मीद {exp}। ऑटोपायलट अपने आप रुका।', 'Last {n} trades: average {real}, expected {exp}. AutoPilot apne aap ruka.'],
  'ap.log': ['Activity', 'गतिविधि', 'Activity'], 'ap.log.none': ['Nothing has happened yet.', 'अभी कुछ नहीं हुआ।', 'Abhi kuch nahi hua.'],
  'ap.lg.status': ['Status: {x}', 'स्थिति: {x}', 'Status: {x}'], 'ap.lg.mode': ['Mode: {x}', 'मोड: {x}', 'Mode: {x}'], 'ap.lg.proposal': ['Proposed {x}', '{x} प्रस्तावित', '{x} propose kiya'], 'ap.lg.placed': ['Placed practice order: {x}', 'अभ्यास ऑर्डर लगा: {x}', 'Practice order laga: {x}'],
  'ap.lg.blocked': ['Risk check blocked {x}', 'जोखिम जाँच ने {x} रोका', 'Risk check ne {x} roka'], 'ap.lg.refused': ['Practice account refused {x}', 'अभ्यास खाते ने {x} लौटाया', 'Practice account ne {x} refuse kiya'], 'ap.lg.skipped': ['You skipped {x}', 'आपने {x} छोड़ा', 'Aapne {x} skip kiya'],
  'ap.remove': ['Delete the AutoPilot accounts', 'ऑटोपायलट खाते हटाएँ', 'AutoPilot accounts delete karo'], 'ap.remove.body': ['This deletes both AutoPilot practice accounts and their history on this device. It cannot be undone. Your own practice accounts are not touched.', 'यह इस डिवाइस पर दोनों ऑटोपायलट अभ्यास खाते और उनका इतिहास हटाता है। इसे वापस नहीं किया जा सकता। आपके अपने अभ्यास खाते नहीं छुए जाते।', 'Ye is device pe dono AutoPilot practice accounts aur unki history delete karta hai. Ise wapas nahi kiya ja sakta. Aapke apne practice accounts nahi chhue jaate.'],
  'ap.c.paper': ['Practice account only', 'केवल अभ्यास खाता', 'Sirf practice account'], 'ap.c.pilot': ['AutoPilot is running', 'ऑटोपायलट चल रहा है', 'AutoPilot chal raha hai'], 'ap.c.engine': ['The engine approved this plan', 'इंजन ने यह योजना मंज़ूर की', 'Engine ne ye plan approve kiya'],
  'ap.c.engineFresh': ['The engine\'s run is recent', 'इंजन का रन हाल का है', 'Engine ka run recent hai'], 'ap.c.dataQc': ['The price data passed its checks', 'भाव डेटा जाँच में पास', 'Price data checks mein pass'], 'ap.c.open': ['The market is open', 'बाज़ार खुला है', 'Market khula hai'],
  'ap.c.window': ['Inside your entry window', 'आपकी एंट्री विंडो के अंदर', 'Aapki entry window ke andar'], 'ap.c.quote': ['The price is fresh', 'भाव ताज़ा है', 'Price fresh hai'], 'ap.c.stopBelow': ['The stop is below the price', 'स्टॉप भाव से नीचे है', 'Stop price se neeche hai'],
  'ap.c.chase': ['The price has not run away (no chasing)', 'भाव भागा नहीं (पीछा नहीं)', 'Price bhaga nahi (chase nahi)'], 'ap.c.size': ['A size fits your rules', 'आपके नियमों में साइज़ बनता है', 'Aapke rules mein size banta hai'], 'ap.c.noMartingale': ['No bigger size after losses', 'हार के बाद बड़ा साइज़ नहीं', 'Haar ke baad bada size nahi'],
  'ap.c.maxLoss': ['Loss at the stop, after costs, fits your max', 'स्टॉप पर नुकसान, लागत सहित, सीमा में', 'Stop pe loss, costs ke saath, limit mein'], 'ap.c.friction': ['Costs are small next to the risk', 'जोखिम के मुकाबले लागत कम', 'Risk ke mukable costs kam'],
  'ap.c.rewardRisk': ['Reward to risk after costs meets your minimum', 'लागत के बाद इनाम-जोखिम आपकी न्यूनतम सीमा पर', 'Costs ke baad reward-risk aapke minimum pe'], 'ap.c.netEdge': ['Expected value after costs is above zero', 'लागत के बाद अपेक्षित मूल्य शून्य से ऊपर', 'Costs ke baad expected value zero se upar'],
  'ap.c.tradesToday': ['Under today\'s trade limit', 'आज की ट्रेड सीमा के अंदर', 'Aaj ki trade limit ke andar'], 'ap.c.dailyLoss': ['Fits today\'s loss limit, counting open risk', 'खुले जोखिम सहित आज की हानि सीमा में', 'Open risk ke saath aaj ki loss limit mein'],
  'ap.c.weeklyLoss': ['This week has not lost twice the daily limit', 'इस हफ़्ते दैनिक सीमा का दोगुना नुकसान नहीं', 'Is hafte daily limit ka double loss nahi'], 'ap.c.drawdown': ['The book is less than 5% below its peak', 'बुक अपने शिखर से 5% से कम नीचे', 'Book apne peak se 5% se kam neeche'],
  'ap.c.maxOpen': ['Fewer than 2 positions open', '2 से कम पोज़िशन खुली', '2 se kam positions open'], 'ap.c.noAdding': ['Not adding to a holding (no averaging down)', 'पोज़िशन में जोड़ना नहीं (एवरेजिंग डाउन नहीं)', 'Position mein add nahi (averaging down nahi)'],
  'ap.c.sector': ['No second position in the same sector', 'एक ही सेक्टर में दूसरी पोज़िशन नहीं', 'Same sector mein doosri position nahi'], 'ap.c.lossStreak': ['Not after 3 losses in a row today', 'आज लगातार 3 हार के बाद नहीं', 'Aaj lagatar 3 haar ke baad nahi']
});

const BOOKS = ['india', 'crypto'];
const when = (ms, m) => m === 'india' ? fmtIST(new Date(ms), {date: true}) + ' IST' : fmtUTC(new Date(ms), {date: true});
const check = id => t('ap.c.' + id) === 'ap.c.' + id ? id : t('ap.c.' + id);

export function render(v) {
  let C = null, timer = 0, offs = [];
  v.innerHTML = `<div class="pagehead"><div><div class="eyebrow cy">${icon('pilot')} AutoPilot</div><h1>${esc(t('ap.title'))}</h1><p>${esc(t('ap.sub'))}</p></div></div><div id="apbody" class="stack section"></div>`;
  const body = v.querySelector('#apbody');
  const say = r => { if (r && r.error) toast(esc(t('ap.e.' + r.error) === 'ap.e.' + r.error ? r.error : t('ap.e.' + r.error)), 'warn'); };
  body.addEventListener('click', async e => {
    const b = e.target.closest('[data-ap]'); if (!b || !C) return;
    const a = b.dataset.ap;
    if (a === 'setup') { say(await C.enable()); return; }
    if (a === 'emergency') { if (await confirmBox({title: t('ap.emg.title'), body: esc(t('ap.emg.body')), ok: t('ap.b.emergency'), danger: true})) say(await C.cmd('emergency', {reason: 'user'})); return; }
    if (a === 'clear') { say(await C.cmd('clear', {ack: !!body.querySelector('#apack')?.checked})); return; }
    if (a === 'remove') { if (await confirmBox({title: t('ap.remove'), body: esc(t('ap.remove.body')), ok: t('ap.remove'), danger: true})) await C.remove(); return; }
    if (a === 'approve') {
      const r = await C.approve(b.dataset.id), x = r && r.result;
      if (!x) return say(r);
      if (x.type === 'placed') toast(esc(t('ap.r.placed', {s: x.sym})), 'ok');
      else if (x.type === 'blocked') toast(esc(t('ap.r.blocked', {l: x.failed.map(check).join(', ')})), 'warn', 7000);
      else toast(esc(t('ap.r.' + x.type, {e: x.error || ''})), 'warn');
      return;
    }
    if (a === 'skip') { say(await C.skip(b.dataset.id)); return; }
    say(await C.cmd(a));
  });
  onSeg(body, 'apmode', m => { if (C) C.cmd('mode:' + m).then(say); });

  function draw() {
    const p = C && C.get();
    if (!C) { body.innerHTML = `<div class="card">${esc(t('c.loading') === 'c.loading' ? 'Loading…' : t('c.loading'))}</div>`; return; }
    const honest = `<div class="card flat"><ul class="list small" style="margin:0;padding-left:18px">${['h1', 'h2', 'h3', 'h4', 'h5'].map(k => `<li>${esc(t('ap.' + k))}</li>`).join('')}</ul></div>`;
    if (!p) {
      body.innerHTML = `<div class="card accent-em"><h3>${icon('pilot')} ${esc(t('ap.setup.title'))}</h3><p class="muted">${esc(t('ap.setup.note'))}</p><button class="btn primary" data-ap="setup">${icon('plus')}${esc(t('ap.setup.btn'))}</button></div>${honest}`;
      return;
    }
    const S = AP.summary(p, C.marksOf), st = p.status;
    const sx = st === 'running' ? (p.mode === 'auto' ? 'auto' : 'review') : st;
    const btns = st === 'emergency'
      ? `<label class="row small"><input type="checkbox" id="apack"> ${esc(t('ap.ack'))}</label><button class="btn" data-ap="clear">${icon('check')}${esc(t('ap.b.clear'))}</button>`
      : `${st === 'running' ? `<button class="btn" data-ap="pause">${icon('pause')}${esc(t('ap.b.pause'))}</button>` : `<button class="btn primary" data-ap="${st === 'paused' ? 'resume' : 'start'}">${icon('play')}${esc(t(st === 'paused' ? 'ap.b.resume' : 'ap.b.start'))}</button>`}
         ${st !== 'stopped' && st !== 'off' ? `<button class="btn ghost" data-ap="stop">${icon('stop')}${esc(t('ap.b.stop'))}</button>` : ''}
         <button class="btn danger" data-ap="emergency">${icon('warn')}${esc(t('ap.b.emergency'))}</button>`;
    const tone = st === 'running' ? 'ok' : st === 'emergency' ? 'risk' : st === 'paused' ? 'warn' : 'info';
    const cands = AP.candidatesFrom(D.engine), ok = cands.filter(c => c.engineOk);
    const age = D.engine ? Date.now() - D.engine.built_at * 1000 : null;
    const pend = p.proposals.filter(x => x.status === 'pending');
    const R = C.rulesOf('india'), Rc = C.rulesOf('crypto');
    body.innerHTML = `
      <div class="banner ${tone}" role="status">${icon(st === 'running' ? 'play' : st === 'emergency' ? 'warn' : st === 'paused' ? 'pause' : 'info')}<div><b>${esc(t('ap.st.' + st))}</b>${st === 'running' ? ' · ' + esc(t('ap.m.' + p.mode)) : ''}<div class="small">${esc(t('ap.sx.' + sx))}${p.pauseReason && st === 'paused' ? ' ' + esc(t('ap.why.' + p.pauseReason)) : ''}</div></div></div>
      <div class="card"><div class="row between"><div class="row">${btns}</div><div><div class="small muted">${esc(t('ap.mode'))}</div>${seg('apmode', [['review', esc(t('ap.m.review'))], ['auto', esc(t('ap.m.auto'))]], p.mode)}</div></div></div>
      <div class="card"><div class="cardhead"><h3>${icon('engine')} ${esc(t('ap.now'))}</h3><span class="small faint">${age != null ? esc(t('ap.now.age', {a: ago(age, t)})) : ''}</span></div>
        <p class="${ok.length ? '' : 'muted'}" style="margin:0">${esc(ok.length ? t('ap.now.some', {n: ok.length}) : t('ap.now.none'))}</p>
        ${ok.length ? `<div class="tablewrap" style="margin-top:10px"><table class="t"><tbody>${ok.map(c => `<tr><td><b>${esc(c.sym)}</b> <span class="small faint">${esc(c.variant || '')}</span></td><td class="r num">${fmtPx(c.entry, c.market)}</td><td class="r num dn">${fmtPx(c.stop, c.market)}</td><td class="r num up">${fmtPx(c.target, c.market)}</td><td class="r num">${fmtR(c.evNet)}</td></tr>`).join('')}</tbody></table></div>` : ''}
        <p class="small" style="margin:10px 0 0"><a class="linkbtn" href="#/lab">${icon('lab')}${esc(t('ap.now.lab'))}</a></p></div>
      ${p.mode === 'review' || pend.length ? `<div class="card"><div class="cardhead"><h3>${icon('clock')} ${esc(t('ap.prop'))}</h3></div>${pend.length ? pend.map(x => {
        const n = x.checks.length, good = x.checks.filter(c => c.ok).length, bad = x.checks.filter(c => !c.ok).map(c => check(c.id));
        return `<div class="card flat tight" style="margin-top:8px"><div class="row between"><b>${esc(x.cand.sym)} · ${fmtPx(x.cand.entry, x.cand.market)}</b><span class="small faint">${esc(t('ap.prop.left', {m: Math.max(0, Math.ceil((x.expires - Date.now()) / 60000))}))}</span></div>
          <div class="small">${esc(t('ap.prop.checks', {ok: good, n}))}${bad.length ? ` · <span class="dn">${esc(bad.join(', '))}</span>` : ''}</div><div class="small faint">${esc(t('ap.prop.again'))}</div>
          <div class="row" style="margin-top:8px"><button class="btn sm primary" data-ap="approve" data-id="${esc(x.id)}">${icon('check')}${esc(t('ap.prop.ok'))}</button><button class="btn sm ghost" data-ap="skip" data-id="${esc(x.id)}">${esc(t('ap.prop.skip'))}</button></div></div>`;
      }).join('') : `<p class="small muted" style="margin:0">${esc(t('ap.prop.none'))}</p>`}</div>` : ''}
      <div class="grid g2">${BOOKS.map(m => { const s = S[m], b = p.books[m], f = x => fmtMoney(x, m, {sign: x !== 0});
        return `<div class="card"><div class="cardhead"><h3>${icon('wallet')} ${esc(t('ap.book.' + m))}</h3></div><div class="tiles">
          <div class="tile"><div class="small muted">${esc(t('ap.k.value'))}</div><div class="v num">${fmtMoney(s.equity, m)}</div><div class="small ${cls(s.ret)}">${s.ret >= 0 ? '+' : '−'}${Math.abs(s.ret).toFixed(2)}%</div></div>
          <div class="tile"><div class="small muted">${esc(t('ap.k.net'))}</div><div class="v num ${cls(s.net)}">${f(s.net)}</div><div class="small faint">${esc(t('ap.k.costs'))} ${fmtMoney(s.costs, m)}</div></div>
          <div class="tile"><div class="small muted">${esc(t('ap.k.closed'))}</div><div class="v num">${s.closed}</div><div class="small faint">${esc(t('ap.k.open'))} ${s.open}</div></div></div>
          ${Object.keys(b.positions).length ? `<div class="tablewrap" style="margin-top:10px"><table class="t"><tbody>${Object.values(b.positions).map(x => { const so = b.orders.find(o => o.sym === x.sym && o.side === 'sell' && o.type === 'stop' && o.status === 'open'), to = b.orders.find(o => o.sym === x.sym && o.side === 'sell' && o.type === 'limit' && o.status === 'open');
            return `<tr><td><b>${esc(x.sym)}</b></td><td class="r num">${num(x.qty, m === 'crypto' ? 6 : 0)} @ ${fmtPx(x.avg, m)}</td><td class="r num dn">${so ? fmtPx(so.trigger, m) : '–'}</td><td class="r num up">${to ? fmtPx(to.limit, m) : '–'}</td></tr>`; }).join('')}</tbody></table></div>` : `<p class="small faint" style="margin:10px 0 0">${esc(t('ap.pos.none'))}</p>`}</div>`; }).join('')}</div>
      <div class="card"><div class="cardhead"><h3>${icon('history')} ${esc(t('ap.rep'))}</h3></div>${p.reports.length ? `<div class="tablewrap"><table class="t"><thead><tr><th></th><th>${esc(t('ap.rep.exit'))}</th><th class="r">${esc(t('ap.rep.exp'))}</th><th class="r">${esc(t('ap.rep.res'))}</th><th class="r adv-only">${esc(t('ap.rep.slip'))}</th><th class="r">${esc(t('ap.k.net'))}</th></tr></thead><tbody>${p.reports.slice().reverse().slice(0, 40).map(r => `<tr><td><b>${esc(r.sym)}</b><div class="small faint">${esc(when(r.closed, r.market))}</div></td><td>${esc(t('ap.x.' + r.exit))}</td><td class="r num">${fmtR(r.plan.evNet)}</td><td class="r num ${cls(r.R)}">${fmtR(r.R)}</td><td class="r num adv-only">${r.slipBps != null ? r.slipBps.toFixed(1) + ' bps' : '–'}</td><td class="r num ${cls(r.net)}"><b>${fmtMoney(r.net, r.market, {sign: true})}</b></td></tr>`).join('')}</tbody></table></div>` : `<p class="small muted" style="margin:0">${esc(t('ap.rep.none'))}</p>`}
        <p class="small ${p.drift?.flag ? 'dn' : 'faint'}" style="margin:10px 0 0">${icon('pulse')} <b>${esc(t('ap.drift'))}:</b> ${esc(p.drift && p.drift.n >= (p.drift.need || 10) && p.drift.real != null ? t(p.drift.flag ? 'ap.drift.flag' : 'ap.drift.ok', {n: p.drift.n, real: fmtR(p.drift.real), exp: fmtR(p.drift.exp)}) : t('ap.drift.need', {need: 10, n: p.drift ? p.drift.n : 0}))}</p></div>
      <div class="card"><div class="cardhead"><h3>${icon('shield')} ${esc(t('ap.lim'))}</h3></div>
        <dl class="kv"><dt>${esc(t('ap.l.maxLoss'))}</dt><dd class="num">${fmtMoney(+R.max_loss_per_trade_usd, 'india')} · ${fmtMoney(+Rc.max_loss_per_trade_usd, 'crypto')}</dd>
        <dt>${esc(t('ap.l.daily'))}</dt><dd class="num">${fmtMoney(+R.max_daily_loss_usd, 'india')} · ${fmtMoney(+Rc.max_daily_loss_usd, 'crypto')}</dd>
        <dt>${esc(t('ap.l.weekly'))}</dt><dd class="num">${fmtMoney(LIMITS.weeklyLossMult * R.max_daily_loss_usd, 'india')} · ${fmtMoney(LIMITS.weeklyLossMult * Rc.max_daily_loss_usd, 'crypto')}</dd>
        <dt>${esc(t('ap.l.dd'))}</dt><dd class="num">${LIMITS.maxDrawdownPct}%</dd><dt>${esc(t('ap.l.open'))}</dt><dd class="num">${LIMITS.maxOpen}</dd><dt>${esc(t('ap.l.trades'))}</dt><dd class="num">${+R.max_trades_per_day} · ${+Rc.max_trades_per_day}</dd>
        <dt>${esc(t('ap.l.window'))}</dt><dd class="num">${esc(hm(toMin(R.no_entries_before)))}–${esc(hm(toMin(R.no_entries_after)))} IST · ${esc(hm(toMin(Rc.no_entries_before)))}–${esc(hm(toMin(Rc.no_entries_after)))} UTC</dd><dt>${esc(t('ap.l.chase'))}</dt><dd class="num">${LIMITS.chaseR}R</dd>
        <dt>${esc(t('ap.l.streak'))}</dt><dd class="num">${LIMITS.lossStreak}</dd><dt>${esc(t('ap.l.friction'))} ${info('costs')}</dt><dd class="num">${GATES.maxCostR}R</dd><dt>${esc(t('ap.l.size'))}</dt><dd>${esc(t('ap.l.sizeV'))}</dd></dl>
        <p class="small faint" style="margin:10px 0 0">${esc(t('ap.lim.note'))}</p></div>
      <div class="card"><div class="cardhead"><h3>${icon('book')} ${esc(t('ap.log'))}</h3></div>${p.log.length ? `<ul class="list small" style="margin:0;padding-left:18px">${p.log.slice().reverse().slice(0, 25).map(l => `<li><span class="faint">${esc(fmtIST(new Date(l.at), {date: true}))} IST</span> · ${esc(t('ap.lg.' + l.kind, {x: l.kind === 'status' ? t('ap.st.' + l.text) : l.kind === 'mode' ? t('ap.m.' + l.text) : l.text + (l.failed ? ' (' + l.failed.map(check).join(', ') + ')' : '')}))}</li>`).join('')}</ul>` : `<p class="small muted" style="margin:0">${esc(t('ap.log.none'))}</p>`}</div>
      ${honest}
      <div class="row"><button class="btn ghost sm" data-ap="remove">${icon('trash')}${esc(t('ap.remove'))}</button></div>`;
    animateNumbers(body);
  }
  draw();
  pilot().then(ctl => { C = ctl; draw(); }).catch(e => { body.innerHTML = empty(esc(String(e && e.message || e)), 'warn'); });
  offs.push(on('autopilot', () => draw()));
  timer = setInterval(() => { if (C && C.get()?.proposals.some(x => x.status === 'pending')) draw(); }, 30000);
  return () => { clearInterval(timer); offs.forEach(f => f()); };
}
