// Paper trading: your own practice accounts (Indian stocks in ₹, crypto in USDT, a fictional demo
// market). Orders are simulated against real prices with spreads, slippage, costs, gaps and
// partial fills. No broker is connected and no real order can be sent from here.
import {t, add} from '../core/i18n.js';
import {settings, setSettings, on} from '../core/store.js';
import {D, quote, findSym, feed, DEMO} from '../core/data.js';
import {fmtIST, fmtUTC, NSE} from '../core/clock.js';
import {esc, num, pct, round, ago, download, csv, cls, dp, clamp, hm, floorTo, qtyFmt} from '../core/util.js';
import {icon} from '../ui/icons.js';
import {seg, onSeg, info, empty, toast, sheet, sheetHead, confirmBox, animateNumbers} from '../ui/dom.js';
import {Area} from '../ui/charts.js';
import {bindLive, fmtPx, fmtMoney, quoteLabel, quoteDot, marketOf, symBadge, CUR_OF, pickSymbol, marketName} from '../ui/common.js';
import * as PC from '../core/paperctl.js';
import {sizePosition, fillCosts} from '../core/fin.js';

add({
  'tr.title': ['Paper trading', 'पेपर ट्रेडिंग', 'Paper trading'],
  'tr.sub': ['Practise with virtual money on real prices. Every order shows its costs before you place it.', 'असली भावों पर नकली पैसे से अभ्यास करें। हर ऑर्डर लगाने से पहले उसकी लागत दिखती है।', 'Real prices pe virtual paise se practice karo. Har order lagane se pehle uski cost dikhti hai.'],
  'tr.acc.india': ['India · ₹', 'भारत · ₹', 'India · ₹'], 'tr.acc.crypto': ['Crypto · USDT', 'क्रिप्टो · USDT', 'Crypto · USDT'], 'tr.acc.demo': ['Demo · Ð', 'डेमो · Ð', 'Demo · Ð'],
  'tr.paperOnly': ['Paper money only. No broker is connected and no real order can be sent from Tradomania.', 'सिर्फ़ नकली पैसा। कोई ब्रोकर जुड़ा नहीं है और Tradomania से कोई असली ऑर्डर नहीं भेजा जा सकता।', 'Sirf paper money. Koi broker connected nahi hai aur Tradomania se koi real order nahi bheja ja sakta.'],
  'tr.cloud': ['Saved to your account on the server. Its open orders are checked there every minute at the server\'s own prices, even when this page is closed.', 'सर्वर पर आपके खाते में सुरक्षित। इसके खुले ऑर्डर वहाँ सर्वर की अपनी कीमतों पर हर मिनट जाँचे जाते हैं, तब भी जब यह पेज बंद हो।', 'Server pe aapke account mein saved. Iske open orders wahan server ke apne prices pe har minute check hote hain, tab bhi jab yeh page band ho.'],
  'tr.guest': ['Saved in this browser. Your open orders are checked while a Tradomania page is open; when you come back, the recorded 5-minute bars since your last visit are replayed to settle them.', 'इसी ब्राउज़र में सुरक्षित। आपके खुले ऑर्डर तभी जाँचे जाते हैं जब Tradomania पेज खुला हो; लौटने पर पिछली विज़िट के बाद के 5-मिनट बार दोहराकर उनका हिसाब होता है।', 'Isi browser mein saved. Aapke open orders tabhi check hote hain jab Tradomania page khula ho; wapas aane pe last visit ke baad ke 5-minute bars replay karke settle hote hain.'],
  'tr.india.note': ['NSE prices here are delayed snapshots from the engine (about every 5 minutes while the market is open). There is no free live bid/ask, so a buy pays the last price plus an estimated spread and slippage.', 'यहाँ NSE भाव इंजन के देरी वाले स्नैपशॉट हैं (बाज़ार खुला होने पर लगभग हर 5 मिनट)। मुफ़्त लाइव बिड/आस्क नहीं है, इसलिए ख़रीद पर आख़िरी भाव के साथ अनुमानित स्प्रेड और स्लिपेज जुड़ता है।', 'Yahan NSE prices engine ke delayed snapshots hain (market open ho to lagbhag har 5 minute). Free live bid/ask nahi hai, isliye buy pe last price plus estimated spread aur slippage lagta hai.'],
  'tr.crypto.note': ['Crypto prices are live from Binance\'s public feed, quoted in USDT (a dollar-pegged token). Buys fill at the best ask, sells at the best bid.', 'क्रिप्टो भाव Binance के सार्वजनिक फ़ीड से लाइव हैं, USDT (डॉलर से जुड़ा टोकन) में। ख़रीद सबसे अच्छे आस्क पर, बिक्री सबसे अच्छे बिड पर।', 'Crypto prices Binance ke public feed se live hain, USDT (dollar-pegged token) mein. Buy best ask pe, sell best bid pe.'],
  'tr.demo.note': ['Demo market: fictional companies with simulated prices, for learning the buttons. Nothing here reflects any real market.', 'डेमो मार्केट: नक़ली भावों वाली काल्पनिक कंपनियाँ, बटन सीखने के लिए। यहाँ कुछ भी असली बाज़ार नहीं दिखाता।', 'Demo market: simulated prices wali fictional companies, buttons seekhne ke liye. Yahan kuch bhi real market nahi dikhata.'],
  'tr.equity': ['Account value', 'खाते का मूल्य', 'Account value'], 'tr.cash': ['Cash', 'नक़द', 'Cash'], 'tr.invested': ['In positions', 'पोज़िशन में', 'Positions mein'], 'tr.reserved': ['Held for orders', 'ऑर्डर के लिए रोका', 'Orders ke liye roka'],
  'tr.unreal': ['Unrealised P&L', 'अप्राप्त लाभ/हानि', 'Unrealised P&L'], 'tr.real': ['Realised P&L', 'प्राप्त लाभ/हानि', 'Realised P&L'], 'tr.today': ['Today', 'आज', 'Aaj'], 'tr.sinceStart': ['Since start', 'शुरुआत से', 'Start se'],
  'tr.curve': ['Account value over time', 'समय के साथ खाते का मूल्य', 'Time ke saath account value'], 'tr.curveEmpty': ['The curve starts after your first order.', 'पहले ऑर्डर के बाद रेखा शुरू होगी।', 'Pehle order ke baad curve shuru hogi.'],
  'tr.positions': ['Your positions', 'आपकी पोज़िशन', 'Aapki positions'], 'tr.noPos': ['No positions yet. Pick something in the order ticket to practise a first buy.', 'अभी कोई पोज़िशन नहीं। पहली ख़रीद के अभ्यास के लिए ऑर्डर टिकट में कुछ चुनें।', 'Abhi koi position nahi. Pehli buy ki practice ke liye order ticket mein kuch chuno.'],
  'tr.orders': ['Open orders', 'खुले ऑर्डर', 'Open orders'], 'tr.noOrders': ['No open orders.', 'कोई खुला ऑर्डर नहीं।', 'Koi open order nahi.'],
  'tr.history': ['History', 'इतिहास', 'History'], 'tr.h.trades': ['Trades', 'ट्रेड', 'Trades'], 'tr.h.orders': ['Orders', 'ऑर्डर', 'Orders'], 'tr.h.fills': ['Fills', 'भराव', 'Fills'], 'tr.h.resets': ['Resets', 'रीसेट', 'Resets'],
  'tr.noHist': ['Nothing here yet.', 'अभी कुछ नहीं।', 'Abhi kuch nahi.'], 'tr.csv': ['Download CSV', 'CSV डाउनलोड', 'CSV download'], 'tr.reset': ['Reset account', 'खाता रीसेट', 'Account reset'],
  'tr.ticket': ['Order ticket', 'ऑर्डर टिकट', 'Order ticket'], 'tr.choose': ['Choose', 'चुनें', 'Chuno'], 'tr.buy': ['Buy', 'ख़रीदें', 'Buy'], 'tr.sell': ['Sell', 'बेचें', 'Sell'],
  'tr.market': ['Market', 'मार्केट', 'Market'], 'tr.limit': ['Limit', 'लिमिट', 'Limit'], 'tr.qty': ['Quantity', 'मात्रा', 'Quantity'], 'tr.limitPx': ['Limit price', 'लिमिट भाव', 'Limit price'],
  'tr.sl': ['Stop-loss (optional)', 'स्टॉप-लॉस (वैकल्पिक)', 'Stop-loss (optional)'], 'tr.tp': ['Target (optional)', 'टारगेट (वैकल्पिक)', 'Target (optional)'],
  'tr.product': ['Product', 'प्रोडक्ट', 'Product'], 'tr.intraday': ['Intraday', 'इंट्राडे', 'Intraday'], 'tr.delivery': ['Delivery', 'डिलीवरी', 'Delivery'],
  'tr.intradayNote': ['Intraday positions are closed automatically at 3:20 PM IST, like most brokers do.', 'इंट्राडे पोज़िशन 3:20 PM IST पर अपने आप बंद होती हैं, जैसा ज़्यादातर ब्रोकर करते हैं।', 'Intraday positions 3:20 PM IST pe apne aap band hoti hain, jaise zyadatar brokers karte hain.'],
  'tr.tif': ['Valid', 'वैधता', 'Valid'], 'tr.gtc': ['Until cancelled', 'रद्द होने तक', 'Cancel hone tak'], 'tr.day': ['24 hours', '24 घंटे', '24 ghante'],
  'tr.sizeRisk': ['Size by risk', 'जोखिम से साइज़', 'Risk se size'], 'tr.sizeRiskNote': ['Uses your stop-loss and your max loss per trade ({m}).', 'आपका स्टॉप-लॉस और प्रति ट्रेड अधिकतम नुकसान ({m}) इस्तेमाल करता है।', 'Aapka stop-loss aur max loss per trade ({m}) use karta hai.'],
  'tr.needStop': ['Enter a stop-loss first.', 'पहले स्टॉप-लॉस डालें।', 'Pehle stop-loss daalo.'], 'tr.all': ['All', 'सब', 'Sab'],
  'tr.review': ['Review order', 'ऑर्डर देखें', 'Order review karo'], 'tr.place': ['Place paper order', 'पेपर ऑर्डर लगाएँ', 'Paper order lagao'],
  'tr.fromPlan': ['Filled in from your analysis of {s}. Check every number before you place it.', '{s} के आपके विश्लेषण से भरा गया। लगाने से पहले हर अंक जाँचें।', '{s} ke aapke analysis se bhara. Lagane se pehle har number check karo.'],
  'tr.waitFor': ['The analysis said: wait for a 5-minute close above {p}. Consider a limit order or wait.', 'विश्लेषण ने कहा: {p} के ऊपर 5-मिनट क्लोज़ का इंतज़ार करें। लिमिट ऑर्डर या इंतज़ार पर विचार करें।', 'Analysis ne kaha: {p} ke upar 5-minute close ka wait karo. Limit order ya wait socho.'],
  'tr.pv.title': ['Before you place it', 'लगाने से पहले', 'Lagane se pehle'], 'tr.pv.px': ['Estimated price', 'अनुमानित भाव', 'Estimated price'], 'tr.pv.ref': ['Reference', 'संदर्भ', 'Reference'],
  'tr.youGet': ['You receive', 'आपको मिलेंगे', 'Aapko milenge'], 'tr.sellPl': ['Result after all costs', 'सभी लागतों के बाद नतीजा', 'Saari costs ke baad result'],
  'tr.pv.value': ['Order value', 'ऑर्डर मूल्य', 'Order value'], 'tr.pv.costs': ['Costs', 'लागत', 'Costs'], 'tr.pv.total': ['Total', 'कुल', 'Total'], 'tr.pv.cashAfter': ['Cash after', 'बाद में नक़द', 'Baad mein cash'],
  'tr.pv.loss': ['Loss if the stop fills at the stop', 'स्टॉप पर भरने पर नुकसान', 'Stop pe fill hone pe loss'], 'tr.pv.gain': ['Gain if the target fills', 'टारगेट भरने पर फ़ायदा', 'Target fill hone pe gain'], 'tr.pv.rr': ['Reward-to-risk', 'रिवॉर्ड-टू-रिस्क', 'Reward-to-risk'],
  'tr.pv.slip': ['about {p}% estimated spread and slippage included', 'लगभग {p}% अनुमानित स्प्रेड और स्लिपेज शामिल', 'lagbhag {p}% estimated spread aur slippage shamil'], 'tr.pv.walk': ['bigger than the best price\'s size: part fills at worse prices', 'सबसे अच्छे भाव की मात्रा से बड़ा: कुछ हिस्सा ख़राब भाव पर', 'best price ki quantity se bada: kuch hissa kharab price pe'],
  'tr.pv.limitNote': ['A limit order fills only at {p} or better. The cash is held while it waits.', 'लिमिट ऑर्डर सिर्फ़ {p} या बेहतर पर भरता है। इंतज़ार में नक़द रोका जाता है।', 'Limit order sirf {p} ya better pe fill hota hai. Wait mein cash roka jaata hai.'],
  'tr.pv.gapNote': ['A stop is an order, not a promise: after a gap it fills at the next price, which can be worse.', 'स्टॉप एक ऑर्डर है, वादा नहीं: गैप के बाद यह अगले भाव पर भरता है, जो ख़राब हो सकता है।', 'Stop ek order hai, promise nahi: gap ke baad ye agle price pe fill hota hai, jo kharab ho sakta hai.'],
  'tr.cost.brokerage': ['Brokerage', 'ब्रोकरेज', 'Brokerage'], 'tr.cost.stt': ['STT', 'STT', 'STT'], 'tr.cost.exchange': ['Exchange charges', 'एक्सचेंज शुल्क', 'Exchange charges'], 'tr.cost.sebi': ['SEBI fee', 'SEBI शुल्क', 'SEBI fee'],
  'tr.cost.stamp': ['Stamp duty', 'स्टांप ड्यूटी', 'Stamp duty'], 'tr.cost.gst': ['GST', 'GST', 'GST'], 'tr.cost.dp': ['DP charge', 'DP शुल्क', 'DP charge'], 'tr.cost.fee': ['Trading fee', 'ट्रेडिंग शुल्क', 'Trading fee'],
  'tr.costsEst': ['Costs are estimates for a typical discount broker (checked {d}). Your broker\'s may differ.', 'लागत एक आम डिस्काउंट ब्रोकर का अनुमान है ({d} को जाँचा)। आपके ब्रोकर की अलग हो सकती है।', 'Costs ek typical discount broker ka estimate hai ({d} ko check kiya). Aapke broker ki alag ho sakti hai.'],
  'tr.placed': ['Order placed', 'ऑर्डर लगा', 'Order laga'], 'tr.queued': ['Limit order placed. It waits until the price reaches {p}.', 'लिमिट ऑर्डर लगा। भाव {p} तक पहुँचने तक इंतज़ार करेगा।', 'Limit order laga. Price {p} tak pahunchne tak wait karega.'],
  'tr.dupAsk': ['You placed the same order a few seconds ago. Place it again?', 'आपने कुछ सेकंड पहले यही ऑर्डर लगाया था। फिर से लगाएँ?', 'Aapne kuch second pehle yahi order lagaya tha. Phir se lagayein?'],
  'tr.sellPart': ['Sell some or all', 'कुछ या सब बेचें', 'Kuch ya sab becho'], 'tr.protect': ['Stop and target', 'स्टॉप और टारगेट', 'Stop aur target'], 'tr.journal': ['Journal', 'जर्नल', 'Journal'],
  'tr.avg': ['Average price', 'औसत भाव', 'Average price'], 'tr.now': ['Now', 'अभी', 'Abhi'], 'tr.value': ['Value', 'मूल्य', 'Value'], 'tr.legs': ['Stop {s} · Target {g}', 'स्टॉप {s} · टारगेट {g}', 'Stop {s} · Target {g}'],
  'tr.noLegs': ['No stop-loss set', 'कोई स्टॉप-लॉस नहीं', 'Koi stop-loss nahi'], 'tr.cancel': ['Cancel', 'रद्द करें', 'Cancel'], 'tr.modify': ['Change', 'बदलें', 'Badlo'],
  'tr.o.buy': ['Buy', 'ख़रीद', 'Buy'], 'tr.o.sell': ['Sell', 'बिक्री', 'Sell'], 'tr.o.stop': ['Stop-loss', 'स्टॉप-लॉस', 'Stop-loss'], 'tr.o.tp': ['Target', 'टारगेट', 'Target'],
  'tr.o.expires': ['expires {t}', '{t} पर ख़त्म', '{t} pe expire'], 'tr.o.filled': ['{f} of {q} filled', '{q} में से {f} भरे', '{q} mein se {f} fill'],
  'tr.st.open': ['Waiting', 'इंतज़ार', 'Wait'], 'tr.st.partial': ['Part filled', 'आंशिक भरा', 'Partial'], 'tr.st.filled': ['Filled', 'भरा', 'Filled'], 'tr.st.cancelled': ['Cancelled', 'रद्द', 'Cancelled'], 'tr.st.rejected': ['Rejected', 'अस्वीकृत', 'Rejected'], 'tr.st.expired': ['Expired', 'समाप्त', 'Expired'],
  'tr.closedNet': ['Net after costs', 'लागत के बाद शुद्ध', 'Costs ke baad net'], 'tr.held': ['Held', 'होल्ड', 'Held'], 'tr.r': ['R multiple', 'R गुणक', 'R multiple'],
  'tr.resetTitle': ['Start this account again?', 'यह खाता फिर से शुरू करें?', 'Ye account phir se shuru karein?'],
  'tr.resetBody': ['Open positions and orders are removed and the cash goes back to the amount you choose. Closed trades stay in your history, marked as before the reset.', 'खुली पोज़िशन और ऑर्डर हट जाएँगे और नक़द आपकी चुनी राशि पर लौटेगा। बंद ट्रेड इतिहास में रहेंगे, रीसेट से पहले के रूप में।', 'Open positions aur orders hat jayenge aur cash aapki chuni amount pe wapas aayega. Closed trades history mein rahenge, reset se pehle wale mark hokar.'],
  'tr.capital': ['Starting virtual money', 'शुरुआती वर्चुअल पैसा', 'Starting virtual money'], 'tr.resetDone': ['Account reset to {v}', 'खाता {v} पर रीसेट', 'Account {v} pe reset'],
  'tr.notes': ['Notes', 'नोट्स', 'Notes'], 'tr.notesPh': ['Why did you take it? What did you learn?', 'यह क्यों लिया? क्या सीखा?', 'Ye kyun liya? Kya seekha?'], 'tr.tags': ['Tags', 'टैग', 'Tags'], 'tr.saved': ['Saved', 'सुरक्षित', 'Saved'],
  'tr.entry': ['Entry', 'एंट्री', 'Entry'], 'tr.exits': ['Exits', 'निकास', 'Exits'], 'tr.plan': ['Plan from your analysis', 'आपके विश्लेषण की योजना', 'Aapke analysis ka plan'], 'tr.archived': ['before a reset', 'रीसेट से पहले', 'reset se pehle'],
  'tr.why.limit': ['limit', 'लिमिट', 'limit'], 'tr.why.market': ['market', 'मार्केट', 'market'], 'tr.why.stop': ['stop-loss', 'स्टॉप-लॉस', 'stop-loss'],
  'tr.status.nseOpen': ['NSE open · square-off 3:20 PM · closes 3:30 PM IST', 'NSE खुला · स्क्वेयर-ऑफ़ 3:20 PM · बंद 3:30 PM IST', 'NSE open · square-off 3:20 PM · band 3:30 PM IST'],
  'tr.status.nseClosed': ['NSE closed · next session {t} IST. Market orders are off; limit orders wait for the next session.', 'NSE बंद · अगला सत्र {t} IST। मार्केट ऑर्डर बंद; लिमिट ऑर्डर अगले सत्र का इंतज़ार करेंगे।', 'NSE band · agla session {t} IST. Market orders band; limit orders next session ka wait karenge.'],
  'tr.status.crypto': ['Crypto trades 24/7 · feed: {f}', 'क्रिप्टो 24/7 · फ़ीड: {f}', 'Crypto 24/7 · feed: {f}'], 'tr.status.demo': ['Demo market · open all the time · fictional prices', 'डेमो मार्केट · हमेशा खुला · काल्पनिक भाव', 'Demo market · hamesha open · fictional prices'],
  'feed.live': ['live', 'लाइव', 'live'], 'feed.rest': ['live (backup)', 'लाइव (बैकअप)', 'live (backup)'], 'feed.connecting': ['connecting…', 'जुड़ रहा…', 'connect ho raha…'], 'feed.offline': ['offline', 'ऑफ़लाइन', 'offline'], 'feed.idle': ['not started', 'शुरू नहीं', 'shuru nahi'], 'feed.retrying': ['reconnecting…', 'फिर से जुड़ रहा…', 'reconnect ho raha…'],
  // errors and warnings, in plain words
  'pe.qty': ['Enter a quantity above zero.', 'शून्य से ज़्यादा मात्रा डालें।', 'Zero se zyada quantity daalo.'], 'pe.qtyDecimals': ['Crypto quantities can have up to 6 decimals.', 'क्रिप्टो मात्रा में 6 दशमलव तक हो सकते हैं।', 'Crypto quantity mein 6 decimal tak ho sakte hain.'],
  'pe.qtyWhole': ['NSE shares are bought in whole numbers.', 'NSE शेयर पूरी संख्या में ख़रीदे जाते हैं।', 'NSE shares poori sankhya mein kharide jaate hain.'], 'pe.limit': ['Enter a limit price above zero.', 'शून्य से ज़्यादा लिमिट भाव डालें।', 'Zero se zyada limit price daalo.'],
  'pe.closedMarket': ['The market is closed, so a market order cannot fill. Use a limit order to wait for the next session.', 'बाज़ार बंद है, इसलिए मार्केट ऑर्डर नहीं भरेगा। अगले सत्र के लिए लिमिट ऑर्डर लगाएँ।', 'Market band hai, isliye market order fill nahi hoga. Next session ke liye limit order lagao.'],
  'pe.noQuote': ['There is no price for this right now, so the order cannot be checked. Nothing is ever filled on a made-up price.', 'अभी इसका कोई भाव नहीं, इसलिए ऑर्डर जाँचा नहीं जा सकता। बनाए हुए भाव पर कभी कुछ नहीं भरता।', 'Abhi iska koi price nahi, isliye order check nahi ho sakta. Banaye hue price pe kabhi kuch fill nahi hota.'],
  'pe.cryptoNotLive': ['The live Binance price is not connected yet. Crypto orders need the live USDT price; the engine\'s snapshot is in USD and is not used for orders.', 'लाइव Binance भाव अभी नहीं जुड़ा। क्रिप्टो ऑर्डर के लिए लाइव USDT भाव चाहिए; इंजन का स्नैपशॉट USD में है और ऑर्डर में इस्तेमाल नहीं होता।', 'Live Binance price abhi connected nahi. Crypto orders ko live USDT price chahiye; engine ka snapshot USD mein hai aur orders mein use nahi hota.'],
  'pe.stale': ['The latest price is too old ({age}). Market orders need a fresh price: under 20 minutes for delayed NSE data, under 30 seconds for crypto. A limit order can wait for new prices.', 'ताज़ा भाव बहुत पुराना है ({age})। मार्केट ऑर्डर को ताज़ा भाव चाहिए: देरी वाले NSE डेटा के लिए 20 मिनट से कम, क्रिप्टो के लिए 30 सेकंड से कम। लिमिट ऑर्डर नए भाव का इंतज़ार कर सकता है।', 'Latest price bahut purana hai ({age}). Market order ko fresh price chahiye: delayed NSE ke liye 20 minute se kam, crypto ke liye 30 second se kam. Limit order naye price ka wait kar sakta hai.'],
  'pe.legQty': ['A stop-loss or target always covers what you hold, so its size follows your position.', 'स्टॉप-लॉस या टारगेट हमेशा आपकी होल्डिंग को कवर करता है, इसलिए उसका आकार पोज़िशन के साथ बदलता है।', 'Stop-loss ya target hamesha aapki holding cover karta hai, isliye uska size position ke saath badalta hai.'],
  'tr.o.legHold': ['On hold: your sell order covers this position', 'रुका हुआ: आपका सेल ऑर्डर यह पोज़िशन कवर करता है', 'Hold pe: aapka sell order ye position cover karta hai'],
  'pe.sellMoreThanHeld': ['You can only sell what you hold, less what open sell orders already cover.', 'आप सिर्फ़ उतना बेच सकते हैं जितना आपके पास है, खुले बिक्री ऑर्डर घटाकर।', 'Aap sirf utna bech sakte ho jitna aapke paas hai, open sell orders ghata ke.'],
  'pe.noPosition': ['You do not hold this. Practice here is long-only: buy first, then sell.', 'यह आपके पास नहीं है। यहाँ अभ्यास सिर्फ़ लॉन्ग है: पहले ख़रीदें, फिर बेचें।', 'Ye aapke paas nahi hai. Yahan practice sirf long hai: pehle buy, phir sell.'],
  'pe.duplicateKey': ['This exact order was already sent.', 'यह ऑर्डर पहले ही भेजा जा चुका है।', 'Ye order pehle hi bheja ja chuka hai.'], 'pe.duplicateRecent': ['The same order was placed a few seconds ago.', 'यही ऑर्डर कुछ सेकंड पहले लगा था।', 'Yahi order kuch second pehle laga tha.'],
  'pe.rateLimit': ['Too many orders in one minute. Wait a moment.', 'एक मिनट में बहुत ज़्यादा ऑर्डर। थोड़ा रुकें।', 'Ek minute mein bahut zyada orders. Thoda ruko.'], 'pe.cash': ['Not enough paper cash for this order including costs.', 'लागत सहित इस ऑर्डर के लिए पर्याप्त पेपर नक़द नहीं।', 'Costs ke saath is order ke liye kaafi paper cash nahi.'],
  'pe.minNotional': ['The smallest crypto order is 5 USDT.', 'सबसे छोटा क्रिप्टो ऑर्डर 5 USDT है।', 'Sabse chhota crypto order 5 USDT hai.'], 'pe.slAbove': ['The stop-loss must be below the buy price.', 'स्टॉप-लॉस ख़रीद भाव से नीचे होना चाहिए।', 'Stop-loss buy price se neeche hona chahiye.'],
  'pe.tpBelow': ['The target must be above the buy price.', 'टारगेट ख़रीद भाव से ऊपर होना चाहिए।', 'Target buy price se upar hona chahiye.'], 'pe.cashAtFill': ['Not enough cash when the order tried to fill.', 'ऑर्डर भरते समय पर्याप्त नक़द नहीं था।', 'Order fill hote waqt kaafi cash nahi tha.'],
  'pe.notOpen': ['That order is no longer open.', 'वह ऑर्डर अब खुला नहीं है।', 'Wo order ab open nahi hai.'], 'pe.trigger': ['Enter a valid stop price.', 'सही स्टॉप भाव डालें।', 'Sahi stop price daalo.'],
  'pe.storage': ['This browser could not save the change (storage full or blocked). Nothing was changed.', 'यह ब्राउज़र बदलाव सुरक्षित नहीं कर सका (स्टोरेज भरा या बंद)। कुछ नहीं बदला।', 'Ye browser change save nahi kar paya (storage full ya blocked). Kuch nahi badla.'],
  'pe.unfilled': ['The market order could not fill.', 'मार्केट ऑर्डर नहीं भर सका।', 'Market order fill nahi ho saka.'], 'pe.squareOffNoPrice': ['No fresh price for the square-off yet.', 'स्क्वेयर-ऑफ़ के लिए अभी ताज़ा भाव नहीं।', 'Square-off ke liye abhi fresh price nahi.'],
  'pw.queued': ['The market is closed: this limit order waits and is checked when the next session\'s prices arrive.', 'बाज़ार बंद है: यह लिमिट ऑर्डर इंतज़ार करेगा और अगले सत्र के भाव आने पर जाँचा जाएगा।', 'Market band hai: ye limit order wait karega aur next session ke prices aane pe check hoga.'],
  'pw.staleLimit': ['The latest price is old; this limit order will be checked against new prices as they arrive.', 'ताज़ा भाव पुराना है; यह लिमिट ऑर्डर नए भावों पर जाँचा जाएगा।', 'Latest price purana hai; ye limit order naye prices pe check hoga.'],
  'pw.bracketIgnoredOnSell': ['Stop-loss and target apply to buys only; they are ignored on a sell.', 'स्टॉप-लॉस और टारगेट सिर्फ़ ख़रीद पर लगते हैं; बिक्री पर अनदेखे।', 'Stop-loss aur target sirf buy pe lagte hain; sell pe ignore.'],
  'pw.noStop': ['No stop-loss: without one a position can lose far more than you planned.', 'कोई स्टॉप-लॉस नहीं: इसके बिना पोज़िशन योजना से कहीं ज़्यादा नुकसान कर सकती है।', 'Koi stop-loss nahi: iske bina position plan se kahin zyada loss kar sakti hai.'],
  // events
  'ev.fill.buy': ['Bought {q} {s} at {p}', '{s} के {q} {p} पर ख़रीदे', '{s} ke {q} {p} pe kharide'], 'ev.fill.sell': ['Sold {q} {s} at {p}', '{s} के {q} {p} पर बेचे', '{s} ke {q} {p} pe beche'],
  'ev.partial': [' (part of the order)', ' (ऑर्डर का हिस्सा)', ' (order ka hissa)'], 'ev.byStop': [': stop-loss hit', ': स्टॉप-लॉस लगा', ': stop-loss laga'], 'ev.byTarget': [': target reached', ': टारगेट पहुँचा', ': target pahuncha'],
  'ev.closed': ['{s} closed: {n} after costs', '{s} बंद: लागत के बाद {n}', '{s} band: costs ke baad {n}'], 'ev.expired': ['An order for {s} expired', '{s} का एक ऑर्डर समाप्त हुआ', '{s} ka ek order expire hua'],
  'ev.squareOff': ['{s} was squared off at 3:20 PM (intraday rule)', '{s} 3:20 PM पर स्क्वेयर-ऑफ़ (इंट्राडे नियम)', '{s} 3:20 PM pe square-off (intraday rule)'],
  'ev.squareOffPending': ['{s} must be squared off but there is no fresh price yet. It will close at the next price.', '{s} स्क्वेयर-ऑफ़ होना है पर अभी ताज़ा भाव नहीं। अगले भाव पर बंद होगा।', '{s} square-off hona hai par abhi fresh price nahi. Agle price pe band hoga.'],
  'ev.rejected': ['An order was rejected: {r}', 'एक ऑर्डर अस्वीकृत: {r}', 'Ek order reject hua: {r}'], 'ev.cancelled': ['Order cancelled', 'ऑर्डर रद्द', 'Order cancel'], 'ev.modified': ['Order changed', 'ऑर्डर बदला', 'Order badla'], 'ev.protected': ['Stop-loss and target set', 'स्टॉप-लॉस और टारगेट लगे', 'Stop-loss aur target set'],
  'ev.away': ['While you were away: ', 'आपकी ग़ैरमौजूदगी में: ', 'Aapke na hone pe: ']
});

