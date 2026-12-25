// The ask bar's brain. Everything is worked out in this browser from the monthly history, the glossary and the
// calendar: no server, no model, nothing leaves the page. read() turns a question into an intent; the answers are
// written in ui/askbar.js. Pure: no page code, no storage.
import {norm, toNum} from './studio.js';

const ALIAS = {INDEX: ['nifty 50', 'nifty50', 'nifty', 'index fund', 'the market', 'निफ्टी', 'निफ़्टी'], SBIN: ['sbi', 'state bank', 'एसबीआई'], RELIANCE: ['reliance', 'ril', 'रिलायंस'], TCS: ['tcs', 'टीसीएस'], INFY: ['infosys', 'infy', 'इन्फोसिस'], HDFCBANK: ['hdfc bank', 'hdfc', 'एचडीएफसी'], ICICIBANK: ['icici'],
  TMPV: ['tata motors', 'tata motor', 'tatamotors', 'tatamotor'], 'M&M': ['mahindra', 'm&m'], LT: ['l&t', 'larsen'], ETERNAL: ['zomato', 'eternal'], LICI: ['lic'], KOTAKBANK: ['kotak'], BHARTIARTL: ['airtel', 'bharti'], HINDUNILVR: ['hul', 'unilever'], MARUTI: ['maruti', 'मारुति'], TITAN: ['titan', 'टाइटन'], ITC: ['itc'], BAJFINANCE: ['bajaj finance'], BAJAJFINSV: ['bajaj finserv'], 'BAJAJ-AUTO': ['bajaj auto'],
  ADANIENT: ['adani enterprises', 'adani'], TATASTEEL: ['tata steel'], TATAPOWER: ['tata power'], TATACONSUM: ['tata consumer'], EICHERMOT: ['eicher', 'royal enfield'], DMART: ['dmart', 'd mart', 'avenue'], INDIGO: ['indigo', 'interglobe'], HAL: ['hal', 'hindustan aeronautics'], BEL: ['bel', 'bharat electronics'], WIPRO: ['wipro'], PNB: ['pnb'], CIPLA: ['cipla', 'सिप्ला'], SUNPHARMA: ['sun pharma'], DRREDDY: ['dr reddy', 'reddy'], NESTLEIND: ['nestle', 'maggi'], ASIANPAINT: ['asian paint'], JIOFIN: ['jio'],
  BTC: ['bitcoin', 'btc', 'बिटकॉइन'], ETH: ['ethereum', 'ether', 'eth'], SOL: ['solana'], DOGE: ['doge', 'dogecoin'], SHIB: ['shiba'], XRP: ['xrp', 'ripple'], BNB: ['bnb', 'binance coin']};
// the same names as people write them in Hindi
const HINDI = {ADANIENT: 'अडानी|अदाणी', ADANIGREEN: 'अडानी ग्रीन', ADANIPORTS: 'अडानी पोर्ट्स', APOLLOHOSP: 'अपोलो', ASIANPAINT: 'एशियन पेंट्स', AXISBANK: 'एक्सिस बैंक', 'BAJAJ-AUTO': 'बजाज ऑटो', BAJAJFINSV: 'बजाज फिनसर्व', BAJFINANCE: 'बजाज फाइनेंस',
  BANKBARODA: 'बैंक ऑफ बड़ौदा', BEL: 'भारत इलेक्ट्रॉनिक्स', BHARTIARTL: 'एयरटेल|भारती एयरटेल', BRITANNIA: 'ब्रिटानिया', COALINDIA: 'कोल इंडिया', DLF: 'डीएलएफ', DMART: 'डीमार्ट|डी मार्ट', DRREDDY: 'डॉ रेड्डी', EICHERMOT: 'आयशर|रॉयल एनफील्ड', ETERNAL: 'ज़ोमैटो|जोमैटो',
  HAL: 'हिंदुस्तान एयरोनॉटिक्स|एचएएल', HCLTECH: 'एचसीएल', HDFCBANK: 'एचडीएफसी बैंक', HDFCLIFE: 'एचडीएफसी लाइफ', HEROMOTOCO: 'हीरो मोटोकॉर्प', HINDALCO: 'हिंडाल्को', HINDUNILVR: 'हिंदुस्तान यूनिलीवर', ICICIBANK: 'आईसीआईसीआई', INDIGO: 'इंडिगो', INDUSINDBK: 'इंडसइंड', INFY: 'इंफोसिस',
  IRCTC: 'आईआरसीटीसी', ITC: 'आईटीसी', JIOFIN: 'जियो', KOTAKBANK: 'कोटक', LICI: 'एलआईसी', LT: 'लार्सन|एलएंडटी', 'M&M': 'महिंद्रा', NESTLEIND: 'नेस्ले', NTPC: 'एनटीपीसी', NYKAA: 'नायका', ONGC: 'ओएनजीसी', PAYTM: 'पेटीएम', PIDILITIND: 'पिडिलाइट', PNB: 'पंजाब नेशनल बैंक|पीएनबी', POWERGRID: 'पावर ग्रिड',
  SBILIFE: 'एसबीआई लाइफ', SBIN: 'स्टेट बैंक|भारतीय स्टेट बैंक', SUNPHARMA: 'सन फार्मा', SUZLON: 'सुजलॉन', TATACONSUM: 'टाटा कंज्यूमर', TATAPOWER: 'टाटा पावर', TATASTEEL: 'टाटा स्टील', TECHM: 'टेक महिंद्रा', TMPV: 'टाटा मोटर्स', TRENT: 'ट्रेंट', TVSMOTOR: 'टीवीएस', ULTRACEMCO: 'अल्ट्राटेक', VEDL: 'वेदांता', WIPRO: 'विप्रो',
  YESBANK: 'यस बैंक|येस बैंक', ETH: 'एथेरियम|इथेरियम', SOL: 'सोलाना', DOGE: 'डॉजकॉइन|डोजकॉइन', BTC: 'बिटकोइन', SHIB: 'शीबा', XRP: 'रिपल'};
