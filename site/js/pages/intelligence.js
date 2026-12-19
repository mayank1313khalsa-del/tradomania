// Intelligence Centre: the engine's last run on GitHub Actions as fifteen stages, from live market data to
// a paper trade or a rejection, and on to how its forecasts turned out. Every number on this page is read
// from that run's record (engine.json, ledger.json): it is a replay of what happened, not live activity,
// and a stage nothing reached says so. Nothing here is animated to look busy.
import {t, add, tri} from '../core/i18n.js';
import {store, on} from '../core/store.js';
import {D, dataUrl} from '../core/data.js';
import {esc, num, pct, cls, ago, dp, fmtR} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {empty, toast, sheet, sheetHead, reduced} from '../ui/dom.js';
import {sparkSVG} from '../ui/charts.js';
import {mountFigure} from '../ui/figure.js';

add({
  'ic.fig.h': ['How an idea becomes a paper trade', 'एक आइडिया पेपर ट्रेड कैसे बनता है', 'Ek idea paper trade kaise banta hai'],
  'ic.fig.txt': ['Every symbol starts on the bottom plate, and each plate lets fewer through than the one below: the data checks, the market context, the cost and risk gates, then the decision. The top plate is what happened afterwards, wins and losses alike.',
    'हर सिंबल सबसे नीचे की प्लेट से शुरू होता है, और हर प्लेट अपने नीचे वाली से कम को आगे जाने देती है: डेटा की जाँच, बाज़ार का माहौल, लागत और जोखिम के गेट, फिर फ़ैसला। सबसे ऊपर की प्लेट बताती है कि बाद में क्या हुआ, जीत और हार दोनों।',
    'Har symbol sabse neeche wali plate se shuru hota hai, aur har plate apne neeche wali se kam ko aage jaane deti hai: data ki jaanch, market ka mahaul, cost aur risk ke gate, phir faisla. Sabse upar wali plate batati hai ki baad mein kya hua, jeet aur haar dono.'],
  'ic.fig.note': ['A drawing, not data: the real stages and their results are just below.', 'यह एक चित्र है, डेटा नहीं: असली चरण और उनके नतीजे ठीक नीचे हैं।', 'Yeh ek drawing hai, data nahin: asli stages aur unke nateeje theek neeche hain.'],
  'ic.fig.rest': ['Point at or tap a plate', 'किसी प्लेट पर पॉइंट या टैप करें', 'Kisi plate par point ya tap karo'],
  'ic.fig.label': ['Drawing: five stacked plates, each with fewer holes than the one below, from the data at the bottom to the outcome at the top.', 'चित्र: एक के ऊपर एक पाँच प्लेटें, हर प्लेट में नीचे वाली से कम छेद, सबसे नीचे डेटा से सबसे ऊपर नतीजे तक।', 'Drawing: ek ke upar ek paanch plates, har plate mein neeche wali se kam chhed, sabse neeche data se sabse upar nateeje tak.'],
  'ic.fig.gates': ['Gates', 'गेट', 'Gates'],
  'ic.title': ['Intelligence Centre', 'इंटेलिजेंस सेंटर', 'Intelligence Centre'],
  'ic.sub': ['How the engine reached its decisions on its last run, stage by stage. Select any stage to see what it did, with which data, how long it took and how sure it can be.', 'इंजन अपने पिछले रन में फ़ैसलों तक कैसे पहुँचा, चरण-दर-चरण। कोई भी चरण चुनें: उसने क्या किया, किस डेटा से, कितना समय लगा और वह कितना निश्चित हो सकता है।', 'Engine apne last run mein decisions tak kaise pahuncha, stage by stage. Koi bhi stage chuno: usne kya kiya, kis data se, kitna time laga aur wo kitna sure ho sakta hai.'],
  'ic.replay': ['Record of the run at {t}', '{t} के रन का रिकॉर्ड', '{t} ke run ka record'], 'ic.age': ['{a} · took {s} s', '{a} · {s} सेकंड लगे', '{a} · {s} second lage'],
  'ic.cadence': ['Runs on GitHub Actions every 5 minutes in NSE hours and hourly otherwise. GitHub can start runs late or skip them. This page shows the latest finished run; it is not live activity.', 'NSE समय में हर 5 मिनट और बाक़ी समय हर घंटे GitHub Actions पर चलता है। GitHub रन देर से शुरू कर सकता है या छोड़ सकता है। यह पेज ताज़ा पूरा हुआ रन दिखाता है; यह लाइव गतिविधि नहीं।', 'NSE time mein har 5 minute aur baaki time har ghante GitHub Actions pe chalta hai. GitHub run late shuru kar sakta hai ya skip kar sakta hai. Ye page latest finished run dikhata hai; ye live activity nahi.'],
  'ic.lane.in': ['Data', 'डेटा', 'Data'], 'ic.lane.ctx': ['Context (never changes a decision by itself)', 'संदर्भ (ख़ुद कोई फ़ैसला नहीं बदलता)', 'Context (khud koi decision nahi badalta)'], 'ic.lane.gates': ['Gates, in order: a candidate must pass every one', 'द्वार, क्रम से: उम्मीदवार को हर एक पास करना होगा', 'Gates, order mein: candidate ko har ek pass karna hoga'],
  'ic.lane.out': ['Decision', 'फ़ैसला', 'Decision'], 'ic.lane.learn': ['Measured afterwards', 'बाद में मापा गया', 'Baad mein measure kiya'],
  'ic.f.plain': ['In plain words', 'सरल शब्दों में', 'Simple shabdon mein'], 'ic.f.what': ['What it does', 'यह क्या करता है', 'Ye kya karta hai'], 'ic.f.why': ['Why it matters', 'यह क्यों ज़रूरी है', 'Ye kyun zaroori hai'], 'ic.f.inputs': ['Inputs', 'इनपुट', 'Inputs'],
  'ic.f.provider': ['Source', 'स्रोत', 'Source'], 'ic.f.when': ['When', 'कब', 'Kab'], 'ic.f.calc': ['How it is calculated', 'कैसे गणना होती है', 'Calculation kaise hoti hai'], 'ic.f.took': ['Time taken', 'लगा समय', 'Laga time'],
  'ic.f.result': ['Result on this run', 'इस रन का नतीजा', 'Is run ka result'], 'ic.f.verdict': ['Pass or fail', 'पास या फ़ेल', 'Pass ya fail'], 'ic.f.unc': ['How sure it can be', 'यह कितना निश्चित हो सकता है', 'Ye kitna sure ho sakta hai'],
  'ic.v.ok': ['Passed', 'पास', 'Pass'], 'ic.v.block': ['Stopped candidates', 'उम्मीदवार रोके', 'Candidates roke'], 'ic.v.idle': ['Nothing reached this stage', 'इस चरण तक कुछ नहीं पहुँचा', 'Is stage tak kuch nahi pahuncha'], 'ic.v.info': ['Information only', 'केवल जानकारी', 'Sirf jaankari'], 'ic.v.warn': ['Passed with warnings', 'चेतावनी के साथ पास', 'Warnings ke saath pass'],
  'ic.notTimed': ['not timed separately (part of the trigger step)', 'अलग से नहीं मापा (ट्रिगर चरण का हिस्सा)', 'alag se measure nahi (trigger step ka hissa)'], 'ic.at': ['{t}, {s} s into the run', '{t}, रन के {s} सेकंड बाद', '{t}, run ke {s} second baad'],
  'ic.analyse': ['Analyse one stock or coin yourself', 'ख़ुद एक शेयर या कॉइन का विश्लेषण करें', 'Khud ek stock ya coin ka analysis karo'], 'ic.analyseTxt': ['Runs eleven steps in your browser on live or recent prices and shows each one as it really happens.', 'आपके ब्राउज़र में ताज़ा भावों पर ग्यारह कदम चलाता है और हर कदम जैसा असल में होता है वैसा दिखाता है।', 'Aapke browser mein fresh prices pe gyarah steps chalata hai aur har step jaisa asal mein hota hai waisa dikhata hai.'],
  'ic.log': ['Run log', 'रन लॉग', 'Run log'], 'ic.logNote': ['The lines the engine wrote during that run, with their recorded times.', 'उस रन में इंजन की लिखी पंक्तियाँ, उनके दर्ज समय के साथ।', 'Us run mein engine ki likhi lines, unke recorded time ke saath.'],
  'ic.ev': ['Rule evidence by market', 'बाज़ार अनुसार नियम का सबूत', 'Market ke hisaab se rule ka evidence'], 'ic.ev.regime': ['By market regime', 'बाज़ार हालत अनुसार', 'Market regime ke hisaab se'],
  'ic.scan': ['Scanner results', 'स्कैनर नतीजे', 'Scanner results'], 'ic.scan.note': ['A hit matched a rule. It is not a recommendation.', 'हिट ने एक नियम से मेल खाया। यह सलाह नहीं है।', 'Hit ne ek rule se match kiya. Ye recommendation nahi hai.'], 'ic.scan.none': ['The scanner did not run on this update.', 'इस अपडेट में स्कैनर नहीं चला।', 'Is update mein scanner nahi chala.'], 'ic.scan.nohits': ['No hits on this update.', 'इस अपडेट में कोई हिट नहीं।', 'Is update mein koi hit nahi.'],
  'ic.news': ['Headlines checked', 'जाँची सुर्खियाँ', 'Headlines check hui'], 'ic.newsNote': ['Untrusted text from Yahoo Finance. Tone is keyword-based; instructions inside headlines are never followed.', 'Yahoo Finance का अविश्वसनीय पाठ। टोन कीवर्ड से; सुर्खियों में लिखे निर्देश कभी नहीं माने जाते।', 'Yahoo Finance ka untrusted text. Tone keywords se; headlines mein likhe instructions kabhi follow nahi hote.'],
  'ic.lb': ['Walk-forward record by symbol', 'सिंबल अनुसार वॉक-फ़ॉरवर्ड रिकॉर्ड', 'Symbol ke hisaab se walk-forward record'], 'ic.lbNote': ['Each symbol\'s out-of-sample trades after costs. The score orders ideas from 0 to 100; it is not a probability.', 'हर सिंबल के लागत के बाद आउट-ऑफ़-सैंपल ट्रेड। स्कोर 0 से 100 में विचारों का क्रम है; यह संभावना नहीं।', 'Har symbol ke costs ke baad out-of-sample trades. Score 0 se 100 mein ideas ka order hai; ye probability nahi.'],
  'ic.an': ['Scorecards', 'स्कोरकार्ड', 'Scorecards'], 'ic.bm': ['Unusual volume', 'असामान्य वॉल्यूम', 'Unusual volume'], 'ic.bmNote': ['Symbols trading at least 1.5 times their usual volume for this time of day.', 'इस समय के अपने सामान्य वॉल्यूम से कम से कम 1.5 गुना ट्रेड हो रहे सिंबल।', 'Is time ke apne normal volume se kam se kam 1.5 guna trade ho rahe symbols.'],
  'ic.more': ['and {n} more', 'और {n}', 'aur {n}'], 'ic.noData': ['The engine\'s record could not load. Nothing is shown instead of made-up numbers.', 'इंजन का रिकॉर्ड लोड नहीं हुआ। बनावटी अंकों की जगह कुछ नहीं दिखाया गया।', 'Engine ka record load nahi hua. Fake numbers ki jagah kuch nahi dikhaya.']
});