const TAGS = ['followedPlan', 'brokeRule', 'fomo', 'earlyExit', 'lateEntry', 'news', 'breakout', 'learning'];
add({'tag.followedPlan': ['followed my plan', 'योजना मानी', 'plan follow kiya'], 'tag.brokeRule': ['broke a rule', 'नियम तोड़ा', 'rule toda'], 'tag.fomo': ['fear of missing out', 'छूट जाने का डर', 'FOMO'], 'tag.earlyExit': ['exited early', 'जल्दी निकला', 'jaldi nikla'],
  'tag.lateEntry': ['entered late', 'देर से घुसा', 'late entry'], 'tag.news': ['news-driven', 'ख़बर से', 'news se'], 'tag.breakout': ['breakout', 'ब्रेकआउट', 'breakout'], 'tag.learning': ['learning trade', 'सीखने वाला ट्रेड', 'seekhne wala trade']});
const CAPITAL = {india: [25000, 100000, 500000], crypto: [100, 1000, 10000], demo: [10000, 100000, 1000000]};
const DEFAULT_SYM = {india: () => D.engine?.picks?.stock?.[0]?.sym || D.market?.stocks?.[0]?.sym || 'RELIANCE', crypto: () => 'BTC', demo: () => 'DEMO-ALPHA'};
const units = m => m === 'crypto' ? t('c.coins') : m === 'demo' ? t('c.units') : t('c.shares');
const qd = m => m === 'crypto' ? 6 : 0;
const tz = m => m === 'india' ? 'IST' : 'UTC';
const fmtT = (ms, m, date = true) => ms ? (m === 'india' ? fmtIST(new Date(ms), {date}) + ' IST' : fmtUTC(new Date(ms), {date})) : '–';

