// Three languages: English (en), Hindi (hi) and Hinglish (hl, Hindi in Roman letters).
// Strings are added as {key: [en, hi, hl]}. A missing translation falls back to English.
const L = {en: 0, hi: 1, hl: 2};
const S = {};
let lang = 'en';
const subs = new Set();
export const LANGS = [['en', 'English'], ['hi', 'हिन्दी'], ['hl', 'Hinglish']];
export function add(dict) { for (const k in dict) S[k] = dict[k]; }
export function t(key, p) {
  const e = S[key];
  let s = e ? (e[L[lang]] ?? e[0]) : key;
  if (Array.isArray(s)) s = s[0];
  if (p) s = s.replace(/\{(\w+)\}/g, (_, k) => p[k] ?? '');
  return s;
}
export const has = key => key in S;
export function getLang() { return lang; }
export function setLang(l) {
  lang = L[l] != null ? l : 'en';
  document.documentElement.lang = lang === 'hi' ? 'hi' : 'en';
  document.documentElement.dataset.lang = lang;
  for (const f of subs) f(lang);
}
export const onLang = f => { subs.add(f); return () => subs.delete(f); };
/** Pick from an inline triple: tri(['Stop', 'स्टॉप', 'Stop']) */
export const tri = a => Array.isArray(a) ? (a[L[lang]] ?? a[0]) : a;