// The fifteen stages: [id, icon, lane, log desk]. Text for each is in STAGE_TEXT below.
const STAGES = [
  ['data', 'data', 'in', 'Data'], ['qc', 'shield', 'in', 'Data checks'],
  ['regimes', 'trend', 'ctx', 'Regimes'], ['scanner', 'search', 'ctx', 'Scanner'], ['context', 'volume', 'ctx', null], ['news', 'news', 'ctx', 'News'],
  ['triggers', 'bolt', 'gates', 'Triggers'], ['evidence', 'lab', 'gates', 'Rule evidence'], ['costs', 'wallet', 'gates', null], ['sim', 'dice', 'gates', null], ['risk', 'shield', 'gates', null],
  ['rejected', 'x', 'out', null], ['paper', 'trade', 'out', 'Broker'],
  ['ledger', 'book', 'learn', 'Ledger'], ['outcomes', 'target', 'learn', null]
];
const L3 = (en, hi, hl) => [en, hi, hl];
const STAGE_TEXT = {
  data: {title: L3('Live market data', 'लाइव बाज़ार डेटा', 'Live market data'),
    plain: L3('Collecting the price sheets before any thinking starts.', 'सोचने से पहले भावों की शीटें इकट्ठा करना।', 'Sochne se pehle price sheets ikattha karna.'),
    what: L3('Downloads 5-minute and daily price bars for every symbol on the list.', 'सूची के हर सिंबल के 5-मिनट और दैनिक बार डाउनलोड करता है।', 'List ke har symbol ke 5-minute aur daily bars download karta hai.'),
    why: L3('Every later stage works on these prices. When a download fails, the symbol is left out; nothing is filled in by guesswork.', 'आगे का हर चरण इन्हीं भावों पर चलता है। डाउनलोड फ़ेल हो तो सिंबल छोड़ा जाता है; अंदाज़े से कुछ नहीं भरा जाता।', 'Aage ka har stage inhi prices pe chalta hai. Download fail ho to symbol chhod diya jata hai; andaze se kuch nahi bhara jata.'),
    provider: L3('NSE: Yahoo Finance, delayed about 15 minutes. Crypto: Binance spot in USDT; Yahoo\'s US dollar price only as a flagged backup.', 'NSE: Yahoo Finance, लगभग 15 मिनट देर। क्रिप्टो: Binance स्पॉट USDT में; Yahoo का डॉलर भाव केवल चिह्नित बैकअप।', 'NSE: Yahoo Finance, lagbhag 15 minute late. Crypto: Binance spot USDT mein; Yahoo ka dollar price sirf flagged backup.'),
    calc: L3('Only completed bars are kept; the bar still forming is ignored, so no stage can use a price that had not happened yet.', 'केवल पूरे बार रखे जाते हैं; बनता हुआ बार छोड़ा जाता है, ताकि कोई चरण ऐसा भाव न ले जो हुआ ही न हो।', 'Sirf poore bars rakhe jaate hain; banta hua bar chhoda jata hai, taaki koi stage aisa price na le jo hua hi na ho.'),
    unc: L3('Free data can arrive late, have gaps or contain errors. The next stage checks it.', 'मुफ़्त डेटा देर से आ सकता है, उसमें खाली जगह या ग़लतियाँ हो सकती हैं। अगला चरण इसे जाँचता है।', 'Free data late aa sakta hai, usme gaps ya galtiyan ho sakti hain. Agla stage ise check karta hai.')},
  qc: {title: L3('Data checks', 'डेटा जाँच', 'Data checks'),
    plain: L3('Throwing out torn or smudged price sheets.', 'फटी या धुंधली शीटें अलग करना।', 'Phati ya dhundhli sheets alag karna.'),
    what: L3('Checks each series for missing bars, impossible prices, sudden spikes and splits, and compares the daily close between providers.', 'हर सीरीज़ में ग़ायब बार, असंभव भाव, अचानक उछाल और स्प्लिट जाँचता है, और प्रदाताओं के दैनिक क्लोज़ मिलाता है।', 'Har series mein missing bars, impossible prices, achanak spikes aur splits check karta hai, aur providers ke daily close milata hai.'),
    why: L3('A wrong price can make a bad trade look good. Bad series are quarantined, never repaired.', 'ग़लत भाव बुरे ट्रेड को अच्छा दिखा सकता है। ख़राब सीरीज़ अलग की जाती है, कभी ठीक नहीं की जाती।', 'Galat price bure trade ko achha dikha sakta hai. Kharab series quarantine hoti hai, kabhi repair nahi hoti.'),
    provider: L3('The engine\'s own checks (scripts/dataqc.py).', 'इंजन की अपनी जाँच (scripts/dataqc.py)।', 'Engine ki apni checks (scripts/dataqc.py).'),
    calc: L3('A failed hard check quarantines the symbol. A spike that reverses on the next bar is flagged, and its session is left out of research.', 'ज़रूरी जाँच फ़ेल हो तो सिंबल अलग। अगले बार में पलटने वाला उछाल चिह्नित होता है और वह सत्र रिसर्च से बाहर।', 'Zaroori check fail ho to symbol quarantine. Agle bar mein palatne wala spike flag hota hai aur wo session research se bahar.'),
    unc: L3('Catches obvious errors, not every subtle one.', 'साफ़ ग़लतियाँ पकड़ता है, हर बारीक नहीं।', 'Saaf galtiyan pakadta hai, har bareek nahi.')},
  regimes: {title: L3('Market regimes', 'बाज़ार की हालत', 'Market regimes'),
    plain: L3('Is the road going up, flat or down, and is it bumpy?', 'सड़क ऊपर जा रही है, सीधी है या नीचे, और कितनी ऊबड़-खाबड़?', 'Road upar ja rahi hai, seedhi hai ya neeche, aur kitni ubad-khabad?'),
    what: L3('Labels each market\'s trend (up, range, down) and volatility (low, normal, high).', 'हर बाज़ार का रुझान (ऊपर, सीमित, नीचे) और उतार-चढ़ाव (कम, सामान्य, ज़्यादा) बताता है।', 'Har market ka trend (up, range, down) aur volatility (low, normal, high) batata hai.'),
    why: L3('A rule can behave differently in different conditions, so research reports its results by regime.', 'अलग हालत में नियम अलग चल सकता है, इसलिए रिसर्च हालत अनुसार नतीजे देती है।', 'Alag condition mein rule alag chal sakta hai, isliye research regime ke hisaab se results deti hai.'),
    provider: L3('Daily bars, using only data up to each day (point in time).', 'दैनिक बार, हर दिन तक का ही डेटा (पॉइंट इन टाइम)।', 'Daily bars, har din tak ka hi data (point in time).'),
    calc: L3('Trend from the 20-day average\'s slope and its place against the 50-day; volatility from where today\'s average true range ranks over the past year.', 'रुझान 20-दिन औसत के ढलान और 50-दिन के मुकाबले उसकी जगह से; उतार-चढ़ाव पिछले साल में आज के ATR की रैंक से।', 'Trend 20-day average ke slope aur 50-day ke mukable uski jagah se; volatility pichhle saal mein aaj ke ATR ki rank se.'),
    unc: L3('Labels describe the recent past; regimes change without warning.', 'ये लेबल हाल का अतीत बताते हैं; हालत बिना चेतावनी बदलती है।', 'Ye labels recent past batate hain; regime bina warning badalta hai.')},
  scanner: {title: L3('Scanner', 'स्कैनर', 'Scanner'),
    plain: L3('Circling interesting charts with a pencil.', 'दिलचस्प चार्ट पर पेंसिल से घेरा लगाना।', 'Interesting charts pe pencil se gola lagana.'),
    what: L3('Scans every chart for opening-range breakouts and daily patterns (20-day breakout, bull flag, reclaimed average, oversold).', 'हर चार्ट में ओपनिंग-रेंज ब्रेकआउट और दैनिक पैटर्न खोजता है।', 'Har chart mein opening-range breakout aur daily patterns dhoondta hai.'),
    why: L3('Narrows a long list to the charts worth a closer look.', 'लंबी सूची को देखने लायक चार्ट तक छोटा करता है।', 'Lambi list ko dekhne layak charts tak chhota karta hai.'),
    provider: L3('The trader-scanner skill, on the engine\'s bars.', 'trader-scanner स्किल, इंजन के बार पर।', 'trader-scanner skill, engine ke bars pe.'),
    calc: L3('Fixed pattern rules. A hit only means a pattern appeared.', 'तय पैटर्न नियम। हिट का मतलब बस पैटर्न दिखा।', 'Fixed pattern rules. Hit ka matlab bas pattern dikha.'),
    unc: L3('A pattern appearing says nothing yet about whether it pays after costs.', 'पैटर्न दिखना यह नहीं बताता कि लागत के बाद यह फ़ायदेमंद है।', 'Pattern dikhna ye nahi batata ki costs ke baad ye faydemand hai.')},
  context: {title: L3('Scorecards and volume', 'स्कोरकार्ड और वॉल्यूम', 'Scorecards aur volume'),
    plain: L3('A health card for each stock, and a note when one is unusually busy.', 'हर शेयर का हेल्थ कार्ड, और जब कोई असामान्य रूप से व्यस्त हो तो नोट।', 'Har stock ka health card, aur jab koi unusually busy ho to note.'),
    what: L3('A trend and momentum scorecard for each symbol, and a list of symbols trading far more than usual.', 'हर सिंबल का ट्रेंड और मोमेंटम स्कोरकार्ड, और सामान्य से बहुत ज़्यादा ट्रेड वाले सिंबल।', 'Har symbol ka trend aur momentum scorecard, aur normal se bahut zyada trade wale symbols.'),
    why: L3('Context for you to read. These numbers never approve or block a trade.', 'आपके पढ़ने के लिए संदर्भ। ये अंक कभी ट्रेड मंज़ूर या रोकते नहीं।', 'Aapke padhne ke liye context. Ye numbers kabhi trade approve ya block nahi karte.'),
    provider: L3('A year of daily closes, and today\'s 5-minute volume.', 'एक साल के दैनिक क्लोज़, और आज का 5-मिनट वॉल्यूम।', 'Ek saal ke daily close, aur aaj ka 5-minute volume.'),
    calc: L3('Moving averages, RSI, ATR %, returns over 1 week to 1 year; volume against the usual for the same time of day.', 'मूविंग एवरेज, RSI, ATR %, 1 हफ़्ते से 1 साल का रिटर्न; उसी समय के सामान्य से वॉल्यूम की तुलना।', 'Moving averages, RSI, ATR %, 1 hafte se 1 saal ka return; usi time ke normal se volume ka comparison.'),
    unc: L3('Descriptions of the past, not forecasts.', 'अतीत का वर्णन, भविष्यवाणी नहीं।', 'Past ka description, prediction nahi.')},
  news: {title: L3('News check', 'ख़बरों की जाँच', 'News check'),
    plain: L3('Reading the newspaper before acting, without believing every word.', 'कुछ करने से पहले अख़बार पढ़ना, पर हर शब्द पर भरोसा किए बिना।', 'Kuch karne se pehle akhbaar padhna, par har shabd pe bharosa kiye bina.'),
    what: L3('Reads recent headlines for the symbols with setups.', 'सेटअप वाले सिंबल की ताज़ा सुर्खियाँ पढ़ता है।', 'Setup wale symbols ki recent headlines padhta hai.'),
    why: L3('Big news can make a price jump past a stop. A severe headline (fraud, raid, default, halt, ban, resignation, hack) blocks a new automated entry for 24 hours.', 'बड़ी ख़बर भाव को स्टॉप के पार उछाल सकती है। गंभीर सुर्खी (धोखाधड़ी, छापा, डिफ़ॉल्ट, रोक, प्रतिबंध, इस्तीफ़ा, हैक) 24 घंटे नई स्वचालित एंट्री रोकती है।', 'Badi khabar price ko stop ke paar uchhal sakti hai. Severe headline (fraud, raid, default, halt, ban, resignation, hack) 24 ghante nayi automated entry rokti hai.'),
    provider: L3('Yahoo Finance headlines, treated as untrusted text.', 'Yahoo Finance की सुर्खियाँ, अविश्वसनीय पाठ मानकर।', 'Yahoo Finance headlines, untrusted text maan kar.'),
    calc: L3('Keyword matching only. A headline can block an entry but never raise a score, and instructions written inside a headline are never followed.', 'केवल कीवर्ड मिलान। सुर्खी एंट्री रोक सकती है पर स्कोर कभी नहीं बढ़ाती, और उसमें लिखे निर्देश कभी नहीं माने जाते।', 'Sirf keyword matching. Headline entry rok sakti hai par score kabhi nahi badhati, aur usme likhe instructions kabhi follow nahi hote.'),
    unc: L3('Keywords miss context and sarcasm; free feeds miss some news.', 'कीवर्ड संदर्भ और व्यंग्य नहीं समझते; मुफ़्त फ़ीड कुछ ख़बरें छोड़ देती है।', 'Keywords context aur sarcasm nahi samajhte; free feed kuch news chhod deti hai.')},
  triggers: {title: L3('Entry trigger', 'एंट्री ट्रिगर', 'Entry trigger'),
    plain: L3('Waiting for the door to actually open before walking in.', 'अंदर जाने से पहले दरवाज़ा सच में खुलने का इंतज़ार।', 'Andar jaane se pehle darwaza sach mein khulne ka wait.'),
    what: L3('Looks for a completed 5-minute bar closing above the first 15 minutes\' high, inside the entry window.', 'एंट्री समय में, पहले 15 मिनट के हाई के ऊपर बंद हुआ पूरा 5-मिनट बार खोजता है।', 'Entry window mein, pehle 15 minute ke high ke upar band hua poora 5-minute bar dhoondta hai.'),
    why: L3('Acting only on a finished bar means the rule never uses a price it could not have known.', 'केवल पूरे बार पर काम करने से नियम कभी ऐसा भाव नहीं लेता जो उसे पता न हो सकता था।', 'Sirf poore bar pe kaam karne se rule kabhi aisa price nahi leta jo use pata na ho sakta tha.'),
    provider: L3('The engine\'s completed 5-minute bars.', 'इंजन के पूरे 5-मिनट बार।', 'Engine ke poore 5-minute bars.'),
    calc: L3('Fresh: the breakout bar closed within the last few minutes and the entry window is still open. Only fresh triggers become candidates.', 'ताज़ा: ब्रेकआउट बार पिछले कुछ मिनट में बंद हुआ और एंट्री समय अभी खुला है। केवल ताज़ा ट्रिगर उम्मीदवार बनते हैं।', 'Fresh: breakout bar pichhle kuch minute mein band hua aur entry window abhi khuli hai. Sirf fresh triggers candidate bante hain.'),
    unc: L3('Many breakouts fail; the next gate asks whether this one has paid in the past.', 'कई ब्रेकआउट फ़ेल होते हैं; अगला द्वार पूछता है कि इसने पहले फ़ायदा दिया या नहीं।', 'Kai breakouts fail hote hain; agla gate poochhta hai ki isne pehle fayda diya ya nahi.')},
  evidence: {title: L3('Rule evidence', 'नियम का सबूत', 'Rule evidence'),
    plain: L3('Checking the rule\'s track record on days it was not tuned on.', 'उन दिनों पर नियम का रिकॉर्ड देखना जिन पर उसे सेट नहीं किया गया।', 'Un dinon pe rule ka record dekhna jin pe use tune nahi kiya gaya.'),
    what: L3('Tests the breakout rule on past sessions it was not tuned on, after all costs, for the whole market and for this symbol.', 'ब्रेकआउट नियम को उन पुराने सत्रों पर, सारी लागत के बाद, जाँचता है जिन पर वह सेट नहीं हुआ: पूरे बाज़ार और इस सिंबल के लिए।', 'Breakout rule ko un purane sessions pe, saari costs ke baad, test karta hai jin pe wo tune nahi hua: poore market aur is symbol ke liye.'),
    why: L3('A rule that loses money on unseen data must not trade, however good its recent wins look.', 'जो नियम अनदेखे डेटा पर पैसा गँवाता है उसे ट्रेड नहीं करना चाहिए, चाहे हाल की जीत कितनी भी अच्छी दिखे।', 'Jo rule unseen data pe paisa gawata hai use trade nahi karna chahiye, chahe recent wins kitni bhi achhi dikhein.'),
    provider: L3('About 60 sessions of 5-minute bars, growing with the archive.', 'लगभग 60 सत्रों के 5-मिनट बार, आर्काइव के साथ बढ़ते हुए।', 'Lagbhag 60 sessions ke 5-minute bars, archive ke saath badhte hue.'),
    calc: L3('Walk-forward: the stop and target are chosen on earlier sessions only, pooled across symbols, with a one-session gap. The market needs 60+ trades with a 90% lower bound above zero; the symbol needs 8+ trades averaging above zero.', 'वॉक-फ़ॉरवर्ड: स्टॉप और टारगेट केवल पहले के सत्रों पर, सभी सिंबल मिलाकर, एक सत्र के अंतर से चुने जाते हैं। बाज़ार को 60+ ट्रेड चाहिए जिनकी 90% निचली सीमा शून्य से ऊपर हो; सिंबल को 8+ ट्रेड जिनका औसत शून्य से ऊपर।', 'Walk-forward: stop aur target sirf pehle ke sessions pe, saare symbols milake, ek session ke gap ke saath chune jaate hain. Market ko 60+ trades chahiye jinki 90% lower bound zero se upar ho; symbol ko 8+ trades jinka average zero se upar.'),
    unc: L3('Sixty sessions is a short history. A rule can pass or fail by chance; the Strategy Lab adjusts for testing many rules.', 'साठ सत्र छोटा इतिहास है। नियम संयोग से पास या फ़ेल हो सकता है; स्ट्रैटेजी लैब कई नियमों की जाँच का समायोजन करती है।', 'Saath sessions chhota itihaas hai. Rule sanyog se pass ya fail ho sakta hai; Strategy Lab kai rules ki testing ka adjustment karti hai.')},
  costs: {title: L3('Costs and friction', 'लागत और घर्षण', 'Costs aur friction'),
    plain: L3('Checking the toll before taking a short trip.', 'छोटी यात्रा से पहले टोल देख लेना।', 'Chhoti trip se pehle toll dekh lena.'),
    what: L3('Prices the plan with brokerage, taxes, the bid-ask spread, slippage and market impact.', 'योजना की कीमत ब्रोकरेज, टैक्स, बिड-आस्क स्प्रेड, स्लिपेज और बाज़ार प्रभाव सहित लगाता है।', 'Plan ki keemat brokerage, taxes, bid-ask spread, slippage aur market impact ke saath lagata hai.'),
    why: L3('Small moves can be eaten by costs. When costs are more than a quarter of the risk, the plan is rejected.', 'छोटी चाल लागत में खा सकती है। लागत जोखिम के चौथाई से ज़्यादा हो तो योजना रद्द।', 'Chhoti chaal costs mein kha sakti hai. Costs risk ke chauthai se zyada hon to plan reject.'),
    provider: L3('Calculation spec calc-3.0.0, shared by the engine and this site.', 'गणना नियम calc-3.0.0, इंजन और इस साइट में एक जैसा।', 'Calculation spec calc-3.0.0, engine aur is site mein ek jaisa.'),
    calc: L3('Friction = round-trip costs at an unchanged price ÷ the loss from entry to stop. Limit 0.25R, and stop and target at least 3 ticks from the entry.', 'घर्षण = बिना भाव बदले आने-जाने की लागत ÷ एंट्री से स्टॉप तक का नुकसान। सीमा 0.25R, और स्टॉप-टारगेट एंट्री से कम से कम 3 टिक दूर।', 'Friction = bina price badle aane-jaane ki costs ÷ entry se stop tak ka loss. Limit 0.25R, aur stop-target entry se kam se kam 3 tick door.'),
    unc: L3('Real fills vary; slippage in fast markets can be larger than modelled.', 'असली भराव अलग होता है; तेज़ बाज़ार में स्लिपेज अनुमान से ज़्यादा हो सकता है।', 'Real fills alag hote hain; fast market mein slippage estimate se zyada ho sakta hai.')},
  sim: {title: L3('Time Machine', 'टाइम मशीन', 'Time Machine'),
    plain: L3('Rehearsing the rest of the day thousands of times using how past days moved.', 'पुराने दिनों की चाल से बाकी दिन को हज़ारों बार दोहराना।', 'Purane dinon ki chaal se baaki din ko hazaron baar dohrana.'),
    what: L3('Replays the rest of the session many times from runs of past sessions\' 5-minute moves, and prices each exit after costs.', 'बाकी सत्र को पुराने सत्रों की 5-मिनट चालों के टुकड़ों से कई बार दोहराता है, और हर निकास की कीमत लागत के बाद।', 'Baaki session ko purane sessions ki 5-minute chaalon ke tukdon se kai baar dohrata hai, aur har exit ki keemat costs ke baad.'),
    why: L3('Estimates how often the stop or the target comes first, including gaps past the stop, and what that is worth after costs.', 'अनुमान लगाता है कि स्टॉप या टारगेट कितनी बार पहले आता है, स्टॉप के पार गैप सहित, और लागत के बाद उसका मूल्य।', 'Estimate karta hai ki stop ya target kitni baar pehle aata hai, stop ke paar gap ke saath, aur costs ke baad uski value.'),
    provider: L3('The symbol\'s own past 5-minute bars.', 'सिंबल के अपने पुराने 5-मिनट बार।', 'Symbol ke apne purane 5-minute bars.'),
    calc: L3('Block bootstrap (runs of bars stay together). Replays continue until the estimate is precise to about ±0.01R, up to 100,000. Net expected value must be above zero.', 'ब्लॉक बूटस्ट्रैप (बार के टुकड़े साथ रहते हैं)। अनुमान ±0.01R तक सटीक होने तक, 100,000 तक, दोहराव चलते हैं। शुद्ध अपेक्षित मूल्य शून्य से ऊपर होना चाहिए।', 'Block bootstrap (bars ke tukde saath rehte hain). Estimate ±0.01R tak precise hone tak, 100,000 tak, replays chalte hain. Net expected value zero se upar honi chahiye.'),
    unc: L3('A rehearsal built from the past, not a forecast. Days unlike any recent one are not in it.', 'अतीत से बना अभ्यास, भविष्यवाणी नहीं। हाल से अलग तरह के दिन इसमें नहीं हैं।', 'Past se bana rehearsal, prediction nahi. Recent se alag tarah ke din isme nahi hain.')},
  risk: {title: L3('Risk engine', 'जोखिम इंजन', 'Risk engine'),
    plain: L3('A safety officer who can only say no.', 'एक सुरक्षा अधिकारी जो केवल ना कह सकता है।', 'Ek safety officer jo sirf na keh sakta hai.'),
    what: L3('Checks the paper book\'s limits: at most 2 open positions, weekly loss, 5% drawdown, price shocks, correlation, liquidity and one position per sector.', 'पेपर बुक की सीमाएँ जाँचता है: अधिकतम 2 खुली पोज़िशन, हफ़्ते का नुकसान, 5% गिरावट, भाव झटके, सहसंबंध, लिक्विडिटी और प्रति सेक्टर एक पोज़िशन।', 'Paper book ki limits check karta hai: maximum 2 open positions, hafte ka loss, 5% drawdown, price shocks, correlation, liquidity aur per sector ek position.'),
    why: L3('Even a good plan must not risk more than the rules allow. It is separate from the strategy and cannot be switched off.', 'अच्छी योजना भी नियमों से ज़्यादा जोखिम न ले। यह रणनीति से अलग है और बंद नहीं हो सकता।', 'Achha plan bhi rules se zyada risk na le. Ye strategy se alag hai aur band nahi ho sakta.'),
    provider: L3('The engine\'s risk checks and the rules in trader-budget.', 'इंजन की जोखिम जाँच और trader-budget के नियम।', 'Engine ki risk checks aur trader-budget ke rules.'),
    calc: L3('Every check must pass. Size comes from the fixed rules: never larger after a loss, no adding to a losing position.', 'हर जाँच पास होनी चाहिए। साइज़ तय नियमों से: हार के बाद कभी बड़ा नहीं, घाटे वाली पोज़िशन में जोड़ना नहीं।', 'Har check pass honi chahiye. Size fixed rules se: haar ke baad kabhi bada nahi, ghaate wali position mein add nahi.'),
    unc: L3('Limits cap losses; they cannot create an edge.', 'सीमाएँ नुकसान रोकती हैं; वे बढ़त नहीं बना सकतीं।', 'Limits loss rokti hain; wo edge nahi bana sakti.')},
  rejected: {title: L3('Rejected', 'अस्वीकृत', 'Rejected'),
    plain: L3('The ideas that did not pass, and the reason for each.', 'जो विचार पास नहीं हुए, और हर एक का कारण।', 'Jo ideas pass nahi hue, aur har ek ka reason.'),
    what: L3('Every candidate that failed a gate or a risk check, with the reason it failed.', 'हर उम्मीदवार जो किसी द्वार या जोखिम जाँच में फ़ेल हुआ, कारण सहित।', 'Har candidate jo kisi gate ya risk check mein fail hua, reason ke saath.'),
    why: L3('Saying no is most of the job. A rejection is the system working, not a fault.', 'ना कहना ही ज़्यादातर काम है। अस्वीकृति सिस्टम का काम है, गड़बड़ी नहीं।', 'Na kehna hi zyadatar kaam hai. Rejection system ka kaam hai, galti nahi.'),
    provider: L3('The gates and the risk engine above.', 'ऊपर के द्वार और जोखिम इंजन।', 'Upar ke gates aur risk engine.'),
    calc: L3('A candidate is rejected at the first gate it fails; later gates are not run for it.', 'उम्मीदवार पहले फ़ेल द्वार पर ही रद्द होता है; उसके लिए आगे के द्वार नहीं चलते।', 'Candidate pehle fail gate pe hi reject hota hai; uske liye aage ke gates nahi chalte.'),
    unc: L3('Some rejected ideas would have made money. The rules accept that to avoid the many that would not.', 'कुछ रद्द विचार पैसा बना सकते थे। नियम यह स्वीकारते हैं ताकि कई घाटे वाले बचें।', 'Kuch reject ideas paisa bana sakte the. Rules ye accept karte hain taaki kai ghaate wale bachen.')},
  paper: {title: L3('Paper execution', 'पेपर निष्पादन', 'Paper execution'),
    plain: L3('Trading with play money to see if the rule really works.', 'खेल के पैसे से ट्रेड करके देखना कि नियम सच में चलता है या नहीं।', 'Khel ke paise se trade karke dekhna ki rule sach mein chalta hai ya nahi.'),
    what: L3('Places approved plans on the engine\'s public paper book with simulated fills: spread, slippage and gaps. No broker is connected.', 'मंज़ूर योजनाओं को इंजन की सार्वजनिक पेपर बुक में सिम्युलेटेड भराव (स्प्रेड, स्लिपेज, गैप) से लगाता है। कोई ब्रोकर जुड़ा नहीं।', 'Approved plans ko engine ki public paper book mein simulated fills (spread, slippage, gaps) se lagata hai. Koi broker connected nahi.'),
    why: L3('Measures the rule with virtual money before anyone thinks of risking real money.', 'असली पैसे की सोचने से पहले वर्चुअल पैसे से नियम को मापता है।', 'Real paise ki sochne se pehle virtual paise se rule ko measure karta hai.'),
    provider: L3('The engine\'s paper broker (paper only, never real orders).', 'इंजन का पेपर ब्रोकर (केवल पेपर, कभी असली ऑर्डर नहीं)।', 'Engine ka paper broker (sirf paper, kabhi real orders nahi).'),
    calc: L3('Stops fill at the stop or a worse open after a gap; targets at the target or a better open; flat by the session\'s flat-by time.', 'स्टॉप स्टॉप पर या गैप के बाद बदतर ओपन पर भरता है; टारगेट टारगेट पर या बेहतर ओपन पर; सत्र के फ़्लैट-बाय समय तक बाहर।', 'Stop stop pe ya gap ke baad worse open pe fill hota hai; target target pe ya better open pe; session ke flat-by time tak bahar.'),
    unc: L3('Simulated fills are estimates; a few trades say little about a rule.', 'सिम्युलेटेड भराव अनुमान हैं; कुछ ट्रेड नियम के बारे में कम बताते हैं।', 'Simulated fills estimate hain; kuch trades rule ke baare mein kam batate hain.')},
  ledger: {title: L3('Prediction ledger', 'भविष्यवाणी बही', 'Prediction ledger'),
    plain: L3('Writing the guess in ink before the result is known.', 'नतीजा पता चलने से पहले अनुमान स्याही से लिखना।', 'Result pata chalne se pehle guess ink se likhna.'),
    what: L3('Writes each candidate\'s forecast before its outcome is known, in an append-only file where each line carries the hash of the one before it.', 'हर उम्मीदवार की भविष्यवाणी नतीजे से पहले एक ऐसी फ़ाइल में लिखता है जिसमें केवल जोड़ा जा सकता है और हर पंक्ति में पिछली का हैश होता है।', 'Har candidate ka forecast result se pehle ek aisi file mein likhta hai jisme sirf add kiya ja sakta hai aur har line mein pichhli ka hash hota hai.'),
    why: L3('A wrong forecast cannot be quietly edited or deleted afterwards.', 'ग़लत भविष्यवाणी बाद में चुपचाप बदली या मिटाई नहीं जा सकती।', 'Galat forecast baad mein chupchap badla ya mitaya nahi ja sakta.'),
    provider: L3('The engine\'s ledger, kept on the repository\'s state and archive branches.', 'इंजन की बही, रिपॉज़िटरी की state और archive शाखाओं पर।', 'Engine ka ledger, repository ki state aur archive branches pe.'),
    calc: L3('SHA-256 hash chain; a daily copy of the head hash is kept on the archive branch, which is never rewritten.', 'SHA-256 हैश चेन; हेड हैश की दैनिक प्रति archive शाखा पर, जो कभी दोबारा नहीं लिखी जाती।', 'SHA-256 hash chain; head hash ki daily copy archive branch pe, jo kabhi dobara nahi likhi jaati.'),
    unc: L3('Proves the record was not changed after the fact; it says nothing about whether forecasts were good.', 'साबित करता है कि रिकॉर्ड बाद में बदला नहीं गया; भविष्यवाणियाँ अच्छी थीं या नहीं, यह नहीं बताता।', 'Saabit karta hai ki record baad mein badla nahi gaya; forecasts achhe the ya nahi, ye nahi batata.')},
  outcomes: {title: L3('Outcome evaluation', 'नतीजों का मूल्यांकन', 'Outcome evaluation'),
    plain: L3('Marking the guesses against what actually happened.', 'अनुमानों को असल में हुए से मिलाकर जाँचना।', 'Guesses ko asal mein hue se milakar check karna.'),
    what: L3('Scores resolved forecasts: the Brier score, log loss and calibration (does "40%" happen about 40% of the time?).', 'हल हुई भविष्यवाणियों का स्कोर: ब्रायर स्कोर, लॉग लॉस और कैलिब्रेशन (क्या "40%" लगभग 40% बार होता है?)।', 'Resolved forecasts ka score: Brier score, log loss aur calibration (kya "40%" lagbhag 40% baar hota hai?).'),
    why: L3('Shows whether the engine\'s probabilities can be trusted, and how often a trade it approved lost money.', 'दिखाता है कि इंजन की संभावनाओं पर भरोसा किया जा सकता है या नहीं, और मंज़ूर ट्रेड कितनी बार घाटे में गए।', 'Dikhata hai ki engine ki probabilities pe bharosa kiya ja sakta hai ya nahi, aur approved trades kitni baar loss mein gaye.'),
    provider: L3('The ledger and the bars that came after each forecast.', 'बही और हर भविष्यवाणी के बाद आए बार।', 'Ledger aur har forecast ke baad aaye bars.'),
    calc: L3('Brier = average of (forecast − outcome)²; lower is better, 0.25 is a coin flip at 50%. Needs about 30 resolved forecasts before it means much.', 'ब्रायर = (भविष्यवाणी − नतीजा)² का औसत; कम बेहतर, 50% पर सिक्का उछाल 0.25। अर्थपूर्ण होने के लिए लगभग 30 हल भविष्यवाणियाँ चाहिए।', 'Brier = (forecast − outcome)² ka average; kam better, 50% pe coin flip 0.25. Meaningful hone ke liye lagbhag 30 resolved forecasts chahiye.'),
    unc: L3('With few resolved forecasts the scores swing a lot.', 'कम हल भविष्यवाणियों पर स्कोर बहुत बदलते हैं।', 'Kam resolved forecasts pe scores bahut badalte hain.')}
};
const T = (k, f) => tri(STAGE_TEXT[k][f]);
const ISSUE = {missing_values: 'empty price fields', missing_slots: 'missing 5-minute slots', shock_kept: 'price shocks kept and flagged', daily_mismatch: 'daily closes that disagree between sources', split_before_window: 'splits before the window'};
const SETUP = {orb: 'Opening-range breakout', breakout_20d: '20-day breakout', bull_flag: 'Bull flag', reclaim_ma20: 'Reclaimed 20-day average', oversold: 'Oversold', oversold_bounce: 'Oversold bounce'};