export function render(v, [mArg, symArg]) {
  const s0 = settings();
  const OPEN = PC.MARKETS.filter(PC.tradable), noIndia = !PC.tradable('india');
  let market = OPEN.includes(mArg) ? mArg : (s0.homeMarket === 'crypto' || noIndia ? 'crypto' : 'india');
  let symFromUrl = symArg && !(noIndia && mArg === 'india') ? decodeURIComponent(symArg).toUpperCase() : null;
  if (symFromUrl) { const r = findSym(symFromUrl); if (r && !PC.tradable(marketOf(r))) symFromUrl = null; else if (r && marketOf(r) !== market) market = marketOf(r); }
  const T = {sym: null, side: 'buy', type: 'market', qty: '', limit: '', sl: '', tp: '', product: 'intraday', tif: 'gtc', key: PC.newKey(), plan: null, strategy: 'manual', fromPlan: null};
  // a ticket handed over from the Analysis page
  try {
    const h = JSON.parse(sessionStorage.getItem('t2:ticket') || 'null');
    if (h && (!symFromUrl || h.sym === symFromUrl)) {
      sessionStorage.removeItem('t2:ticket');
      Object.assign(T, {sym: h.sym, side: 'buy', type: h.type, qty: h.qty ? String(h.qty) : '', limit: h.type === 'limit' ? String(h.limit) : '', sl: String(h.sl ?? ''), tp: String(h.tp ?? ''), plan: h.plan, strategy: h.strategy || 'analysis', fromPlan: h});
      symFromUrl = h.sym;
    }
  } catch (e) { /* ignore a broken hand-over */ }
  T.sym = symFromUrl || T.sym;
  let curve = null, histTab = 'trades', offs = [], pvTimer = null, posTimer = null;
  const acc = () => PC.account(market);
  v.innerHTML = `<div class="pagehead"><div><h1>${esc(t('tr.title'))}</h1><p>${esc(t('tr.sub'))}</p></div>
      ${seg('acc', OPEN.map(m => [m, esc(t('tr.acc.' + m))]), market, 'full')}</div>
    <div id="banners" class="stack" style="gap:8px"></div>
    <div class="cols wide-left section">
      <div class="stack">
        <div class="card accent-em" id="wallet"></div>
        <div class="card"><div class="cardhead"><h3>${icon('trend')} ${esc(t('tr.curve'))}</h3><span class="small faint" id="curvetag"></span></div><div id="curve" class="chart h180"></div></div>
        <div class="card"><div class="cardhead"><h3>${icon('wallet')} ${esc(t('tr.positions'))}</h3><span class="tag" id="poscount"></span></div><div id="positions"></div></div>
        <div class="card"><div class="cardhead"><h3>${icon('clock')} ${esc(t('tr.orders'))}</h3><span class="tag" id="ordcount"></span></div><div id="orders"></div></div>
        <div class="card"><div class="cardhead"><h3>${icon('history')} ${esc(t('tr.history'))}</h3><div class="row"><button class="btn sm ghost" data-a="csv">${icon('dl')}${esc(t('tr.csv'))}</button><button class="btn sm ghost" data-a="reset">${icon('refresh')}${esc(t('tr.reset'))}</button></div></div>
          ${seg('ht', [['trades', t('tr.h.trades')], ['orders', t('tr.h.orders')], ['fills', t('tr.h.fills')], ['resets', t('tr.h.resets')]], histTab)}<div id="history" style="margin-top:12px"></div></div>
      </div>
      <div class="stack sticky"><div class="card ticket" id="ticket"></div></div>
    </div>`;
  const $ = s => v.querySelector(s);

  // ---------------------------------------------------------------- banners and status
  function statusLine() {
    const st = PC.statusOf(market);
    if (market === 'india') return st.open ? `<span class="dot on"></span>${esc(t('tr.status.nseOpen'))}` : `<span class="dot"></span>${esc(t('tr.status.nseClosed', {t: st.nextOpen ? fmtIST(st.nextOpen, {date: true}) : '–'}))}${st.phase === 'holiday' ? ' · ' + esc(st.holiday || '') : ''}`;
    if (market === 'crypto') { const live = feed.state === 'live' || feed.state === 'rest'; return `<span class="dot ${live ? 'cy' : feed.state === 'offline' ? 'rd' : 'am'}"></span>${esc(t('tr.status.crypto', {f: t('feed.' + (feed.state in {live: 1, rest: 1, connecting: 1, offline: 1, idle: 1} ? feed.state : 'retrying'))}))}`; }
    return `<span class="dot vi"></span>${esc(t('tr.status.demo'))}`;
  }
  function drawBanners() {
    const open = $('#banners details')?.open, india = `<div class="${mArg === 'india' ? 'banner warn' : ''}">${mArg === 'india' ? icon('info') : ''}<div><b>${esc(t('edu.h'))}</b><p class="small muted" style="margin:4px 0 0">${esc(t('edu.s'))}</p></div></div>`;
    $('#banners').innerHTML = `${noIndia && mArg === 'india' ? india : ''}<details class="strip" ${open ? 'open' : ''}><summary>${icon('lock')}<b>${esc(t('tr.paperOnly'))}</b><span class="small muted">${statusLine()}</span></summary>
      <div class="stripin"><p class="small muted">${esc(t('tr.' + market + '.note'))} ${esc(t(PC.isCloud(market) ? 'tr.cloud' : 'tr.guest'))}</p>${noIndia && mArg !== 'india' ? india : ''}</div></details>`;
  }

  // ---------------------------------------------------------------- wallet
  function drawWallet() {
    const a = acc(), mk = PC.marksFor(a), eq = PC.P_.equity(a, mk), un = PC.P_.unrealized(a, mk);
    const realised = a.trades.filter(x => x.status === 'closed').reduce((s, x) => s + x.net, 0);
    const day = PC.dayKey(market), d0 = a.dayStart[day] ?? (a.curve.find(c => PC.dayKey(market, new Date(c[0])) === day)?.[1]) ?? a.start;
    const today = eq - d0, since = eq - a.start, invested = Object.values(a.positions).reduce((s, p) => s + p.qty * (mk[p.sym] ?? p.avg), 0);
    const fmt = {india: 'inr2', crypto: 'usdt', demo: 'demo'}[market];
    $('#wallet').innerHTML = `<div class="cardhead"><h3>${icon('wallet')} ${esc(t('tr.equity'))}</h3><span class="tag">${esc(marketName(market))}</span></div>
      <div class="hero"><div class="big num" data-count="${eq}" data-key="eq-${market}" data-fmt="${fmt}">${fmtMoney(eq, market)}</div>
      <div class="row" style="gap:16px;margin-top:6px"><span class="num ${cls(today)}">${fmtMoney(today, market, {sign: true})} ${esc(t('tr.today'))}</span><span class="num ${cls(since)}">${fmtMoney(since, market, {sign: true})} (${pct(since / a.start * 100)}) ${esc(t('tr.sinceStart'))}</span></div></div>
      <div class="tiles" style="margin-top:14px">
        <div class="tile"><div class="small muted">${esc(t('tr.cash'))}</div><div class="v num">${fmtMoney(a.cash, market)}</div></div>
        <div class="tile"><div class="small muted">${esc(t('tr.invested'))}</div><div class="v num">${fmtMoney(invested, market)}</div></div>
        <div class="tile"><div class="small muted">${esc(t('tr.unreal'))} ${info('pnl')}</div><div class="v num ${cls(un)}">${fmtMoney(un, market, {sign: true})}</div></div>
        <div class="tile"><div class="small muted">${esc(t('tr.real'))}</div><div class="v num ${cls(realised)}">${fmtMoney(realised, market, {sign: true})}</div></div>
        ${a.reserved > 0 ? `<div class="tile"><div class="small muted">${esc(t('tr.reserved'))}</div><div class="v num">${fmtMoney(a.reserved, market)}</div></div>` : ''}
      </div>`;
    animateNumbers($('#wallet'));
  }
  function drawCurve() {
    const a = acc(), pts = a.curve.slice();
    const mk = PC.marksFor(a); pts.push([Date.now(), PC.P_.equity(a, mk)]);
    const box = $('#curve');
    if (pts.length < 3) { curve && curve.destroy(); curve = null; box.innerHTML = empty(esc(t('tr.curveEmpty')), 'trend'); $('#curvetag').textContent = ''; return; }
    const values = pts.map(p => p[1]), labels = [fmtT(pts[0][0], market), t('tr.now')];
    const opts = {values, base: a.start, color: values[values.length - 1] >= a.start ? 'em' : 'rd', labels, fmt: x => fmtMoney(x, market), tipLabel: i => fmtT(pts[i][0], market)};
    if (curve && box.querySelector('canvas')) curve.set(opts); else { box.innerHTML = ''; curve = new Area(box, opts); }
    $('#curvetag').textContent = `${pts.length} ${t('c.points') === 'c.points' ? 'points' : t('c.points')}`;
  }

  // ---------------------------------------------------------------- positions and orders
  function legsOf(a, sym) { const o = a.orders.filter(x => x.sym === sym && x.parent && (x.status === 'open' || x.status === 'partial')); return {stop: o.find(x => x.type === 'stop'), tp: o.find(x => x.type === 'limit')}; }
  let posSig = '';
  function drawPositions() {
    const a = acc(), mk = PC.marksFor(a), list = Object.values(a.positions);
    $('#poscount').textContent = list.length;
    if (!list.length) { posSig = ''; $('#positions').innerHTML = empty(esc(t('tr.noPos')), 'wallet'); return; }
    // when only prices moved, update the numbers in place: rebuilding the list every second would steal keyboard focus
    const sig = market + '#' + list.map(p => { const L = legsOf(a, p.sym); return [p.sym, p.qty, p.avg, p.product, L.stop?.trigger, L.tp?.limit].join(':'); }).join('|');
    if (sig === posSig) {
      for (const p of list) {
        const el = v.querySelector(`#positions li.pos[data-sym="${CSS.escape(p.sym)}"] .pnl`); if (!el) continue;
        const m = mk[p.sym] ?? p.avg, pl = p.qty * (m - p.avg);
        el.className = 'num pnl ' + cls(pl); el.innerHTML = `${fmtMoney(pl, market, {sign: true})} <span class="small">(${pct((m / p.avg - 1) * 100)})</span>`;
      }
      return;
    }
    posSig = sig;
    $('#positions').innerHTML = `<ul class="list">${list.map(p => {
      const m = mk[p.sym] ?? p.avg, pl = p.qty * (m - p.avg), plp = (m / p.avg - 1) * 100, L = legsOf(a, p.sym), row = findSym(p.sym) || {sym: p.sym, kind: market === 'crypto' ? 'crypto' : market === 'demo' ? 'demo' : 'stock'};
      const ql = quoteLabel(p.sym);
      return `<li class="pos" data-sym="${esc(p.sym)}">${symBadge(row)}<div class="grow"><div class="row between"><b>${esc(p.sym)}</b><span class="num pnl ${cls(pl)}">${fmtMoney(pl, market, {sign: true})} <span class="small">(${pct(plp)})</span></span></div>
        <div class="small muted num">${qtyFmt(p.qty, qd(market))} ${esc(units(market))} · ${esc(t('tr.avg'))} ${fmtPx(p.avg, market)} · ${esc(t('tr.now'))} <span data-px="${esc(p.sym)}">${fmtPx(m, market)}</span>${market === 'india' ? ' · ' + esc(t('tr.' + p.product)) : ''}</div>
        <div class="small faint" data-qlabel="${esc(p.sym)}">${quoteDot(ql.kind)}${esc(ql.text)}</div>
        <div class="small ${L.stop ? '' : 'warn'}" style="margin-top:2px">${L.stop || L.tp ? esc(t('tr.legs', {s: L.stop ? fmtPx(L.stop.trigger, market) : '–', g: L.tp ? fmtPx(L.tp.limit, market) : '–'})) : icon('warn') + ' ' + esc(t('tr.noLegs'))}</div>
        <div class="row" style="margin-top:8px;gap:6px"><button class="btn sm" data-a="sellpos" data-sym="${esc(p.sym)}">${esc(t('tr.sellPart'))}</button><button class="btn sm ghost" data-a="protect" data-sym="${esc(p.sym)}">${icon('shield')}${esc(t('tr.protect'))}</button>
          <button class="btn sm ghost" data-a="journalpos" data-sym="${esc(p.sym)}">${icon('pencil')}${esc(t('tr.journal'))}</button>${market !== 'demo' ? `<a class="btn sm ghost" href="#/analysis/${encodeURIComponent(p.sym)}">${icon('ai')}</a>` : ''}</div></div></li>`;
    }).join('')}</ul>`;
  }
  const orderKind = o => o.parent ? (o.type === 'stop' ? t('tr.o.stop') : t('tr.o.tp')) : `${t('tr.o.' + o.side)} · ${t(o.type === 'limit' ? 'tr.limit' : o.type === 'stop' ? 'tr.o.stop' : 'tr.market')}`;
  function drawOrders() {
    const a = acc(), list = a.orders.filter(o => o.status === 'open' || o.status === 'partial');
    $('#ordcount').textContent = list.length;
    if (!list.length) { $('#orders').innerHTML = empty(esc(t('tr.noOrders')), 'clock'); return; }
    $('#orders').innerHTML = `<ul class="list">${list.map(o => `<li><div class="grow"><div class="row between"><b>${esc(o.sym)}</b><span class="tag ${o.side === 'buy' ? 'em' : o.type === 'stop' ? 'rd' : 'cy'}">${esc(orderKind(o))}</span></div>
      <div class="small muted num">${qtyFmt(o.qty, qd(market))} ${esc(units(market))}${o.limit ? ' @ ' + fmtPx(o.limit, market) : ''}${o.trigger ? ' · ' + esc(t('tr.o.stop')) + ' ' + fmtPx(o.trigger, market) : ''}${o.sl ? ' · SL ' + fmtPx(o.sl, market) : ''}${o.tp ? ' · TP ' + fmtPx(o.tp, market) : ''}</div>
      <div class="small faint">${o.filled > 0 ? esc(t('tr.o.filled', {f: qtyFmt(o.filled, qd(market)), q: qtyFmt(o.qty, qd(market))})) + ' · ' : ''}${o.parent && !(o.qty - o.filled > 0) ? esc(t('tr.o.legHold')) : esc(t('tr.st.' + o.status))}${o.expires ? ' · ' + esc(t('tr.o.expires', {t: fmtT(o.expires, market)})) : ''}</div></div>
      <div class="row" style="gap:6px"><button class="btn sm ghost" data-a="modify" data-id="${esc(o.id)}">${esc(t('tr.modify'))}</button><button class="btn sm danger" data-a="cancel" data-id="${esc(o.id)}">${esc(t('tr.cancel'))}</button></div></li>`).join('')}</ul>`;
  }
  function drawHistory() {
    const a = acc(), box = $('#history');
    if (histTab === 'trades') {
      const rows = [...a.trades.filter(x => x.status === 'closed'), ...(a.archive || []).map(x => ({...x, _arch: true}))].sort((x, y) => y.closedAt - x.closedAt);
      box.innerHTML = rows.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>${esc(t('c.date') === 'c.date' ? 'Closed' : t('c.date'))}</th><th></th><th class="r">${esc(t('tr.entry'))}</th><th class="r">${esc(t('tr.exits'))}</th><th class="r">${esc(t('tr.pv.costs'))}</th><th class="r">${esc(t('tr.closedNet'))}</th><th class="r adv-only">R</th></tr></thead><tbody>${rows.map(x => `
        <tr class="btnrow" data-a="trade" data-id="${esc(x.id)}" tabindex="0"><td class="small">${esc(fmtT(x.closedAt, market))}${x._arch ? ` <span class="tag">${esc(t('tr.archived'))}</span>` : ''}</td><td><b>${esc(x.sym)}</b> <span class="small faint">${qtyFmt(x.bought, qd(market))}</span>${x.notes ? ' ' + icon('pencil') : ''}</td>
        <td class="r num">${fmtPx(x.entryAvg, market)}</td><td class="r num">${fmtPx(x.exitAvg, market)}</td><td class="r num">${fmtMoney(x.costs, market)}</td><td class="r num ${cls(x.net)}">${fmtMoney(x.net, market, {sign: true})}</td><td class="r num adv-only ${cls(x.R)}">${x.R != null ? (x.R >= 0 ? '+' : '−') + Math.abs(x.R).toFixed(2) : '–'}</td></tr>`).join('')}</tbody></table></div>` : empty(esc(t('tr.noHist')), 'history');
    } else if (histTab === 'orders') {
      const rows = a.orders.slice().reverse().slice(0, 200);
      box.innerHTML = rows.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Time</th><th>${esc(t('c.symbol') === 'c.symbol' ? 'Symbol' : t('c.symbol'))}</th><th>Type</th><th class="r">${esc(t('tr.qty'))}</th><th class="r">Price</th><th>Status</th></tr></thead><tbody>${rows.map(o => `
        <tr><td class="small">${esc(fmtT(o.created, market))}</td><td><b>${esc(o.sym)}</b></td><td class="small">${esc(orderKind(o))}</td><td class="r num">${qtyFmt(o.filled, qd(market))}/${qtyFmt(o.qty, qd(market))}</td><td class="r num">${o.avgPx ? fmtPx(o.avgPx, market) : o.limit ? fmtPx(o.limit, market) : o.trigger ? fmtPx(o.trigger, market) : '–'}</td><td class="small">${esc(t('tr.st.' + o.status))}${o.reason && o.reason !== 'user' ? ' · ' + esc(t('pe.' + o.reason) === 'pe.' + o.reason ? o.reason : t('pe.' + o.reason)) : ''}</td></tr>`).join('')}</tbody></table></div>` : empty(esc(t('tr.noHist')), 'history');
    } else if (histTab === 'fills') {
      const rows = a.fills.slice().reverse().slice(0, 300);
      box.innerHTML = rows.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>Time</th><th>${esc(t('c.symbol') === 'c.symbol' ? 'Symbol' : t('c.symbol'))}</th><th>Side</th><th class="r">${esc(t('tr.qty'))}</th><th class="r">Price</th><th class="r">${esc(t('tr.pv.costs'))}</th><th class="adv-only">Price source</th></tr></thead><tbody>${rows.map(f => `
        <tr><td class="small">${esc(fmtT(f.at, market))}</td><td><b>${esc(f.sym)}</b></td><td class="small ${f.side === 'buy' ? 'up' : 'dn'}">${esc(t('tr.o.' + f.side))}${f.why && f.why !== 'market' ? ' · ' + esc(t('tr.why.' + f.why) === 'tr.why.' + f.why ? f.why : t('tr.why.' + f.why)) : ''}</td><td class="r num">${qtyFmt(f.qty, qd(market))}</td><td class="r num">${fmtPx(f.px, market)}</td><td class="r num">${fmtMoney(f.costs.total, market)}</td><td class="small faint adv-only">${esc(f.src || '')}${f.bid ? ` · bid ${fmtPx(f.bid, market)} ask ${fmtPx(f.ask, market)}` : ''}</td></tr>`).join('')}</tbody></table></div>` : empty(esc(t('tr.noHist')), 'history');
    } else {
      const rows = (a.resets || []).slice().reverse();
      box.innerHTML = rows.length ? `<ul class="list">${rows.map(r => `<li><div class="grow"><b>${esc(fmtT(r.at, market))}</b><div class="small muted">${fmtMoney(r.from, market)} → ${fmtMoney(r.equity, market)} (${pct((r.equity / r.from - 1) * 100)}) · ${esc(t('tr.capital'))}: ${fmtMoney(r.to, market)}</div></div></li>`).join('')}</ul>` : empty(esc(t('tr.noHist')), 'history');
    }
  }

  // ---------------------------------------------------------------- the order ticket
  function drawTicket() {
    if (!T.sym || marketOf(findSym(T.sym)) !== market) T.sym = DEFAULT_SYM[market]();
    const row = findSym(T.sym) || {sym: T.sym, name: T.sym, kind: market === 'crypto' ? 'crypto' : 'demo'};
    const rules = PC.rulesFor(market), held = acc().positions[T.sym];
    if (market !== 'india') T.product = 'spot';
    else if (T.product === 'spot') T.product = 'intraday';
    $('#ticket').innerHTML = `<div class="cardhead"><h3>${icon('trade')} ${esc(t('tr.ticket'))}</h3><span class="tag em">${esc(t('c.paperTag'))}</span></div>
      ${T.fromPlan ? `<div class="banner vi small" style="margin-bottom:10px">${icon('ai')}<div>${esc(t('tr.fromPlan', {s: T.sym}))}${T.plan?.waitFor ? '<br>' + esc(t('tr.waitFor', {p: fmtPx(T.plan.waitFor, market)})) : ''}</div></div>` : ''}
      <button class="btnrow pick" id="tsym" style="width:100%;display:flex;gap:12px;align-items:center;text-align:left">${symBadge(row)}<div class="grow"><b>${esc(row.name || row.sym)}</b><div class="small faint">${esc(row.sym)}<span id="theld">${held ? ' · ' + esc(t('tr.held')) + ' ' + qtyFmt(held.qty, qd(market)) : ''}</span></div></div><span class="small cy">${esc(t('tr.choose'))} ${icon('chevron')}</span></button>
      <div id="tq" class="row between" style="margin:10px 2px" aria-live="polite"></div>
      ${seg('side', [['buy', t('tr.buy')], ['sell', t('tr.sell')]], T.side, 'full buy')}
      <div class="row" style="gap:8px;margin-top:10px">${seg('otype', [['market', t('tr.market')], ['limit', t('tr.limit')]], T.type, 'full')}</div>
      <label class="field" style="margin-top:12px"><span class="row between"><span>${esc(t('tr.qty'))} <span class="faint small">(${esc(units(market))})</span></span><span class="row" style="gap:4px">${T.side === 'sell' && held ? [25, 50, 100].map(p => `<button type="button" class="chip" data-qp="${p}">${p === 100 ? esc(t('tr.all')) : p + '%'}</button>`).join('') : ''}</span></span>
        <input class="input num" id="tqty" inputmode="decimal" value="${esc(T.qty)}" placeholder="0" autocomplete="off"></label>
      <label class="field" ${T.type === 'limit' ? '' : 'hidden'} id="tlimw"><span class="flabel">${esc(t('tr.limitPx'))} ${info('limitOrder')}</span><input class="input num" id="tlim" inputmode="decimal" value="${esc(T.limit)}" autocomplete="off"></label>
      <div ${T.side === 'buy' ? '' : 'hidden'} id="tbr"><div class="grid g2"><label class="field"><span class="flabel">${esc(t('tr.sl'))} ${info('stopLoss')}</span><input class="input num" id="tsl" inputmode="decimal" value="${esc(T.sl)}" autocomplete="off"></label>
        <label class="field"><span class="flabel">${esc(t('tr.tp'))} ${info('target')}</span><input class="input num" id="ttp" inputmode="decimal" value="${esc(T.tp)}" autocomplete="off"></label></div>
        <button type="button" class="linkbtn small" data-a="sizerisk">${icon('shield')}${esc(t('tr.sizeRisk'))}</button> <span class="small faint">${esc(t('tr.sizeRiskNote', {m: fmtMoney(+rules.max_loss_per_trade_usd, market)}))}</span></div>
      ${market === 'india' ? `<div class="field"><span class="flabel">${esc(t('tr.product'))} ${info('intraday')}</span>${seg('prod', [['intraday', t('tr.intraday')], ['delivery', t('tr.delivery')]], T.product, 'full')}<span class="small faint">${T.product === 'intraday' ? esc(t('tr.intradayNote')) : ''}</span></div>`
        : `<div class="field">${esc(t('tr.tif'))}${seg('tif', [['gtc', t('tr.gtc')], ['day', t('tr.day')]], T.tif, 'full')}</div>`}
      <div class="preview" id="tpv"></div>
      <button class="btn ${T.side === 'buy' ? 'primary' : 'danger'} block" id="treview" style="margin-top:12px">${esc(t('tr.review'))}</button>
      <p class="footnote" style="margin:8px 0 0">${esc(t('tr.costsEst', {d: '2026-12-18'}))}</p>`;
    updateQuote(); updatePreview();
  }
  function updateQuote() {
    const el = $('#tq'); if (!el) return;
    const q = quote(T.sym), ql = quoteLabel(T.sym, q);
    const book = q && q.bid > 0 && q.ask > 0 && String(q.src).match(/binance|demo/) ? `<div class="small num"><span class="up">${esc(t('tr.buy'))} ${fmtPx(q.ask, market)}</span> · <span class="dn">${esc(t('tr.sell'))} ${fmtPx(q.bid, market)}</span></div>` : '';
    el.innerHTML = `<div><div class="mid num">${q ? fmtPx(q.price, market) : '–'}</div><div class="small faint">${quoteDot(ql.kind)}${esc(ql.text)}</div></div><div class="right">${book}</div>`;
  }
  const req = (extra = {}) => ({sym: T.sym, name: findSym(T.sym)?.name || T.sym, side: T.side, type: T.type, qty: +T.qty || 0, limit: T.type === 'limit' ? +T.limit || 0 : null,
    sl: T.side === 'buy' && +T.sl > 0 ? +T.sl : null, tp: T.side === 'buy' && +T.tp > 0 ? +T.tp : null, product: T.product, tif: T.tif, key: T.key, strategy: T.strategy, plan: T.plan, ...extra});
  function errText(code) {
    if (code === 'stale') { const q = quote(T.sym); return t('pe.stale', {age: q ? ago(q.age, t) : '–'}); }
    return t('pe.' + code) === 'pe.' + code ? code : t('pe.' + code);
  }
  function updatePreview() {
    const box = $('#tpv'); if (!box) return;
    if (!(+T.qty > 0)) { box.innerHTML = `<div class="small faint">${esc(t('tr.pv.title'))}: ${esc(t('pe.qty'))}</div>`; $('#treview').disabled = true; return; }
    const pv = PC.previewOrder(market, req());
    const e = pv.est, rows = [];
    if (e) {
      rows.push([t('tr.pv.px'), `${fmtPx(e.px, market)}${pv.type === 'market' ? `<div class="small faint" style="font-weight:400">${esc(e.refKind)} ${fmtPx(e.ref, market)}${e.bps ? ' · ' + esc(t('tr.pv.slip', {p: (e.bps / 100).toFixed(e.bps < 1 ? 4 : 3)})) : ''}</div>` : ''}`]);
      rows.push([t('tr.pv.value'), fmtMoney(e.value, market)]);
      rows.push([t('tr.pv.costs'), fmtMoney(e.costs.total, market)]);
      rows.push([`<b>${esc(t('tr.pv.total'))}</b>`, `<b>${fmtMoney(e.total, market)}</b>`]);
      rows.push([t('tr.pv.cashAfter'), fmtMoney(e.cashAfter, market)]);
      if (e.lossAtStop != null) rows.push([t('tr.pv.loss'), `<span class="dn">−${fmtMoney(e.lossAtStop, market)}</span>`]);
      if (e.gainAtTarget != null) rows.push([t('tr.pv.gain'), `<span class="up">+${fmtMoney(e.gainAtTarget, market)}</span>`]);
      if (e.rr != null) rows.push([t('tr.pv.rr'), e.rr.toFixed(2)]);
    }
    box.innerHTML = `<div class="small muted" style="margin-bottom:6px">${esc(t('tr.pv.title'))}</div>${rows.length ? `<dl class="kv">${rows.map(([k, val]) => `<dt>${k.startsWith('<') ? k : esc(k)}</dt><dd class="num">${val}</dd>`).join('')}</dl>` : ''}
      ${pv.errors.map(c => `<div class="small dn" style="margin-top:6px">${icon('x')} ${esc(errText(c))}</div>`).join('')}
      ${pv.warnings.map(c => `<div class="small warn" style="margin-top:6px">${icon('warn')} ${esc(t('pw.' + c))}</div>`).join('')}`;
    $('#treview').disabled = !pv.ok && !(pv.errors.length === 1 && pv.errors[0] === 'duplicateRecent');
  }
  const schedulePreview = () => { if (pvTimer) return; pvTimer = setTimeout(() => { pvTimer = null; updateQuote(); updatePreview(); }, 400); };   // throttled: live prices tick many times a second

  function reviewSheet() {
    const r0 = req(), pv = PC.previewOrder(market, r0);
    if (!pv.ok && !(pv.errors.length === 1 && pv.errors[0] === 'duplicateRecent')) { updatePreview(); return; }
    const e = pv.est, c = e.costs;
    const costRows = Object.entries({brokerage: c.brokerage, stt: c.stt, exchange: c.exchange, sebi: c.sebi, stamp: c.stamp, gst: c.gst, dp: c.dp, fee: c.fee}).filter(([, x]) => x > 0);
    const s = sheet(sheetHead(`${t('tr.o.' + pv.side)} ${qtyFmt(pv.qty, qd(market))} ${T.sym}`, esc(t(pv.type === 'limit' ? 'tr.limit' : 'tr.market')) + ' · ' + esc(marketName(market))) + `
      <div class="banner ok small" style="margin-bottom:12px">${icon('lock')}<div>${esc(t('tr.paperOnly'))}</div></div>
      <dl class="kv"><dt>${esc(t('tr.pv.px'))}</dt><dd class="num">${fmtPx(e.px, market)}</dd><dt>${esc(t('tr.pv.ref'))}</dt><dd class="num small">${esc(e.refKind)} ${fmtPx(e.ref, market)}${e.bps ? ' · ' + esc(t('tr.pv.slip', {p: (e.bps / 100).toFixed(e.bps < 1 ? 4 : 3)})) : ''}${e.walked ? ' · ' + esc(t('tr.pv.walk')) : ''}</dd>
        <dt>${esc(t('tr.pv.value'))}</dt><dd class="num">${fmtMoney(e.value, market)}</dd>${costRows.map(([k, x]) => `<dt class="small faint">· ${esc(t('tr.cost.' + k))}</dt><dd class="num small">${fmtMoney(x, market, {d: 2})}</dd>`).join('')}
        <dt><b>${esc(t('tr.pv.total'))}</b></dt><dd class="num"><b>${fmtMoney(e.total, market)}</b></dd><dt>${esc(t('tr.pv.cashAfter'))}</dt><dd class="num">${fmtMoney(e.cashAfter, market)}</dd>
        ${e.lossAtStop != null ? `<dt>${esc(t('tr.pv.loss'))}</dt><dd class="num dn">−${fmtMoney(e.lossAtStop, market)}</dd>` : ''}${e.gainAtTarget != null ? `<dt>${esc(t('tr.pv.gain'))}</dt><dd class="num up">+${fmtMoney(e.gainAtTarget, market)}</dd>` : ''}${e.rr != null ? `<dt>${esc(t('tr.pv.rr'))}</dt><dd class="num">${e.rr.toFixed(2)}</dd>` : ''}</dl>
      ${pv.type === 'limit' ? `<p class="small muted">${esc(t('tr.pv.limitNote', {p: fmtPx(+r0.limit, market)}))}</p>` : ''}${r0.sl ? `<p class="small muted">${esc(t('tr.pv.gapNote'))}</p>` : ''}
      ${pv.warnings.map(c2 => `<div class="small warn">${icon('warn')} ${esc(t('pw.' + c2))}</div>`).join('')}${pv.errors.includes('duplicateRecent') ? `<div class="banner warn small">${icon('warn')}<div>${esc(t('tr.dupAsk'))}</div></div>` : ''}
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost" data-close>${esc(t('c.cancel'))}</button><button class="btn ${pv.side === 'buy' ? 'primary' : 'danger'}" id="go" autofocus>${esc(t('tr.place'))}</button></div>`, {label: t('tr.review')});
    s.el.querySelector('#go').addEventListener('click', async ev => {
      ev.target.disabled = true;
      const r = await PC.placeOrder(market, {...r0, confirmDup: pv.errors.includes('duplicateRecent')});
      s.close();
      if (r.error) { toast(esc(errText(r.error)), 'err', 6000); T.key = PC.newKey(); updatePreview(); return; }
      if (r.idempotent) { toast(esc(t('pe.duplicateKey')), 'warn'); return; }
      const fills = (r.events || []).filter(x => x.type === 'fill');
      if (!fills.length && r.order?.status === 'open') toast(esc(t('tr.queued', {p: fmtPx(r.order.limit, market)})), 'ok', 6000);
      showEvents(r.events || [], false);
      T.key = PC.newKey(); T.qty = ''; T.sl = ''; T.tp = ''; T.limit = T.type === 'limit' ? T.limit : ''; T.fromPlan = null;   // a fresh ticket, so old levels are not reused by accident
      drawTicket();
    });
  }
  function sizeByRisk() {
    const sl = +T.sl, q = quote(T.sym);
    const entry = T.type === 'limit' && +T.limit > 0 ? +T.limit : q?.ask || q?.price;
    if (!(sl > 0) || !entry || sl >= entry) { toast(esc(t(sl > 0 ? 'pe.slAbove' : 'tr.needStop')), 'warn'); return; }
    const sz = sizePosition({entry, stop: sl, rules: PC.rulesFor(market), cash: acc().cash, fractional: market === 'crypto'});
    T.qty = String(sz.qty); $('#tqty').value = T.qty; updatePreview();
  }

  // ---------------------------------------------------------------- sheets: sell part, protect, modify, journal, reset
  function sellSheet(sym) {
    const a = acc(), p = a.positions[sym]; if (!p) return;
    const q = quote(sym);
    const s = sheet(sheetHead(`${t('tr.sellPart')}: ${sym}`, `${qtyFmt(p.qty, qd(market))} ${esc(units(market))} · ${esc(t('tr.avg'))} ${fmtPx(p.avg, market)}`) + `
      <div class="chips" style="margin-bottom:10px">${[25, 50, 75, 100].map(x => `<button class="chip" data-p="${x}">${x === 100 ? esc(t('tr.all')) : x + '%'}</button>`).join('')}</div>
      <label class="field">${esc(t('tr.qty'))}<input class="input num" id="sq" inputmode="decimal" value="${p.qty}"></label><div class="preview" id="spv"></div>
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-close>${esc(t('c.cancel'))}</button><button class="btn danger" id="sgo">${esc(t('tr.place'))}</button></div>`);
    const key = PC.newKey();
    const upd = () => {
      const qty = +s.el.querySelector('#sq').value || 0, qq = quote(sym);
      const box = s.el.querySelector('#spv');
      if (!(qty > 0) || !qq) { box.innerHTML = `<div class="small dn">${esc(t(qty > 0 ? 'pe.noQuote' : 'pe.qty'))}</div>`; return; }
      const pv = PC.P_.preview({...a, orders: a.orders.map(o => o.parent ? {...o, qty: o.filled} : o)}, {sym, side: 'sell', type: 'market', qty, product: p.product}, qq, PC.ctxFor(market, sym, {confirmDup: true}));
      // the result counts this sale's costs and the share of the buying costs that belongs to the units sold
      const tr = a.trades.find(x => x.id === p.trade), buyCosts = tr ? a.fills.filter(f => f.sym === sym && f.side === 'buy' && f.at >= tr.openedAt).reduce((x, f) => x + (f.costs?.total || 0), 0) : 0;
      const buyShare = tr?.bought > 0 ? buyCosts * qty / tr.bought : 0;
      const e = pv.est, pl = e ? qty * (e.px - p.avg) - e.costs.total - buyShare : null;
      box.innerHTML = e ? `<dl class="kv"><dt>${esc(t('tr.pv.px'))}</dt><dd class="num">${fmtPx(e.px, market)}</dd><dt>${esc(t('tr.pv.costs'))}</dt><dd class="num">${fmtMoney(e.costs.total, market)}</dd><dt>${esc(t('tr.youGet'))}</dt><dd class="num">${fmtMoney(e.total, market)}</dd><dt>${esc(t('tr.sellPl'))}</dt><dd class="num ${cls(pl)}">${fmtMoney(pl, market, {sign: true})}</dd></dl>` : '';
      box.innerHTML += pv.errors.map(c => `<div class="small dn">${icon('x')} ${esc(errText(c))}</div>`).join('');
      s.el.querySelector('#sgo').disabled = !pv.ok;
    };
    s.el.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) { const x = +b.dataset.p; s.el.querySelector('#sq').value = x === 100 ? p.qty : market === 'crypto' ? floorTo(p.qty * x / 100, 6) : Math.max(1, Math.floor(p.qty * x / 100)); upd(); } });
    s.el.querySelector('#sq').addEventListener('input', upd); upd(); void q;
    s.el.querySelector('#sgo').addEventListener('click', async ev => {
      ev.target.disabled = true;
      const r = await PC.closePosition(market, sym, +s.el.querySelector('#sq').value, key);
      s.close();
      if (r.error) { toast(esc(errText(r.error)), 'err', 6000); return; }
      showEvents(r.events || [], false);
    });
  }
  function protectSheet(sym) {
    const a = acc(), p = a.positions[sym]; if (!p) return;
    const L = legsOf(a, sym), q = quote(sym), mark = q?.price || p.avg;
    const s = sheet(sheetHead(`${t('tr.protect')}: ${sym}`, `${esc(t('tr.now'))} ${fmtPx(mark, market)} · ${esc(t('tr.avg'))} ${fmtPx(p.avg, market)}`) + `
      <div class="grid g2"><label class="field">${esc(t('tr.sl'))}<input class="input num" id="psl" inputmode="decimal" value="${L.stop ? L.stop.trigger : ''}"></label><label class="field">${esc(t('tr.tp'))}<input class="input num" id="ptp" inputmode="decimal" value="${L.tp ? L.tp.limit : ''}"></label></div>
      <div class="chips">${[1, 2, 3].map(x => `<button class="chip" data-sp="${x}">SL −${x}%</button>`).join('')}${[2, 4, 6].map(x => `<button class="chip" data-tpp="${x}">TP +${x}%</button>`).join('')}</div>
      <p class="small muted">${esc(t('tr.pv.gapNote'))}</p><div id="perr"></div>
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-close>${esc(t('c.cancel'))}</button><button class="btn primary" id="pgo">${esc(t('c.save'))}</button></div>`);
    const d = dp(mark);
    s.el.addEventListener('click', e => { const b = e.target.closest('[data-sp],[data-tpp]'); if (!b) return; if (b.dataset.sp) s.el.querySelector('#psl').value = round(mark * (1 - b.dataset.sp / 100), d); else s.el.querySelector('#ptp').value = round(mark * (1 + b.dataset.tpp / 100), d); });
    s.el.querySelector('#pgo').addEventListener('click', async () => {
      const r = await PC.protect(market, sym, s.el.querySelector('#psl').value, s.el.querySelector('#ptp').value);
      if (r.error) { s.el.querySelector('#perr').innerHTML = `<div class="small dn">${icon('x')} ${esc(errText(r.error))}</div>`; return; }
      s.close(); showEvents(r.events || [], false);
    });
  }
  function modifySheet(id) {
    const o = acc().orders.find(x => x.id === id); if (!o) return;
    const s = sheet(sheetHead(`${t('tr.modify')}: ${o.sym}`, esc(orderKind(o))) + `
      ${!o.parent ? `<label class="field">${esc(t('tr.qty'))}<input class="input num" id="mq" inputmode="decimal" value="${o.qty}"></label>` : ''}
      ${o.type === 'limit' ? `<label class="field">${esc(t('tr.limitPx'))}<input class="input num" id="ml" inputmode="decimal" value="${o.limit}"></label>` : ''}
      ${o.type === 'stop' ? `<label class="field">${esc(t('tr.o.stop'))}<input class="input num" id="mt" inputmode="decimal" value="${o.trigger}"></label>` : ''}
      <div id="merr"></div><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-close>${esc(t('c.cancel'))}</button><button class="btn primary" id="mgo">${esc(t('c.save'))}</button></div>`);
    s.el.querySelector('#mgo').addEventListener('click', async () => {
      const patch = {}; const g = id2 => s.el.querySelector(id2);
      if (g('#mq') && +g('#mq').value !== o.qty) patch.qty = +g('#mq').value;
      if (g('#ml') && +g('#ml').value !== o.limit) patch.limit = +g('#ml').value;
      if (g('#mt') && +g('#mt').value !== o.trigger) { patch.trigger = +g('#mt').value; patch.mark = quote(o.sym)?.price; }
      if (!Object.keys(patch).length) { s.close(); return; }
      const r = await PC.modifyOrder(market, id, patch);
      if (r.error) { s.el.querySelector('#merr').innerHTML = `<div class="small dn">${icon('x')} ${esc(errText(r.error))}</div>`; return; }
      s.close(); showEvents(r.events || [], false);
    });
  }
  function tradeSheet(tradeId) {
    const a = acc(), x = a.trades.find(y => y.id === tradeId) || (a.archive || []).find(y => y.id === tradeId); if (!x) return;
    const tags = new Set(x.tags || []);
    const s = sheet(sheetHead(`${x.sym} · ${t('tr.journal')}`, `${esc(fmtT(x.openedAt, market))} → ${x.closedAt ? esc(fmtT(x.closedAt, market)) : esc(t('tr.st.open'))}`) + `
      <dl class="kv"><dt>${esc(t('tr.entry'))}</dt><dd class="num">${qtyFmt(x.bought, qd(market))} @ ${fmtPx(x.entryAvg || x.buyValue / x.bought, market)}</dd>
        ${(x.exits || []).map(e => `<dt class="small">${esc(t('tr.exits'))} · ${esc(fmtT(e.at, market, false))}${e.why && e.why !== 'market' ? ' · ' + esc(t('tr.why.' + e.why) === 'tr.why.' + e.why ? e.why : t('tr.why.' + e.why)) : ''}</dt><dd class="num small">${qtyFmt(e.qty, qd(market))} @ ${fmtPx(e.px, market)}</dd>`).join('')}
        <dt>${esc(t('tr.pv.costs'))}</dt><dd class="num">${fmtMoney(x.costs, market)}</dd>${x.status === 'closed' ? `<dt>${esc(t('tr.closedNet'))}</dt><dd class="num ${cls(x.net)}">${fmtMoney(x.net, market, {sign: true})}</dd><dt>${esc(t('tr.r'))} ${info('R')}</dt><dd class="num">${x.R != null ? x.R.toFixed(2) + 'R' : '–'}</dd>` : ''}
        ${x.stop0 ? `<dt>${esc(t('tr.o.stop'))}</dt><dd class="num">${fmtPx(x.stop0, market)}</dd>` : ''}${x.target0 ? `<dt>${esc(t('tr.o.tp'))}</dt><dd class="num">${fmtPx(x.target0, market)}</dd>` : ''}</dl>
      ${x.plan ? `<details class="more"><summary>${icon('ai')} ${esc(t('tr.plan'))}</summary><div class="small muted">${esc(t('state.' + x.plan.state))} · ${fmtPx(x.plan.entry, market)} / ${fmtPx(x.plan.stop, market)} / ${fmtPx(x.plan.target, market)}${x.plan.tf != null ? ` · ${esc(t('w.tf'))} ${(x.plan.tf * 100).toFixed(1)}% · ${esc(t('w.sf'))} ${(x.plan.sf * 100).toFixed(1)}% · ${x.plan.n} replays, seed ${x.plan.seed}` : ''}</div></details>` : ''}
      <label class="field">${esc(t('tr.notes'))}<textarea class="input" id="jn" rows="4" placeholder="${esc(t('tr.notesPh'))}">${esc(x.notes || '')}</textarea></label>
      <div class="small muted">${esc(t('tr.tags'))}</div><div class="chips" id="jt">${TAGS.map(k => `<button type="button" class="chip" aria-pressed="${tags.has(k)}" data-t="${k}">${esc(t('tag.' + k))}</button>`).join('')}</div>
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn primary" id="jgo">${esc(t('c.save'))}</button></div>`, {wide: true});
    s.el.querySelector('#jt').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; const on2 = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on2); if (on2) tags.add(b.dataset.t); else tags.delete(b.dataset.t); });
    s.el.querySelector('#jgo').addEventListener('click', async () => { const r = await PC.setNote(market, tradeId, s.el.querySelector('#jn').value, [...tags]); if (r.error) { toast(esc(errText(r.error)), 'err'); return; } toast(esc(t('tr.saved')), 'ok'); s.close(); });
  }
  async function resetSheet() {
    const cur = acc().start;
    const s = sheet(sheetHead(t('tr.resetTitle')) + `<p class="muted">${esc(t('tr.resetBody'))}</p>
      <label class="field">${esc(t('tr.capital'))} (${esc(CUR_OF[market])})<input class="input num" id="rc" inputmode="decimal" value="${cur}"></label>
      <div class="chips">${CAPITAL[market].map(x => `<button class="chip" data-c="${x}">${fmtMoney(x, market, {whole: true})}</button>`).join('')}</div>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost" data-close>${esc(t('c.cancel'))}</button><button class="btn danger" id="rgo">${esc(t('tr.reset'))}</button></div>`);
    s.el.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) s.el.querySelector('#rc').value = b.dataset.c; });
    s.el.querySelector('#rgo').addEventListener('click', async () => {
      const val = clamp(+s.el.querySelector('#rc').value || cur, market === 'crypto' ? 10 : 1000, 1e9);
      const r = await PC.resetAccount(market, val);
      s.close();
      if (r.error) { toast(esc(errText(r.error)), 'err'); return; }
      toast(esc(t('tr.resetDone', {v: fmtMoney(val, market)})), 'ok');
    });
  }
  function downloadCsv() {
    const a = acc(), stamp = new Date().toISOString().slice(0, 10);
    const head = ['market', 'kind', 'time_utc', 'symbol', 'side_or_status', 'qty', 'price', 'costs', 'net', 'notes', 'source'];
    const rows = [head];
    for (const f of a.fills) rows.push([market, 'fill', new Date(f.at).toISOString(), f.sym, f.side, f.qty, f.px, round(f.costs.total, 4), '', f.why || '', f.src || '']);
    for (const x of [...a.trades, ...(a.archive || [])]) rows.push([market, 'trade', new Date(x.closedAt || x.openedAt).toISOString(), x.sym, x.status, x.bought, x.entryAvg ?? '', round(x.costs, 4), x.net ?? '', (x.notes || '').replace(/\s+/g, ' '), (x.tags || []).join('|')]);
    for (const o of a.orders) rows.push([market, 'order', new Date(o.created).toISOString(), o.sym, o.side + ' ' + o.type + ' ' + o.status, o.qty, o.limit ?? o.trigger ?? o.avgPx ?? '', round(o.costs, 4), '', o.reason || '', o.strategy || '']);
    download(`tradomania-paper-${market}-${stamp}.csv`, csv(rows), 'text/csv');
  }

  // ---------------------------------------------------------------- events from the engine
  function showEvents(events, settled) {
    const pre = settled ? t('ev.away') : '';
    for (const e of events) {
      let msg = null, kind = 'info';
      if (e.type === 'fill') { const m = findSym(e.sym) ? marketOf(findSym(e.sym)) : market; msg = t('ev.fill.' + e.side, {q: qtyFmt(e.qty, qd(m)), s: e.sym, p: fmtPx(e.px, m)}) + (e.partial ? t('ev.partial') : '') + (e.why === 'stop' ? t('ev.byStop') : e.side === 'sell' && e.why === 'limit' ? '' : ''); kind = 'ok'; }
      else if (e.type === 'closed') { const a = acc(); const tr = a.trades.find(x => x.id === e.trade); msg = t('ev.closed', {s: e.sym, n: fmtMoney(e.net, tr ? market : market, {sign: true})}); kind = e.net >= 0 ? 'ok' : 'warn'; }
      else if (e.type === 'expired') msg = t('ev.expired', {s: e.sym});
      else if (e.type === 'squareOff') { msg = t('ev.squareOff', {s: e.sym}); kind = 'warn'; }
      else if (e.type === 'squareOffPending') { msg = t('ev.squareOffPending', {s: e.sym}); kind = 'warn'; }
      else if (e.type === 'rejected') { msg = t('ev.rejected', {r: errText(e.reason)}); kind = 'err'; }
      else if (e.type === 'cancelled') msg = t('ev.cancelled');
      else if (e.type === 'modified') msg = t('ev.modified');
      else if (e.type === 'protected') { msg = t('ev.protected'); kind = 'ok'; }
      if (msg) toast(esc(pre + msg), kind, settled ? 8000 : 4500);
    }
  }

  // ---------------------------------------------------------------- wiring
  function drawAll() { drawBanners(); drawWallet(); drawCurve(); drawPositions(); drawOrders(); drawHistory(); }
  v.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'csv') downloadCsv();
    else if (a === 'reset') resetSheet();
    else if (a === 'sellpos') sellSheet(b.dataset.sym);
    else if (a === 'protect') protectSheet(b.dataset.sym);
    else if (a === 'journalpos') { const p = acc().positions[b.dataset.sym]; if (p) tradeSheet(p.trade); }
    else if (a === 'trade') tradeSheet(b.dataset.id);
    else if (a === 'modify') modifySheet(b.dataset.id);
    else if (a === 'cancel') { if (await confirmBox({title: t('tr.cancel') + '?', body: '', ok: t('tr.cancel'), danger: true})) { const r = await PC.cancelOrder(market, b.dataset.id); if (r.error) toast(esc(errText(r.error)), 'err'); else showEvents(r.events, false); } }
    else if (a === 'sizerisk') sizeByRisk();
  });
  v.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-a="trade"]')) { e.preventDefault(); tradeSheet(e.target.dataset.id); } });
  onSeg(v, 'acc', m => { market = m; setSettings({homeMarket: m === 'demo' ? settings().homeMarket : m}); history.replaceState(null, '', '#/trade/' + m); T.sym = null; T.fromPlan = null; T.plan = null; T.qty = ''; T.sl = ''; T.tp = ''; T.limit = ''; T.strategy = 'manual'; curve && curve.destroy(); curve = null; $('#curve').innerHTML = ''; drawAll(); drawTicket(); });
  onSeg(v, 'ht', x => { histTab = x; drawHistory(); });
  onSeg(v, 'side', x => { T.side = x; drawTicket(); });
  onSeg(v, 'otype', x => { T.type = x; if (x === 'limit' && !T.limit) { const q = quote(T.sym); if (q) T.limit = String(round(q.price, dp(q.price))); } drawTicket(); });
  onSeg(v, 'prod', x => { T.product = x; drawTicket(); });
  onSeg(v, 'tif', x => { T.tif = x; updatePreview(); });
  v.addEventListener('input', e => {
    const id = e.target.id, val = e.target.value;
    if (id === 'tqty') T.qty = val; else if (id === 'tlim') T.limit = val; else if (id === 'tsl') T.sl = val; else if (id === 'ttp') T.tp = val; else return;
    schedulePreview();
  });
  v.addEventListener('click', async e => {
    if (e.target.closest('#tsym')) {
      const sym = await pickSymbol({markets: [market], kinds: market === 'demo' ? ['demo'] : market === 'crypto' ? ['crypto'] : ['stock'], title: t('tr.choose')});
      if (sym) { T.sym = sym; T.qty = ''; T.limit = ''; T.sl = ''; T.tp = ''; T.fromPlan = null; T.plan = null; T.strategy = 'manual'; drawTicket(); }
      return;
    }
    const qp = e.target.closest('[data-qp]');
    if (qp) { const held = acc().positions[T.sym]; if (held) { const x = +qp.dataset.qp; T.qty = String(x === 100 ? held.qty : market === 'crypto' ? floorTo(held.qty * x / 100, 6) : Math.max(1, Math.floor(held.qty * x / 100))); $('#tqty').value = T.qty; updatePreview(); } }
    if (e.target.closest('#treview')) reviewSheet();
  });
  const updateHeld = () => { const el = $('#theld'), held = acc().positions[T.sym]; if (el) el.textContent = held ? ' · ' + t('tr.held') + ' ' + qtyFmt(held.qty, qd(market)) : ''; };
  offs.push(on('paper:changed', () => { drawAll(); updateHeld(); updatePreview(); }));
  offs.push(on('paper:events', ({market: m, events, settled}) => { if (m === market) showEvents(events, settled); }));
  offs.push(on('quote', sym => {
    if (sym === T.sym) schedulePreview();
    // throttle, not debounce: a busy feed ticks many times a second and a debounce would never fire
    if (acc().positions[sym] && !posTimer) posTimer = setTimeout(() => { posTimer = null; drawWallet(); drawPositions(); }, 1000);
  }));
  offs.push(on('data', () => { drawAll(); schedulePreview(); }));
  offs.push(on('feed', () => drawBanners()));
  const clockTimer = setInterval(() => { drawBanners(); updateQuote(); }, 30000);
  drawAll(); drawTicket();
  const offLive = bindLive(v);
  return () => { offLive(); offs.forEach(f => f && f()); clearInterval(clockTimer); clearTimeout(pvTimer); clearTimeout(posTimer); curve && curve.destroy(); };
}
void DEMO; void NSE; void hm; void tz; void fillCosts;