for (const k in HINDI) (ALIAS[k] ||= []).push(...HINDI[k].split('|'));
const TERM = {stopLoss: ['stop loss', 'stop-loss', 'stoploss', 'स्टॉप'], rsi: ['rsi'], sma: ['moving average', 'sma'], drawdown: ['drawdown'], volatility: ['volatility'], candle: ['candle'], liquidity: ['liquidity'], spread: ['bid', 'ask price', 'spread'], slippage: ['slippage'], limitOrder: ['limit order'], marketOrder: ['market order'], target: ['target'], positionSize: ['position size'], paper: ['paper trading', 'virtual money', 'practice money'],
  intraday: ['intraday', 'delivery'], costs: ['charges', 'brokerage', 'stt', 'trading cost'], backtest: ['backtest'], sharpe: ['sharpe'], monteCarlo: ['monte carlo'], stock: ['a stock', 'a share', 'stock', 'share', 'शेयर'], crypto: ['crypto', 'क्रिप्टो'], usdt: ['usdt', 'stablecoin'], volume: ['volume'], atr: ['atr'], gap: ['gap'], winRate: ['win rate'], rewardRisk: ['reward to risk', 'risk reward'], breakout: ['breakout'], pnl: ['p&l', 'pnl', 'profit and loss'], squareOff: ['square off', 'square-off'], openingRange: ['opening range']};
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const word = (s, w) => { const i = (' ' + s.replace(/[?.!,:;"()₹]/g, ' ') + ' ').indexOf(' ' + w); return i; };

/** Names mentioned, in the order they appear: [{sym, market, name}]. Longer aliases win over shorter ones. */
export function names(text, panels) {
  let s = norm(text).replace(/'s\b/g, ''); const list = [];
  for (const [market, P] of Object.entries(panels)) {
    if (!P) continue;
    for (const r of P.syms) list.push(...[r.sym.toLowerCase(), r.name.toLowerCase(), ...(ALIAS[r.sym] || [])].map(a => ({a, sym: r.sym, market, name: r.name})));
  }
  list.push(...ALIAS.INDEX.map(a => ({a, sym: 'INDEX', market: 'india', name: 'Nifty 50'})));
  list.sort((x, y) => y.a.length - x.a.length);
  const out = [];
  for (const x of list) {
    const i = word(s, x.a); if (i < 0) continue;
    const after = (' ' + s + '  ')[i + 1 + x.a.length]; if (/[a-z0-9]/.test(after || '') && !(x.a.length >= 5 && after === 's')) continue;
    if (x.a.length <= 3 && x.a === 'sol' && !/solana|\bsol\b/.test(s)) continue;
    if (!out.some(o => o.sym === x.sym)) out.push({sym: x.sym, market: x.market, name: x.name, i});
    s = s.slice(0, i) + '#'.repeat(x.a.length) + s.slice(i + x.a.length);
  }
  return out.sort((a, b) => a.i - b.i);
}
/** An amount in rupees or dollars: 10k, 1 lakh, 2.5 crore, das hazaar, ₹5,000. */
export function amount(text, monthly) {
  const s = norm(text), U = {k: 1e3, thousand: 1e3, hazaar: 1e3, hazar: 1e3, hajar: 1e3, 'हज़ार': 1e3, 'हजार': 1e3, lakh: 1e5, lac: 1e5, lakhs: 1e5, l: 1e5, 'लाख': 1e5, crore: 1e7, cr: 1e7, crores: 1e7, karod: 1e7, 'करोड़': 1e7, 'करोड़': 1e7, million: 1e6, sau: 100, hundred: 100, 'सौ': 100};
  const un = Object.keys(U).sort((a, b) => b.length - a.length).join('|');
  let m = s.match(new RegExp(`(\\d+(?:\\.\\d+)?|(?<![a-z\\u0900-\\u097f])(?:ek|do|teen|char|paanch|panch|das|bees|one|two|five|ten|a|एक|दो|पाँच|दस)) ?(${un})(?![a-z\\u0900-\\u097f])`));
  if (m) return (m[1] === 'a' ? 1 : isNaN(+m[1]) ? toNum(m[1]) : +m[1]) * U[m[2]];
  m = s.match(/(?:₹|rs\.? ?|inr ?|\$|usd ?)(\d+(?:\.\d+)?)/) || s.match(/(\d+(?:\.\d+)?) ?(?:₹|rs\b|rupees?|rupay|रुप|usd|dollars?|usdt)/);
  if (m) return +m[1];
  for (const x of s.matchAll(/(?<![\w.%])(\d+(?:\.\d+)?)(?![\w%.]*(?: ?(?:year|month|saal|mahin|%|साल|मही)))/g)) if (+x[1] >= 100 && (monthly || !(+x[1] >= 1990 && +x[1] <= 2040))) return +x[1];
  return null;
}
/** Years as a length of time: "10 years", "das saal", "since" is handled by when(). */
export function years(text) {
  const s = norm(text), m = s.match(/(\d+(?:\.\d+)?|(?<![a-z\u0900-\u097f])(?:ek|do|teen|char|paanch|panch|das|bees|pandrah|one|two|three|four|five|ten|fifteen|twenty|a|एक|दो|तीन|पाँच|दस|पंद्रह|बीस)) ?(?:years?|yrs?|saal|sal|बरस|साल)/), k = s.match(/(\d+|six|six) ?(?:months?|mahin\w*|मही\S*)/);
  return m ? (m[1] === 'a' ? 1 : isNaN(+m[1]) ? toNum(m[1]) : +m[1]) : k ? toNum(k[1]) / 12 : null;
}
/** The decision index a question points at, or null. "in 2015", "march 2020", "5 years ago", "since covid". */
export function when(text, P) {
  const s = norm(text), last = P.dates.length - 1, at = k => { const i = P.dates.findIndex(d => d.slice(0, 7) >= k); return i < 0 ? null : i; };
  const mo = s.match(new RegExp(`(${MONTHS.join('|')})[a-z]* ?'?(20\\d\\d)`)); if (mo) return at(mo[2] + '-' + String(MONTHS.indexOf(mo[1]) + 1).padStart(2, '0'));
  if (/covid|corona|lockdown|कोविड|कोरोना/.test(s) && !/crash|fall|gira/.test(s)) return at('2020-03');
  const y = s.match(/\b(20[0-3]\d)\b/); if (y) return at(y[1] + '-01');
  const n = years(s); if (n && /ago|pehle|pahle|back|last|past|पहले|pichhle|pichle|पिछले|since|for\b/.test(s)) return Math.max(0, last - Math.round(n * 12));
  return null;
}
const RX = {
  bot: /\bbot (bana|make|build)|बॉट बना|(make|build|create|design|test|try|bana|banao|बनाओ|बना).{0,24}(bot|strategy|system|rule|बॉट|रणनीति)|\bbot (that|which|jo)|backtest (a|my|this)|a strategy (that|which)/, botinfo: /\b(your|the|this|house|tradomania'?s?) bot\b|does (it|the bot) work|bot (performance|result|return|profit|kitna|ka result)|बॉट/, sip: /\bsip\b|every month|per month|monthly|har mahin|हर मही|एसआईपी/, goal: /(how much|kitna|kitne|कितना|कितने).{0,60}(to (get|reach|make|have|become)|for a goal|crorepati|banne ke liye|chahiye|के लिए)|crorepati|करोड़पति|reach (₹|rs)|want (₹|rs|\d).{0,40}(in|by)/, vs: /\bvs\.?\b|versus|compare|better than|\bor\b|\bya\b|मुक़ाबले|तुलना|बनाम/, crash: /crash|worst (fall|drop|time|month)|biggest (fall|drop)|how (far|much).{0,30}(fall|fell|drop|lose)|kitna gira|sabse (badi|bada) gira|गिरावट|गिरा/,
  best: /(best|top|highest|biggest gain|grew the most|most (growth|returns?)|multibagger|sabse (zyada|achh)|सबसे (ज़्यादा|अच्छ)).{0,50}(stock|share|coin|return|perform|grow|badh|शेयर|कॉइन|stocks|gain)|which (stock|share|coin)s?.{0,40}(grew|rose|gained|best|most)|multibagger|kaun ?sa (stock|share)/, worst: /(worst|biggest loser|lost the most|fell the most|sabse (kharab|kam|bura)).{0,40}|which (stock|share|coin)s?.{0,30}(fell|lost)/, now: /price (of|today|now)|current price|share price|live price|(aaj|abhi).{0,20}(bhav|price|rate)|भाव/, buy: /should i (buy|sell|invest)|(buy|sell|hold) (now|today|karu|kare)|good (stock|time|buy)|khari(d|du|dna|de)|bech|kya le|ख़रीद|खरीद|बेच|recommend|\btips?\b|which.{0,20}(to|should i) buy|kya lu/,
  open: /(market|nse|exchange|bazaar|bazar|बाज़ार).{0,20}(open|close|khul|band|timing|time|hours|खुल|बंद)|(is|when).{0,20}(open|holiday)|holiday|chhutti|छुट्टी/, safe: /\bsafe\b|scam|fraud|real money|asli paisa|genuine|legit|sebi|register|legal|trust|guarantee|lose (all|my|everything)|can i lose|risk.?free|surakshit|सुरक्षित|असली पैस|सेबी/, start: /(how|kaise|कैसे).{0,24}(start|begin|shuru|invest|learn|seekh|शुरू|सीख)|i am new|i'm new|beginner|naya hoon|नया हूँ/, price: /(cost|price|fees?|plan|subscription|free|paid).{0,20}(tradomania|this|site|app)|is (it|this) free|free hai/, define: /^(what|whats|what's|explain|meaning|define|matlab)|\bkya (hai|hota|hoti)|matlab|meaning|means|क्या (है|होता|होती)|मतलब/,
  invest: /invest|put|bought|buy|had|lagaya|lagaye|lagata|daal|kharid|लगाए|लगाया|ख़रीद|worth|become|hota|hote|होते|होता|grown?|turn into|banta/};
const NAV = [['map', /\bmap\b|city|3d|नक़्शा|मैप/], ['studio', /studio|स्टूडियो/], ['five', /top (five|5)|टॉप/], ['trade', /practi[cs]e|paper trad|virtual|abhyas|अभ्यास/], ['learn', /lesson|academy|course|learn|seekh|पाठ|सीख/], ['portfolio', /portfolio|my (money|balance|holdings)|पोर्टफ़ोलियो/], ['settings', /setting|language|theme|dark mode|light mode|bhasha|भाषा/], ['plans', /plan|pricing|subscribe/], ['autopilot', /autopilot|auto pilot/], ['intelligence', /engine|evidence|intelligence/], ['discover', /discover|all stocks|list of stocks/], ['lab', /\blab\b/]];

/** Question → {kind, ...what it needs}. `ctx.last` is the name looked at before, for "and its worst fall?". */
export function read(text, panels, ctx = {}) {
  const s = norm(text); if (!s) return {kind: 'none'};
  const nm = names(s, panels), one = nm[0] || (/\b(it|its|this|that|iska|isme|uska|इसका|इसमें)\b/.test(s) && ctx.last ? {...ctx.last, i: 0} : null), P = panels[one?.market || (/crypto|coin|क्रिप्टो|कॉइन/.test(s) ? 'crypto' : 'india')] || panels.india, amt = amount(s), yrs = years(s), at = when(s, P), market = P === panels.crypto ? 'crypto' : 'india';
  const def = Object.entries(TERM).flatMap(([k, a]) => a.map(x => [k, x])).sort((a, b) => b[1].length - a[1].length).find(([, x]) => word(s, x) >= 0)?.[0];
  if (RX.bot.test(s)) return {kind: 'bot', text};
  if (RX.goal.test(s) && amt) return {kind: 'goal', amount: amt, years: yrs || 15, rate: +(s.match(/(\d+(?:\.\d+)?) ?%/)?.[1] || 12)};
  if (/crorepati|करोड़पति/.test(s)) return {kind: 'goal', amount: 1e7, years: yrs || 15, rate: 12};
  const per = RX.sip.test(s) ? amt || amount(s, true) : null;
  if (RX.sip.test(s) && (per || /sip|एसआईपी/.test(s))) return {kind: 'sip', who: one || {sym: 'INDEX', market: 'india', name: 'Nifty 50'}, amount: per || 5000, at: amt === per ? at : null, years: yrs || (at == null || amt !== per ? 10 : null)};
  if (nm.length > 1 && (RX.vs.test(s) || !amt)) return {kind: 'compare', who: nm.slice(0, 4), at, amount: amt || 10000, years: yrs};
  if (RX.safe.test(s) && !one) return {kind: 'safe'};
  if (one && RX.crash.test(s)) return {kind: 'crash', who: one};
  if (RX.crash.test(s)) return {kind: 'crash2020', market};
  if (one && amt && (RX.invest.test(s) || at != null || yrs)) return {kind: 'whatif', who: one, amount: amt, at: at ?? Math.max(0, P.dates.length - 1 - Math.round((yrs || 10) * 12))};
  if (one && at != null) return {kind: 'whatif', who: one, amount: amt || 10000, at};
  if (one && RX.buy.test(s)) return {kind: 'about', who: one, advice: true};
  if (one && RX.now.test(s)) return {kind: 'about', who: one, now: true};
  if (RX.worst.test(s)) return {kind: 'list', dir: -1, market, years: yrs || 5};
  if (RX.best.test(s)) return {kind: 'list', dir: 1, market, years: yrs || 5};
  if (RX.open.test(s)) return {kind: 'open'};
  if (RX.botinfo.test(s)) return {kind: 'botinfo'};
  if (one && !(RX.define.test(s) && def)) return {kind: 'about', who: one};
  if (RX.define.test(s) && def) return {kind: 'term', term: def};
  if (RX.buy.test(s)) return {kind: 'advice'};
  if (RX.price.test(s)) return {kind: 'plans'};
  if (RX.start.test(s)) return {kind: 'start'};
  if (amt && RX.invest.test(s)) return {kind: 'whatif', who: {sym: 'INDEX', market: 'india', name: 'Nifty 50'}, amount: amt, at: at ?? Math.max(0, panels.india.dates.length - 1 - Math.round((yrs || 10) * 12))};
  const nav = NAV.find(([, re]) => re.test(s)); if (nav) return {kind: 'nav', to: nav[0]};
  if (def) return {kind: 'term', term: def};
  return {kind: 'unknown'};
}
/** Monthly amount that reaches `goal` in `years` at `rate`% a year. */
export function monthlyFor(goal, years, rate) { const n = Math.round(years * 12), r = rate / 1200; return r ? goal * r / ((1 + r) ** n - 1) / (1 + r) : goal / n; }
/** Names whose words begin with what is being typed, best first. */
export function complete(prefix, panels, n = 3) {
  const s = norm(prefix).split(' ').pop(); if (s.length < 2) return [];
  const out = [];
  for (const [market, P] of Object.entries(panels)) for (const r of P?.syms || []) { const all = [r.sym.toLowerCase(), ...r.name.toLowerCase().split(' '), ...(ALIAS[r.sym] || [])]; const k = all.findIndex(a => a.startsWith(s)); if (k >= 0) out.push({sym: r.sym, market, name: r.name, k: r.sym.toLowerCase() === s ? -1 : k}); }
  if ('nifty'.startsWith(s)) out.push({sym: 'INDEX', market: 'india', name: 'Nifty 50', k: -1});
  return out.sort((a, b) => a.k - b.k || a.name.length - b.name.length).slice(0, n);
}