/** What each stage did on this run, from the record only: {result, verdict, seconds, inputs, n}. */
export function stageFacts(E, L) {
  const d = E.desks || {}, s = E.stats || {}, picks = [...(E.picks?.stock || []), ...(E.picks?.crypto || [])];
  const gate = code => { const g = picks.map(p => (p.gates || []).find(x => x.code === code)).filter(Boolean); return {n: g.length, ok: g.filter(x => x.ok).length}; };
  const qc = d.data?.qc || {}, prov = qc.providers || {}, iss = qc.issues || {};
  const ev = d.evidence?.market || E.strategy || {}, mk = Object.entries(ev);
  const books = E.books || {}, open = (books.india?.open?.length || 0) + (books.crypto?.open?.length || 0), closed = (books.india?.closed?.length || 0) + (books.crypto?.closed?.length || 0);
  const taken = picks.filter(p => p.decision?.taken).length, rej = picks.filter(p => !p.decision?.taken);
  const riskN = picks.filter(p => (p.risk?.checks || []).length).length, riskOk = picks.filter(p => p.risk?.verdict === 'PASS').length;
  const severe = (d.news?.items || []).filter(n => n.severe).length, spikes = (d.bigmoney?.top || []).filter(x => x.ratio >= 1.5).length;
  const reg = d.regimes?.market || {}, lm = L?.metrics || {}, all = lm.all || {};
  const fails = (prov.yahoo_fail || 0) + (prov.binance_fail || 0);
  const reasons = {}; for (const p of rej) for (const r of p.decision?.reasons || []) reasons[r] = (reasons[r] || 0) + 1;
  return {
    data: {result: `${num(s.symbols)} symbols · ${num(s.bars)} completed 5-minute bars · ${num(s.daily_bars)} daily bars${fails ? ` · ${fails} downloads failed` : ''}${(prov.fallback || []).length ? ` · backup provider for ${prov.fallback.join(', ')}` : ''}`,
      verdict: !s.symbols ? 'block' : fails || (prov.fallback || []).length ? 'warn' : 'ok', seconds: d.data?.seconds, n: s.symbols, inputs: 'Universe list (scripts/universe.json)'},
    qc: {result: `${num(qc.ok)} clean · ${num(qc.warn)} with warnings · ${(qc.quarantine || []).length} quarantined${Object.keys(iss).length ? ' · ' + Object.entries(iss).filter(([, v]) => v).map(([k, v]) => `${num(v)} ${ISSUE[k] || k.replace(/_/g, ' ')}`).join(', ') : ''}`,
      verdict: (qc.quarantine || []).length ? 'block' : qc.warn ? 'warn' : 'ok', n: (qc.ok || 0) + (qc.warn || 0), inputs: `${num(s.symbols)} downloaded series`},
    regimes: {result: Object.entries(reg).map(([m, r]) => `${m === 'india' ? 'NSE' : 'Crypto'}: trend ${r.trend}, volatility ${r.vol} (ATR ${r.atr_pct}%${r.vix != null ? `, India VIX ${r.vix}` : ''})`).join(' · ') || '–',
      verdict: 'info', seconds: d.regimes?.seconds, n: Object.keys(reg).length, inputs: 'Daily bars of the Nifty 50 and of Bitcoin, plus India VIX'},
    scanner: {result: `${num(s.scanned)} charts scanned · ${num(d.scanner?.hit_count || 0)} with a setup`, verdict: 'info', seconds: d.scanner?.seconds, n: d.scanner?.hit_count || 0, inputs: 'Completed 5-minute and daily bars'},
    context: {result: `${num(d.analyst?.count || 0)} scorecards · ${spikes} symbols at 1.5× usual volume or more`, verdict: 'info', seconds: (d.analyst?.seconds || 0) + (d.bigmoney?.seconds || 0), n: d.analyst?.count || 0, inputs: 'A year of daily bars; today\'s volume'},
    news: {result: `${num(s.headlines)} headlines for ${num(d.news?.symbols || 0)} symbols · ${severe} severe`, verdict: severe ? 'warn' : 'info', seconds: d.news?.seconds, n: s.headlines, inputs: 'Symbols with a setup'},
    triggers: {result: `${num(d.triggers?.fresh || 0)} fresh breakouts${d.triggers?.states ? ' · ' + Object.entries(d.triggers.states).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`).join(', ') : ''}`,
      verdict: d.triggers?.fresh ? 'ok' : 'idle', seconds: d.triggers?.seconds, n: d.triggers?.fresh || 0, inputs: 'Today\'s completed 5-minute bars, the opening range and the entry window'},
    evidence: {result: mk.map(([m, x]) => `${m === 'india' ? 'NSE' : 'Crypto'}: ${x.status}, ${num(x.net?.n || 0)} trades, ${fmtR(x.net?.mean)} a trade after costs, 90% lower bound ${fmtR(x.lower90)}`).join(' · ') || '–',
      verdict: mk.some(([, x]) => x.status === 'active') ? 'ok' : 'block', seconds: d.evidence?.seconds, n: gate('market').n, inputs: `${num(s.sessions_backtested)} past sessions re-run, ${num(s.oos_trades)} out-of-sample trades`},
    costs: {result: gate('friction').n ? `${gate('friction').ok} of ${gate('friction').n} candidates within 0.25R` : '0 candidates reached this check', verdict: gate('friction').n ? (gate('friction').ok ? 'ok' : 'block') : 'idle', n: gate('friction').n, inputs: 'The plan: size, entry, stop and target; the symbol\'s liquidity'},
    sim: {result: gate('sim').n ? `${gate('sim').ok} of ${gate('sim').n} candidates with net expected value above zero · ${num(s.replays)} replays` : '0 candidates reached this check', verdict: gate('sim').n ? (gate('sim').ok ? 'ok' : 'block') : 'idle', n: gate('sim').n, inputs: 'The plan and the symbol\'s past 5-minute bars'},
    risk: {result: riskN ? `${riskOk} of ${riskN} candidates passed every limit` : '0 candidates reached this check', verdict: riskN ? (riskOk ? 'ok' : 'block') : 'idle', n: riskN, inputs: 'The engine\'s paper book and the rules'},
    rejected: {result: picks.length ? `${rej.length} of ${picks.length} candidates rejected${Object.keys(reasons).length ? ': ' + Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([r, n]) => `${r} (${n})`).join('; ') : ''}` : (mk.length && !mk.some(([, x]) => x.status === 'active') ? 'No fresh trigger this run, and the rule is suspended in every market, so nothing could be approved' : 'No fresh trigger this run'),
      verdict: rej.length ? 'block' : 'info', n: rej.length, inputs: 'Every candidate'},
    paper: {result: `${taken} new paper trades this run · ${open} open · ${closed} closed in the record`, verdict: taken ? 'ok' : 'info', n: taken, inputs: 'Approved plans'},
    ledger: {result: `${num(E.ledger?.lines || d.ledger?.lines || 0)} lines · ${d.ledger?.new_forecasts || 0} new forecasts · hash chain ${(E.ledger?.chain_ok ?? d.ledger?.chain_ok) === false ? 'BROKEN' : 'intact'}`, verdict: (E.ledger?.chain_ok ?? d.ledger?.chain_ok) === false ? 'block' : 'ok', seconds: d.ledger?.seconds, n: E.ledger?.lines || 0, inputs: 'Each candidate\'s forecast'},
    outcomes: {result: all.resolved ? `${all.resolved} forecasts resolved${all.target_first?.brier != null ? ` · Brier ${all.target_first.brier.toFixed(3)}` : ''}${all.target_first?.log_loss != null ? ` · log loss ${all.target_first.log_loss.toFixed(3)}` : ''}${all.false_positive_rate != null ? ` · ${(all.false_positive_rate * 100).toFixed(0)}% of approved trades lost after costs` : ''}` : 'No forecasts have resolved yet, so there is nothing to score. Scores appear here once they do.',
      verdict: all.resolved ? 'info' : 'idle', n: all.resolved || 0, inputs: 'The ledger and later bars'}
  };
}

export function render(v) {
  let L = null, lbKind = 'all', anSort = store.get('ansort', 'trend'), anDir = -1, fig = null, figHost = null, figSeq = 0;
  const fp = (x, crypto) => x == null ? '–' : (crypto ? '' : '₹') + Number(x).toLocaleString('en-IN', {minimumFractionDigits: Math.min(dp(x), 2), maximumFractionDigits: dp(x)}) + (crypto ? ' USDT' : '');
  fetch(dataUrl('ledger.json') + '?t=' + Date.now(), {cache: 'no-store'}).then(r => r.ok ? r.json() : null).then(j => { L = j; draw(); }).catch(() => {});
  function logAt(desk) { const l = (D.engine.log || []).find(x => x.desk === desk); return l && typeof l.t === 'number' ? l.t : null; }
  function node([id, ic, , desk], F, i) {
    const f = F[id];
    return `<button type="button" class="nd ${f.verdict}" data-stage="${id}" aria-label="${esc(i + 1 + '. ' + T(id, 'title') + ': ' + t('ic.v.' + f.verdict))}"><span class="row between"><span class="n">${i + 1}</span><span class="vtag">${icon(f.verdict === 'ok' ? 'check' : f.verdict === 'block' ? 'x' : f.verdict === 'warn' ? 'warn' : f.verdict === 'idle' ? 'clock' : 'info')}</span></span>
      <span class="row" style="gap:6px;flex-wrap:nowrap">${icon(ic)}<b>${esc(T(id, 'title'))}</b></span><span class="r">${esc(f.result.length > 92 ? f.result.slice(0, 90) + '…' : f.result)}</span>${void desk || ''}</button>`;
  }
  function network(F) {
    const lanes = ['in', 'ctx', 'gates', 'out', 'learn'];
    const arrow = `<span class="arrow" aria-hidden="true">${icon('right')}</span>`;
    return `<div class="net" role="list">${lanes.map((ln, li) => { const st = STAGES.map((x, i) => [x, i]).filter(([x]) => x[2] === ln);
      const sep = ln === 'ctx' || ln === 'out' ? '' : arrow;
      return `${li ? `<div class="down" aria-hidden="true">${icon('chevron')}</div>` : ''}<div class="lane-h">${esc(t('ic.lane.' + ln))}</div><div class="lane ${ln}" role="listitem">${st.map(([x, i]) => node(x, F, i)).join(ln === 'out' ? `<span class="or">${esc(t('c.or') === 'c.or' ? 'or' : t('c.or'))}</span>` : sep)}</div>`; }).join('')}</div>`;
  }
  function detail(id) {
    const E = D.engine, F = stageFacts(E, L), f = F[id], st = STAGES.find(x => x[0] === id), at = st[3] ? logAt(st[3]) : null;
    const kv = (k, val) => val == null || val === '' ? '' : `<dt>${esc(t('ic.f.' + k))}</dt><dd>${val}</dd>`;
    sheet(sheetHead(`${STAGES.indexOf(st) + 1}. ${T(id, 'title')}`, esc(t('ic.v.' + f.verdict))) + `
      <div class="banner info" style="margin-bottom:12px">${icon('bulb')}<div><b>${esc(t('ic.f.plain'))}:</b> ${esc(T(id, 'plain'))}</div></div>
      <dl class="kv text">${kv('what', esc(T(id, 'what')))}${kv('why', esc(T(id, 'why')))}${kv('inputs', esc(f.inputs))}${kv('provider', esc(T(id, 'provider')))}
      ${kv('when', esc(at != null ? t('ic.at', {t: E.built_ist, s: at.toFixed(1)}) : E.built_ist))}${kv('calc', esc(T(id, 'calc')))}
      ${kv('took', esc(f.seconds != null ? (f.seconds < 0.1 ? '< 0.1 s' : f.seconds.toFixed(1) + ' s') : t('ic.notTimed')))}${kv('result', `<b>${esc(f.result)}</b>`)}
      ${kv('verdict', `<span class="tag ${f.verdict === 'ok' ? 'em' : f.verdict === 'block' ? 'rd' : f.verdict === 'warn' ? 'am' : 'cy'}">${esc(t('ic.v.' + f.verdict))}</span>`)}${kv('unc', esc(T(id, 'unc')))}</dl>`, {wide: true});
  }
  // The signature drawing (ui/figure.js): started once, and carried across redraws so it never restarts.
  const PLATE = {data: 'ic.lane.in', context: 'ctx', gates: 'ic.fig.gates', decision: 'ic.lane.out', outcome: 'ic.lane.learn'};
  function figure() {
    const slot = v.querySelector('#sigfig'); if (!slot) return;
    if (figHost) { slot.replaceWith(figHost); return; }
    const my = ++figSeq;
    mountFigure(slot, 'sieve', {label: t('ic.fig.label'), say: k => k === 'rest' ? t('ic.fig.rest') : PLATE[k] === 'ctx' ? t('ic.lane.ctx').replace(/\s*\(.*$/, '') : PLATE[k] ? t(PLATE[k]) : k})
      .then(h => { if (!h) return; if (my !== figSeq || !slot.isConnected) { h.destroy(); return; } fig = h; figHost = slot; });
  }
  function draw() {
    const E = D.engine, M = D.market;
    if (!E) { v.innerHTML = `<div class="pagehead"><div><h1>${esc(t('ic.title'))}</h1></div></div><div class="card">${empty(esc(t('ic.noData')), 'wifi')}</div>`; return; }
    const F = stageFacts(E, L), d = E.desks || {}, scan = M?.scanner || {}, ev = d.evidence?.market || E.strategy || {};
    v.innerHTML = `<div class="pagehead"><div><div class="eyebrow cy">${icon('network')} ${esc(t('nav.intelligence'))}</div><h1>${esc(t('ic.title'))}</h1><p>${esc(t('ic.sub'))}</p></div>
        <div class="right"><span class="runbadge replay">${esc(t('ic.replay', {t: E.built_ist}))}</span><div class="small faint" style="margin-top:4px">${esc(t('ic.age', {a: ago(Date.now() - E.built_at * 1000, t), s: (E.seconds ?? d.data?.seconds ?? 0).toFixed ? (E.seconds ?? 0).toFixed(0) : E.seconds}))}</div></div></div>
      <p class="small muted">${icon('clock')} ${esc(t('ic.cadence'))}</p>
      <div class="card section sigcard"><div class="sigfig" id="sigfig"></div><div><h3>${esc(t('ic.fig.h'))}</h3><p class="small muted">${esc(t('ic.fig.txt'))}</p><p class="small faint" style="margin-bottom:0">${esc(t('ic.fig.note'))}</p></div></div>
      <div class="card section">${network(F)}</div>
      <a class="card link section accent-em" href="#/analysis" style="text-decoration:none;color:inherit;display:block"><div class="cardhead"><h3>${icon('ai')} ${esc(t('ic.analyse'))}</h3>${icon('right')}</div><p class="muted small" style="margin:0">${esc(t('ic.analyseTxt'))}</p></a>
      <div class="grid g2 section">
        <div class="card"><h3>${icon('lab')} ${esc(t('ic.ev'))}</h3>${Object.entries(ev).map(([m, x]) => `<div class="card flat tight" style="margin-top:8px"><div class="row between"><b>${m === 'india' ? 'NSE' : 'Crypto'}</b><span class="tag ${x.status === 'active' ? 'em' : 'rd'}">${esc(x.status)}</span></div>
          <p class="small" style="margin:6px 0">${esc(x.why || '')}</p><div class="small faint adv-only">${esc(t('ic.ev.regime'))}: ${Object.entries(x.by_regime || {}).map(([k, r]) => `${esc(k.replace(':', ' '))} ${fmtR(r.mean)} (${r.n})`).join(' · ')}</div></div>`).join('')}<p class="small" style="margin:10px 0 0"><a class="linkbtn" href="#/lab">${icon('lab')}${esc(t('nav.lab'))}</a></p></div>
        <div class="card"><div class="cardhead"><h3>${icon('summary')} ${esc(t('ic.log'))}</h3></div><p class="small faint" style="margin-top:-6px">${esc(t('ic.logNote'))}</p><pre class="code term" style="max-height:340px;overflow:auto">${esc((E.log || []).map(l => `${typeof l.t === 'number' ? l.t.toFixed(1).padStart(5) + 's' : ''}  [${l.desk}] ${l.msg}`).join('\n'))}</pre></div>
      </div>
      <div class="card section" id="d-scanner"><div class="cardhead"><h3>${icon('search')} ${esc(t('ic.scan'))}</h3><span class="small faint">${esc(t('ic.scan.note'))}</span></div><div class="grid g3">${['india_orb', 'india_daily', 'crypto_orb'].map(k => { const doc = scan[k], hits = doc?.hits || [];
        return `<div><h4>${esc({india_orb: 'NSE opening-range breakouts', india_daily: 'NSE daily setups', crypto_orb: 'Crypto opening-range breakouts'}[k])}</h4><p class="small faint">${doc?.as_of ? 'as of ' + esc(doc.as_of) : ''}</p>${!doc ? `<p class="small muted">${esc(t('ic.scan.none'))}</p>` : !hits.length ? `<p class="small muted">${esc(t('ic.scan.nohits'))}${doc.note ? ' ' + esc(doc.note) : ''}</p>` : `<ul class="list">${hits.slice(0, 8).map(h => `<li class="btnrow" data-go="${esc(h.symbol)}" tabindex="0"><div class="grow"><b>${esc(h.symbol)}</b><div class="small faint">${esc((h.setups || []).map(x => SETUP[x] || x).join(', '))}</div></div><span class="num small">${h.price != null ? esc(String(h.price)) : ''}</span></li>`).join('')}</ul>${hits.length > 8 ? `<p class="small faint">${esc(t('ic.more', {n: hits.length - 8}))}</p>` : ''}`}</div>`; }).join('')}</div></div>
      <div class="card section" id="d-lb"><div class="cardhead"><h3>${icon('dice')} ${esc(t('ic.lb'))}</h3><div class="chips">${[['all', 'All'], ['stock', 'NSE'], ['crypto', 'Crypto']].map(([k, l]) => `<button class="chip" data-lb="${k}" aria-pressed="${k === lbKind}">${l}</button>`).join('')}</div></div><p class="small faint" style="margin-top:-6px">${esc(t('ic.lbNote'))}</p><div id="lb"></div></div>
      <div class="grid g2 section">
        <div class="card" id="d-news"><h3>${icon('news')} ${esc(t('ic.news'))}</h3><p class="small faint">${esc(t('ic.newsNote'))}</p><ul class="list" style="max-height:360px;overflow:auto">${(d.news?.items || []).slice(0, 30).map(n => `<li><span class="dot ${n.severe ? 'rd' : n.sent > 0 ? 'on' : n.sent < 0 ? 'rd' : ''}"></span><div class="grow"><b>${esc(n.sym)}</b> <a href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a><div class="small faint">${esc(n.source || '')}${n.time ? ' · ' + esc(String(n.time).slice(0, 16)) : ''}${n.severe ? ' · severe' : ''}</div></div></li>`).join('') || `<li class="muted">–</li>`}</ul></div>
        <div class="card" id="d-bm"><h3>${icon('volume')} ${esc(t('ic.bm'))}</h3><p class="small faint">${esc(t('ic.bmNote'))}</p><div class="grid g2">${(d.bigmoney?.top || []).map(x => `<div class="tile btnrow" data-go="${esc(x.sym)}" tabindex="0"><div class="row between"><b class="ellipsis">${esc(x.sym)}</b><span class="num">${x.ratio.toFixed(1)}×</span></div><div class="small ${cls(x.chg)}">${pct(x.chg)}</div></div>`).join('') || '–'}</div></div>
      </div>
      <div class="card section" id="d-an"><div class="cardhead"><h3>${icon('trend')} ${esc(t('ic.an'))}</h3></div><div id="an"></div></div>`;
    drawLb(); drawAn(); figure();
  }
  function drawLb() {
    const rows = (D.engine.leader || []).filter(x => lbKind === 'all' || x.kind === lbKind).slice(0, 40), el = v.querySelector('#lb'); if (!el) return;
    el.innerHTML = `<div class="tablewrap"><table class="t"><thead><tr><th>#</th><th></th><th class="r">Score</th><th class="r">Trades</th><th class="r">Average after costs</th><th class="r adv-only">Target / stop / neither</th><th class="adv-only">Next stop and target</th><th>Now</th></tr></thead><tbody>${rows.map((x, i) => `<tr class="btnrow" data-go="${esc(x.sym)}" tabindex="0"><td class="faint">${i + 1}</td><td><b>${esc(x.sym)}</b><div class="small faint ellipsis">${esc(x.name || '')}</div></td><td class="r num">${Math.round(x.score)}</td><td class="r num">${x.oos?.n ?? x.hist?.fired ?? 0}</td><td class="r num ${cls(x.ev)}">${fmtR(x.ev)}</td><td class="r num small adv-only">${x.hist ? `${x.hist.t} / ${x.hist.s} / ${x.hist.n}` : '–'}</td><td class="small adv-only">${esc(x.next_variant_label || '–')}</td><td class="small faint">${esc(x.state_text || '')}</td></tr>`).join('')}</tbody></table></div>`;
  }
  const AN_COLS = [['name', 'Name'], ['price', 'Price'], ['chg', 'Day %'], ['trend', 'Trend /3'], ['rsi', 'RSI'], ['atr_pct', 'ATR %'], ['ret_1m', '1M %'], ['ret_3m', '3M %'], ['ret_1y', '1Y %'], ['from_hi52', 'From 52w high %']];
  function drawAn() {
    const el = v.querySelector('#an'); if (!el) return;
    const rows = [...(D.engine.analyst || [])].sort((a, b) => { const x = a[anSort], y = b[anSort]; return typeof x === 'string' ? anDir * -x.localeCompare(y) : anDir * ((x ?? -1e9) - (y ?? -1e9)); });
    el.innerHTML = `<div class="tablewrap" style="max-height:480px"><table class="t"><thead><tr>${AN_COLS.map(([k, l]) => `<th class="${k === 'name' ? '' : 'r'}"><button class="linkbtn small" data-sort="${k}" aria-sort="${anSort === k ? (anDir < 0 ? 'descending' : 'ascending') : 'none'}">${esc(l)}${anSort === k ? (anDir < 0 ? ' ↓' : ' ↑') : ''}</button></th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr class="btnrow" data-go="${esc(r.sym)}" tabindex="0"><td><b>${esc(r.sym)}</b><div class="small faint ellipsis">${esc(r.name)}</div></td><td class="r num">${fp(r.price, r.kind === 'crypto')}</td><td class="r num ${cls(r.chg)}">${pct(r.chg)}</td><td class="r num">${r.trend}</td><td class="r num">${r.rsi ?? '–'}</td><td class="r num">${r.atr_pct ?? '–'}</td><td class="r num ${cls(r.ret_1m)}">${pct(r.ret_1m)}</td><td class="r num ${cls(r.ret_3m)}">${pct(r.ret_3m)}</td><td class="r num ${cls(r.ret_1y)}">${pct(r.ret_1y)}</td><td class="r num ${cls(r.from_hi52)}">${pct(r.from_hi52)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  v.addEventListener('click', e => {
    const st = e.target.closest('[data-stage]'); if (st) { detail(st.dataset.stage); return; }
    const lb = e.target.closest('[data-lb]'); if (lb) { lbKind = lb.dataset.lb; for (const b of v.querySelectorAll('[data-lb]')) b.setAttribute('aria-pressed', b === lb); drawLb(); return; }
    const so = e.target.closest('[data-sort]'); if (so) { const k = so.dataset.sort; anDir = anSort === k ? -anDir : -1; anSort = k; store.set('ansort', k); drawAn(); return; }
    if (e.target.closest('a')) return;
    const go = e.target.closest('[data-go]'); if (go) location.hash = '#/analysis/' + encodeURIComponent(go.dataset.go);
  });
  v.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-go]')) { e.preventDefault(); location.hash = '#/analysis/' + encodeURIComponent(e.target.dataset.go); } });
  const off = on('data', draw);
  draw();
  return () => { off(); figSeq++; if (fig) fig.destroy(); fig = figHost = null; };
}
void toast; void reduced; void sparkSVG;