add({
  'app.tag': ['Learn · Research · Practise', 'सीखें · जाँचें · अभ्यास करें', 'Seekho · Research · Practice'],
  'nav.home': ['Home', 'होम', 'Home'],
  'nav.discover': ['Discover', 'खोजें', 'Discover'],
  'nav.analysis': ['Market analysis', 'बाज़ार विश्लेषण', 'Market analysis'],
  'nav.trade': ['Paper Trading', 'पेपर ट्रेडिंग', 'Paper Trading'], 'nav.trade.s': ['Paper', 'पेपर', 'Paper'],
  'nav.learn': ['Academy', 'अकादमी', 'Academy'],
  'nav.intelligence': ['Intelligence', 'इंटेलिजेंस', 'Intelligence'],
  'nav.portfolio': ['Portfolio', 'पोर्टफ़ोलियो', 'Portfolio'],
  'nav.engine': ['Engine room', 'इंजन रूम', 'Engine room'],
  'nav.settings': ['Settings', 'सेटिंग्स', 'Settings'],
  'nav.autopilot': ['AutoPilot', 'ऑटोपायलट', 'AutoPilot'],
  'nav.lab': ['Strategy Lab', 'स्ट्रैटेजी लैब', 'Strategy Lab'],
  'nav.health': ['System health', 'सिस्टम हेल्थ', 'System health'],
  'nav.more': ['More', 'और', 'More'],
  'more.autopilot': ['Practice book that follows the engine\'s approved plans', 'इंजन की मंज़ूर योजनाओं पर चलने वाली अभ्यास बुक', 'Engine ke approved plans pe chalne wali practice book'],
  'more.lab': ['Every strategy tested after costs; the current champion', 'लागत के बाद जाँची हर रणनीति; मौजूदा चैंपियन', 'Costs ke baad test hui har strategy; current champion'],
  'more.portfolio': ['Your results, wins and losses side by side', 'आपके नतीजे, जीत और हार साथ-साथ', 'Aapke results, jeet aur haar saath-saath'],
  'more.learn': ['Lessons from the first trade to risk control', 'पहले ट्रेड से जोखिम नियंत्रण तक के पाठ', 'Pehle trade se risk control tak ke lessons'],
  'more.settings': ['Language, theme, rules and accounts', 'भाषा, थीम, नियम और खाते', 'Language, theme, rules aur accounts'],
  'more.health': ['Data freshness, engine runs, what is verified and what is not', 'डेटा की ताज़गी, इंजन रन, क्या जाँचा गया और क्या नहीं', 'Data ki freshness, engine runs, kya verify hua aur kya nahi'],
  'c.or': ['or', 'या', 'ya'],
  'home.scoreTag': ['Score {s}/100 · ranking only', 'स्कोर {s}/100 · सिर्फ़ रैंकिंग', 'Score {s}/100 · sirf ranking'],
  'mode.beginner': ['Beginner', 'शुरुआती', 'Beginner'],
  'mode.intermediate': ['Intermediate', 'मध्यम', 'Intermediate'], 'mode.elite': ['Elite', 'एलीट', 'Elite'],
  'lv.title': ['Choose your level', 'अपना स्तर चुनें', 'Apna level chuno'],
  'lv.beginner.s': ['New to markets. Five simple pages, plain words, nothing you can break.', 'बाज़ार में नए हैं। पाँच आसान पेज, सरल शब्द, कुछ बिगड़ नहीं सकता।', 'Market mein naye ho. Paanch simple pages, aasan shabd, kuch bigad nahi sakta.'],
  'lv.intermediate.s': ['You know the basics. Adds research, full analysis and your results.', 'मूल बातें आती हैं। रिसर्च, पूरा विश्लेषण और आपके नतीजे जुड़ते हैं।', 'Basics aate hain. Research, poora analysis aur aapke results judte hain.'],
  'lv.elite.s': ['Everything: the engine, the Strategy Lab, AutoPilot and every number.', 'सब कुछ: इंजन, स्ट्रैटेजी लैब, ऑटोपायलट और हर अंक।', 'Sab kuch: engine, Strategy Lab, AutoPilot aur har number.'],
  'lv.set': ['Level set: {l}. Change it any time at the top.', 'स्तर: {l}। ऊपर से कभी भी बदलें।', 'Level: {l}. Upar se kabhi bhi badlo.'],
  'nav.map': ['Stock map', 'शेयर मैप', 'Stock map'], 'nav.map.s': ['Map', 'मैप', 'Map'], 'nav.five': ['Top five', 'टॉप पाँच', 'Top five'], 'nav.plans': ['Plans', 'प्लान', 'Plans'],
  'more.home': ['Start here', 'यहाँ से शुरू करें', 'Yahan se shuru karo'], 'more.map': ['Every share as a tile, coloured by its move', 'हर शेयर एक टाइल, चाल के हिसाब से रंग', 'Har share ek tile, chaal ke hisaab se rang'],
  'more.five': ['The five names the bot ranks highest, and its real test record', 'बॉट की सबसे ऊँची रैंक वाले पाँच नाम, और उसका असली टेस्ट रिकॉर्ड', 'Bot ki sabse oonchi rank wale paanch naam, aur uska asli test record'],
  'more.plans': ['What each level includes and how access works', 'हर स्तर में क्या है और एक्सेस कैसे मिलता है', 'Har level mein kya hai aur access kaise milta hai'],
  'more.discover': ['Search every stock and coin', 'हर शेयर और कॉइन खोजें', 'Har stock aur coin search karo'], 'more.intelligence': ['The engine, stage by stage', 'इंजन, चरण दर चरण', 'Engine, stage by stage'], 'more.trade': ['Practise with virtual money', 'वर्चुअल पैसे से अभ्यास', 'Virtual paise se practice'],
  'more.above': ['From higher levels', 'ऊँचे स्तरों से', 'Upar ke levels se'],
  'mode.label': ['Experience mode', 'अनुभव मोड', 'Experience mode'],
  'explain.btn': ['Explain simply', 'आसान भाषा में समझाएँ', 'Simple mein samjhao'],
  'explain.on': ['Simple explanations are on', 'आसान व्याख्या चालू है', 'Simple explanations on hain'],
  'explain.off': ['Simple explanations are off', 'आसान व्याख्या बंद है', 'Simple explanations off hain'],
  'theme.dark': ['Dark', 'डार्क', 'Dark'], 'theme.light': ['Light', 'लाइट', 'Light'],
  'market.india': ['Indian stocks', 'भारतीय शेयर', 'Indian stocks'],
  'market.crypto': ['Crypto', 'क्रिप्टो', 'Crypto'],
  'market.demo': ['Demo market', 'डेमो मार्केट', 'Demo market'],
  'market.both': ['Both', 'दोनों', 'Dono'],
  'status.nseOpen': ['NSE open', 'NSE खुला है', 'NSE open hai'],
  'status.nseClosed': ['NSE closed', 'NSE बंद है', 'NSE band hai'],
  'status.opensIn': ['opens {when}', '{when} खुलेगा', '{when} khulega'],
  'status.closesAt': ['closes 3:30 PM', '3:30 PM पर बंद होगा', '3:30 PM pe band hoga'],
  'status.crypto': ['Crypto 24/7', 'क्रिप्टो 24/7', 'Crypto 24/7'],
  'status.cryptoLive': ['Crypto live', 'क्रिप्टो लाइव', 'Crypto live'],
  'status.cryptoDelayed': ['Crypto from last update', 'क्रिप्टो पिछले अपडेट से', 'Crypto last update se'],
  'status.weekend': ['Weekend', 'सप्ताहांत', 'Weekend'],
  'status.holiday': ['Holiday: {name}', 'छुट्टी: {name}', 'Chhutti: {name}'],
  'status.nodata': ['No fresh prices today', 'आज ताज़ा भाव नहीं आए', 'Aaj fresh prices nahi aaye'],
  'data.stocksUpdated': ['Stock prices updated {ago} (delayed)', 'शेयर भाव {ago} अपडेट हुए (देरी से)', 'Stock prices {ago} update hue (delayed)'],
  'data.delayedNote': ['Stock prices are free, delayed Yahoo Finance quotes, refreshed about every 5 minutes in market hours. Not for real trading.', 'शेयर भाव Yahoo Finance के मुफ़्त, देरी वाले भाव हैं, बाज़ार के समय लगभग हर 5 मिनट में ताज़ा होते हैं। असली ट्रेडिंग के लिए नहीं।', 'Stock prices Yahoo Finance ke free, delayed quotes hain, market time mein lagbhag har 5 minute refresh hote hain. Real trading ke liye nahi.'],
  'time.justNow': ['just now', 'अभी-अभी', 'abhi abhi'],
  'time.minAgo': ['{n} min ago', '{n} मिनट पहले', '{n} min pehle'],
  'time.hrAgo': ['{n} h ago', '{n} घंटे पहले', '{n} ghante pehle'],
  'time.dayAgo': ['{n} days ago', '{n} दिन पहले', '{n} din pehle'],
  'c.close': ['Close', 'बंद करें', 'Close'], 'c.cancel': ['Cancel', 'रद्द करें', 'Cancel'], 'c.back': ['Back', 'पीछे', 'Back'],
  'c.next': ['Next', 'आगे', 'Aage'], 'c.skip': ['Skip', 'छोड़ें', 'Skip'], 'c.done': ['Done', 'हो गया', 'Ho gaya'],
  'c.save': ['Save', 'सेव करें', 'Save'], 'c.reset': ['Reset', 'रीसेट', 'Reset'], 'c.search': ['Search', 'खोजें', 'Search'],
  'c.seeAll': ['See all', 'सब देखें', 'Sab dekho'], 'c.learnMore': ['Learn more', 'और जानें', 'Aur jaano'],
  'c.loading': ['Loading…', 'लोड हो रहा है…', 'Load ho raha hai…'], 'c.retry': ['Try again', 'फिर कोशिश करें', 'Phir try karo'],
  'c.yes': ['Yes', 'हाँ', 'Haan'], 'c.no': ['No', 'नहीं', 'Nahi'], 'c.confirm': ['Confirm', 'पक्का करें', 'Confirm'],
  'c.edit': ['Edit', 'बदलें', 'Edit'], 'c.download': ['Download', 'डाउनलोड', 'Download'], 'c.copy': ['Copy', 'कॉपी', 'Copy'], 'c.copied': ['Copied', 'कॉपी हो गया', 'Copy ho gaya'],
  'c.price': ['Price', 'भाव', 'Price'], 'c.change': ['Change', 'बदलाव', 'Change'], 'c.today': ['Today', 'आज', 'Aaj'],
  'c.shares': ['shares', 'शेयर', 'shares'], 'c.coins': ['coins', 'कॉइन', 'coins'], 'c.units': ['units', 'यूनिट', 'units'],
  'c.source': ['Source', 'स्रोत', 'Source'], 'c.updated': ['Updated', 'अपडेट', 'Updated'],
  'c.paperTag': ['Paper money', 'पेपर मनी', 'Paper money'],
  'c.paperOnly': ['Practice money only. Real-money trading is switched off.', 'सिर्फ़ अभ्यास का पैसा। असली पैसे की ट्रेडिंग बंद है।', 'Sirf practice money. Real-money trading band hai.'],
  'c.notAdvice': ['Educational only. Not investment advice. Not a SEBI-registered adviser. Most people who day trade lose money.', 'सिर्फ़ सीखने के लिए। निवेश सलाह नहीं। SEBI-पंजीकृत सलाहकार नहीं। ज़्यादातर डे ट्रेडर पैसा गँवाते हैं।', 'Sirf seekhne ke liye. Investment advice nahi. SEBI-registered adviser nahi. Zyada tar day traders paisa gawaate hain.'],
  'c.simNotPrediction': ['A simulation is not a prediction.', 'सिमुलेशन भविष्यवाणी नहीं है।', 'Simulation prediction nahi hai.'],
  'greet.morning': ['Good morning', 'सुप्रभात', 'Good morning'], 'greet.afternoon': ['Good afternoon', 'नमस्ते', 'Good afternoon'],
  'greet.evening': ['Good evening', 'शुभ संध्या', 'Good evening'], 'greet.night': ['Hello', 'नमस्ते', 'Hello'],
  'w.tf': ['Target first', 'टारगेट पहले', 'Target pehle'], 'w.sf': ['Stop first', 'स्टॉप पहले', 'Stop pehle'], 'w.nei': ['Neither by the close', 'बंद तक कोई नहीं', 'Close tak koi nahi'],
  'home.noData': ['Market data could not load. Check your connection; nothing below is made up.', 'बाज़ार का डेटा लोड नहीं हुआ। कनेक्शन जाँचें; नीचे कुछ भी गढ़ा नहीं गया है।', 'Market data load nahi hua. Connection check karo; neeche kuch bhi banaya hua nahi hai.'],
  'disc.notFound': ['We do not follow “{s}”.', 'हम “{s}” को फ़ॉलो नहीं करते।', 'Hum “{s}” ko follow nahi karte.'],
  'data.failed': ['Market data could not load ({e}). Nothing is made up: prices stay empty until it loads.', 'बाज़ार डेटा लोड नहीं हुआ ({e})। कुछ भी बनाया नहीं जाता: लोड होने तक भाव ख़ाली रहेंगे।', 'Market data load nahi hua ({e}). Kuch bhi banaya nahi jaata: load hone tak prices khaali rahenge.'],
  'state.met': ['Conditions met for a practice setup', 'अभ्यास सेटअप की शर्तें पूरी हैं', 'Practice setup ki conditions poori hain'],
  'state.waiting': ['Waiting for confirmation', 'पुष्टि का इंतज़ार', 'Confirmation ka wait'],
  'state.elevated': ['Elevated risk', 'जोखिम ज़्यादा है', 'Risk zyada hai'],
  'state.failed': ['Conditions failed', 'शर्तें पूरी नहीं हुईं', 'Conditions fail ho gayi'],
  'state.insufficient': ['Insufficient data', 'डेटा काफ़ी नहीं है', 'Data kaafi nahi hai'],
  'state.closed': ['Market closed', 'बाज़ार बंद है', 'Market band hai'],
  'score.label': ['Research score', 'रिसर्च स्कोर', 'Research score'],
  'score.note': ['A ranking from 0 to 100, not a chance of winning.', '0 से 100 तक की रैंकिंग, जीतने की संभावना नहीं।', '0 se 100 tak ki ranking, jeetne ka chance nahi.']
});
