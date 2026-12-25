// The help bot's brain: turns a message (English, Hindi or Hinglish) into one thing to do, and does the sums. It adds
// company results, price tables, calculators, practice orders, settings and site checks to what core/ask.js reads.
// The chat that shows the work is ui/helpbot.js. Pure: no page code, no storage, no network.
import {norm} from './studio.js';
import {read, names, amount, years, when} from './ask.js';
import {fillCosts} from './fin.js';
import {kbFind} from '../content/helpkb.js';

// ---------------------------------------------------------------- numbers and the part each one plays
const UNIT = {k: 1e3, thousand: 1e3, hazaar: 1e3, hazar: 1e3, 'हज़ार': 1e3, 'हजार': 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, 'लाख': 1e5, crore: 1e7, crores: 1e7, cr: 1e7, 'करोड़': 1e7};
const NUM = new RegExp(`(?<![\\w.])(\\d+(?:\\.\\d+)?)(?: ?(${Object.keys(UNIT).sort((a, b) => b.length - a.length).join('|')})(?![a-z\\u0900-\\u097f]))?( ?%)?`, 'g');
const ROLE = [['stop', /stop\S*|\bsl\b|स्टॉप\S*/g], ['target', /target|\btp\b|take profit|टारगेट/g], ['risk', /risk\w*|lose|max loss|जोखिम/g], ['cap', /capital|account|balance|budget|i have|paas|पास/g],
  ['buy', /buy\w*|bought|purchased?|entry|enter\w*|kharid\w*|khareed\w*|liya|liye|ख़रीद\S*|खरीद\S*|लिया|लिए/g], ['sell', /sell\w*|sold|exit\w*|bech\w*|बेच\S*/g]];
const roleIn = (txt, first) => { let best = null; for (const [k, re] of ROLE) for (const m of txt.matchAll(re)) if (!best || (first ? m.index < best.i : m.index > best.i)) best = {k, i: m.index}; return best?.k || null; };
/** "100 shares bought at 250, sold at 262" → {qty: 100, buy: 250, sell: 262, rest: []}. Works with Hindi word order too. */
export function roles(text) {
  const s = norm(text).replace(/₹|\brs\.? ?/g, ''), hits = [...s.matchAll(NUM)].map(m => ({v: +m[1] * (UNIT[m[2]] || 1), pct: !!m[3], i: m.index, e: m.index + m[0].length})), out = {rest: []};
  hits.forEach((h, n) => {
    const before = s.slice(n ? hits[n - 1].e : 0, h.i), after = s.slice(h.e, hits[n + 1]?.i ?? s.length);
    if (/^ ?(years?|yrs?|months?|saal|mahin|din|days?|साल|मही|दिन)/.test(after)) return;
    if (/^ ?(shares?|qty|quantity|units?|stocks?|coins?|nos|शेयर)/.test(after) || /(qty|quantity) ?(of|is|:)? ?$/.test(before)) { if (out.qty == null) { out.qty = h.v; return; } }
    const post = /^ ?(rupaye|rupees?|rupay)? ?(par|pe|mein|me|ka|ke|ki|पर|में|का|के)(?= )/.test(after), k = post ? roleIn(after, true) || roleIn(before) : roleIn(before) || roleIn(after, true);
    if (k && out[k] == null) { out[k] = h.v; if (h.pct) out[k + 'Pct'] = true; } else out.rest.push(h.v);
  });
  return out;
}

// ---------------------------------------------------------------- what is being asked
const RX = {
  pnl: /\bp ?(&|and|n|\/) ?l\b|\bpnl\b|profit|\bloss(es)?\b|revenue|\bsales\b|turnover|\bresults?\b|earnings|\bincome\b|balance ?sheet|net ?worth|\bdebts?\b|cash ?flow|financials?|fundamentals?|quarter|annual report|मुनाफ|लाभ|घाट|नुकसान|नतीज|आय(?![\u0900-\u097f])|बिक्री|munaf|nuksan|kamai|natij|natee|\bkarz|क़र्ज़|कर्ज/,
  data: /trading data|price (data|history|chart)|histor|(past|old) prices?|\bdata\b|\bohlc\b|\bvolume\b|download|\bcsv\b|excel|\bcharts?\b|monthly price|all prices|डेटा|इतिहास|पुराने भाव|चार्ट|itihas/,
  quarter: /quarter|\bq[1-4]\b|timahi|तिमाही/, sheet: /balance ?sheet|net ?worth|\bdebts?\b|cash ?flow|\bkarz|क़र्ज़|कर्ज/, whatif: /\bif i\b|\bagar\b|\bhad (put|bought|invest)|lagaya|lagaye|lagata|\binvest(ed)?\b|अगर|लगाए|लगाया/,
  ask: /should|what if|\bagar\b|\bif i\b|would|\bhota\b|होता|chahiye|चाहिए|\bkya main\b|when to|\bwhy\b|how (to|do|can)|kaise|कैसे|was|bought|kharida|ख़रीदा|खरीदा/,
  cmd: /^(please |pls |zara )?(place |put )?(an? )?((practi[cs]e|paper|virtual|demo)[ -]?)?(trade|order|buy|sell|kharid\w*|bech\w*|ख़रीद\S*|खरीद\S*|बेच\S*|close|exit|square off)(?![a-z])|practi[cs]e|paper (trade|trading|buy|sell|order)|virtual|abhyas|अभ्यास|(kharido|kharid (do|lo|le)|le lo|bech (do|dijiye)|becho|ख़रीदो|खरीदो|(ख़रीद|खरीद) (लो|दो)|बेचो|बेच दो)(?![a-z\u0900-\u097f])/,
  sell: /\bsell|\bbech|बेच|\bclose\b|\bexit\b|square off/, mine: /(\bmy|\bmera|\bmeri|\bmere|मेरा|मेरी|मेरे|show|dikha|दिखा|cancel|check).{0,24}(balance|portfolio|positions?|holdings?|trades?\b|orders?\b|practice (account|money)|virtual money|accounts?\b|खात|सौदे|ऑर्डर|पोर्टफ|बैलेंस)/,
  now: /price|rate|\blive\b|\bnow\b|today|\babhi\b|\baaj\b|bhav|भाव|kitne ka|कितने का|quote|दाम/, trouble: /(not|isn'?t|aren'?t|doesn'?t|don'?t|won'?t|can'?t|cannot|nahi|nahin|नहीं|stuck|error|broken|hang|freez|slow|blank|issue|problem|crash|bug|gadbad|दिक़्क़त|दिक्कत|समस्या)/,
  site: /(site|website|page|app\b|chart|screen|button|login|log in|sign in|menu|animation|load|open|khul|work|chal|refresh|update|पेज|साइट|खुल|चल|लोड)/
};
const SET = [
  [/hinglish|हिंग्लिश/, {lang: 'hl'}], [/\bhindi\b|हिंदी|हिन्दी/, {lang: 'hi'}], [/\benglish\b|angrezi|अंग्रेज़ी|अंग्रेजी|इंग्लिश/, {lang: 'en'}]];
const LESSON = [['stoploss', /stop/], ['riskreward', /reward|\br\b/], ['candles', /candle|chart|कैंडल/], ['volatility', /volatil/], ['orders', /order|ऑर्डर/], ['simulation', /simulat|monte/], ['mistakes', /mistake|galti|ग़लत|गलत/], ['target', /target/], ['crypto', /crypto|coin|क्रिप्टो/], ['pnl', /p ?& ?l|pnl|profit|मुनाफ/], ['buysell', /buy|sell|kharid|bech/], ['stock', /stock|share|शेयर|basic|start|shuru/]];
const nameOf = m => m && m[1].replace(/\s+(hai|है|please|ok|okay|now|se|from now.*)$/i, '').trim().slice(0, 24);
/** Close spellings: "relaince", "infosis", "yes bnk". Only used when nothing matched exactly. */
export function nearName(text, panels) {
  const s = norm(text).replace(/'s\b/g, '').replace(/[^a-z0-9& ]/g, ' ').split(' ').filter(Boolean), cand = [];
  for (const [market, P] of Object.entries(panels)) for (const r of P?.syms || []) for (const a of new Set([r.name.toLowerCase(), r.name.toLowerCase().split(' ')[0], r.sym.toLowerCase()])) if (a.length >= 5) cand.push({a, sym: r.sym, market, name: r.name});
  let best = null;
  for (let i = 0; i < s.length; i++) for (const w of [s[i], s[i + 1] ? s[i] + ' ' + s[i + 1] : '']) {
    if (w.length < 5) continue;
    for (const c of cand) { if (c.a[0] !== w[0] || Math.abs(c.a.length - w.length) > 2 || COMMON.has(w)) continue; const d = dist(w, c.a), max = c.a.length >= 8 ? 2 : 1; if (d <= max && (!best || d < best.d)) best = {...c, d}; }
  }
  return best ? {sym: best.sym, market: best.market, name: best.name, guess: true} : null;
}
const COMMON = new Set('share shares stock stocks price prices chart charts money trade trades trading market power india indian total title bank banks history years profit indigo'.split(' '));
function dist(a, b) {   // letters added, dropped, changed or swapped with a neighbour
  const d = Array.from({length: a.length + 1}, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); }
  return d[a.length][b.length];
}

const SECTOR = [[/\bbank(s|ing)?\b|बैंक/, 'Banks'], [/\bpharma|\bmedicine|\bdrug|दवा|फार्मा/, 'Pharma'], [/\bit\b(?= (stocks?|shares?|companies|sector))|software|\btech\b|आईटी/, 'IT'], [/\bauto(mobile)?s?\b|\bcar\b|गाड़ी|ऑटो/, 'Auto'], [/\bfmcg\b|एफएमसीजी/, 'FMCG'], [/\bmetals?\b|\bsteel\b|\bmining\b|धातु/, 'Metals & Mining'], [/\bpower\b|electricity|बिजली/, 'Power'], [/\binsurance\b|बीमा/, 'Insurance'], [/\bfinance\b|\bnbfcs?\b|\bfinancials?\b/, 'Financials'], [/\bhospitals?\b|healthcare/, 'Healthcare'], [/\benergy\b|\boil\b/, 'Energy'], [/\bdefen[cs]e\b|capital goods|engineering/, 'Capital Goods'], [/\bconsumer\b/, 'Consumer'], [/\bcement\b|\bpaints?\b|materials/, 'Materials'], [/real ?(estate|ty)/, 'Realty'], [/\btelecom\b/, 'Telecom']];
const OF_A_SHARE = ['pe', 'roe', 'dividend', 'mcap', 'split', 'buyback', 'promoter', 'facevalue'];   // "its P/E" is about the last company; "is this data real" is not
/** "25*4", "1 + 1 =": plain sums, worked out here. null when it is not one. */
export function sum(text) {
  const s = String(text).replace(/[=\s,]/g, '').replace(/[x×]/g, '*').replace(/÷/g, '/'); if (!/^-?\d+(\.\d+)?([-+*/]\d+(\.\d+)?)+$/.test(s)) return null;
  const k = s.match(/^-?\d+(\.\d+)?|[-+*/]|\d+(\.\d+)?/g), out = [+k[0]];
  for (let i = 1; i < k.length; i += 2) { const v = +k[i + 1]; if (k[i] === '*') out.push(out.pop() * v); else if (k[i] === '/') out.push(out.pop() / v); else out.push(k[i] === '-' ? -v : v); }
  const r = out.reduce((a, b) => a + b, 0); return Number.isFinite(r) ? +r.toPrecision(12) : null;
}
/** Message → {kind, ...}. ctx: {last: the name talked about, demo: [{sym, name}], want: what the bot just asked a name for}. */
export function understand(text, panels, ctx = {}) {
  const raw = String(text || '').trim(), s = norm(raw).replace(/[?.!।]+$/, ''); if (!s) return {kind: 'none'};
  let m;
  // ---- names and small talk
  if (/(change|edit|badal).{0,10}(my|mera) (name|naam)|(my|mera) (name|naam).{0,10}(change|badal)/.test(s)) return {kind: 'myname'};
  if (/what('?s| is) your name|who are you|are you (an? )?(human|robot|ai|bot|real|person)|(tum|aap) kaun|(tumhara|aapka) naam kya|कौन हो|(आपका|तुम्हारा) नाम क्या/.test(s)) return {kind: 'who'};
  m = raw.match(/(?:\bcall you|\bname you|\byour (?:new )?name (?:is|to|will be|should be)|\brename (?:yourself|you|the bot)(?: to| as)?|(?:tumhara|aapka) naam|(?:आपका|तुम्हारा) नाम)\s+["“']?([^\s"”'?.!,][^"”'?.!,]{0,30})/i); if (m) return {kind: 'rename', name: nameOf(m)};
  if (/(change|new) (your|the bot'?s?|bot) name|rename|(aapka|tumhara|bot ka) naam badl|नाम बदल/.test(s)) return {kind: 'rename'};
  m = raw.match(/(?:\bmy name is|\bcall me|\bmera naam|मेरा नाम)\s+["“']?([^\s"”'?.!,][^"”'?.!,]{0,30})/i); if (m) return {kind: 'myname', name: nameOf(m)};
  if (/^(hi+|hello+|hey+|yo|hola|namaste|namaskar|good (morning|evening|afternoon)|नमस्ते|हैलो|हाय)\b.{0,14}$|^(नमस्ते|हैलो|हाय)/.test(s)) return {kind: 'hello'};
  if (/^(thanks?|thank you|thx|shukriya|dhanyavaad|dhanyawad|धन्यवाद|शुक्रिया)|^(ok|okay|great|nice|cool|good|badhiya|theek hai|ठीक है)$/.test(s)) return {kind: 'thanks'};
  if (/what (can|do) you do|what can i ask|^(help|help me|madad|मदद)( karo| करो| please)?$|kya kya kar|kya kar sakt|क्या कर सकत/.test(s)) return {kind: 'can'};
  if (/^(bye|goodbye|good night|see you|tata|alvida|chalo bye|अलविदा|बाय)$/.test(s)) return {kind: 'say', id: 'bye'};
  if (/^(how are you|how r u|kaise ho|kaisa hai|kya haal|कैसे हो|क्या हाल).{0,12}$/.test(s)) return {kind: 'say', id: 'fine'};
  if (/\bjoke\b|chutkula|चुटकुला|i am bored|i'm bored|bore ho/.test(s)) return {kind: 'say', id: 'joke'};
  if (/^i (love|like) (you|this)|pyaar|प्यार करता/.test(s)) return {kind: 'thanks'};
  if (/useless|stupid|idiot|worst bot|bekar|bekaar|bakwas|pagal|बेकार|बकवास|you don'?t (help|work|understand)|not helpful/.test(s)) return {kind: 'say', id: 'sorry'};
  if (/(don'?t|dont|do not|cannot|can'?t|cant) understand|confus|samajh (nahi|nhi)|समझ नहीं|explain like i|i am (new|a beginner)|total beginner/.test(s) && s.split(' ').length <= 7) return {kind: 'ask', do: {kind: 'start'}};
  if ((m = sum(s)) != null) return {kind: 'calc', what: 'plain', text: raw.replace(/[=?\s]+$/, ''), v: m};
  // ---- the site itself
  const short = s.split(' ').length <= 3;
  if (/language|bhasha|भाषा|(speak|talk|reply|answer|bolo|baat|batao|likho|switch|change|make|use|बोलो|बात|बताओ|कर दो|kar do|mode)/.test(s) || short) { const l = SET.find(([re]) => re.test(s)); if (l) return {kind: 'set', patch: l[1]}; if (/language|bhasha|भाषा/.test(s)) return {kind: 'settings', only: 'lang'}; }
  if ((m = s.match(/\b(dark|light)\b.{0,12}(mode|theme|colou?r)|(mode|theme).{0,12}\b(dark|light)\b/))) return {kind: 'set', patch: {theme: m[1] || m[4]}};
  if ((m = s.match(/\b(beginner|intermediate|elite|advanced)\b.{0,10}(level|mode)|(level|mode).{0,14}\b(beginner|intermediate|elite|advanced)\b/))) return {kind: 'set', patch: {mode: (m[1] || m[4]).replace('advanced', 'elite')}};
  if (/(stop|reduce|turn off|remove|less|no|band|kam|बंद|कम).{0,20}(animation|motion|movement|एनिमेशन)|animations? (off|band|kam)/.test(s)) return {kind: 'set', patch: {motion: 'reduced'}};
  if (/(turn on|start|more|enable|chalu|चालू).{0,20}(animation|motion|एनिमेशन)|animations? (on|chalu)/.test(s)) return {kind: 'set', patch: {motion: 'full'}};
  if (/\bsettings?\b|सेटिंग|theme|\blevel\b/.test(s) && !/support level/.test(s)) return {kind: 'settings'};
  if (/(delete|clear|erase|wipe|remove|mita|मिटा).{0,16}(data|everything|sab kuch|डेटा)|(delete|erase|remove|close).{0,6} (my |mera )?account/.test(s)) return {kind: 'mydata', wipe: true};
  if (/(download|export|backup|save|copy).{0,14}(my|mera|all my|मेरा).{0,8}(data|everything|डेटा)|(mera|मेरा) (data|डेटा)|(my) data( download| export| copy)/.test(s)) return {kind: 'mydata'};
  // ---- names: shares and coins, the demo market, then close spellings
  let nm = names(s, panels); const demo = !nm.length && ctx.demo ? names(s, {demo: {syms: ctx.demo}}).filter(x => x.sym !== 'INDEX') : [];
  if (!nm.length && !demo.length) { const g = nearName(s, panels); if (g) nm = [g]; }
  const pron = /\b(it|its|this|that|iska|iske|iski|isme|uska|uske|uski)\b|इसका|इसके|इसकी|इसमें|उसका/.test(s), topic = kbFind(s)?.id, one = nm[0] || demo[0] || (pron && (!topic || OF_A_SHARE.includes(topic)) && ctx.last) || null, noStop = s.replace(/stop.?loss(es)?|स्टॉप.?लॉस/g, ' '), pnl = RX.pnl.test(noStop), data = RX.data.test(s), yrs = years(s), R = roles(s);
  const crypto = one?.market === 'crypto' || /crypto|coin|usdt|\bbtc\b|क्रिप्टो|कॉइन/.test(s), market = crypto ? 'crypto' : 'india', company = one && one.market !== 'demo';
  if (!nm.length && !demo.length && (/\bfree\b|muft|मुफ़्त|मुफ्त|subscription|\bpaid\b/.test(s) || /(site|website|tradomania|bot).{0,14}(price|cost|fees?)\b/.test(s)) && !/free ?(fall|float)|charges|brokerage/.test(s)) return {kind: 'ask', do: {kind: 'plans'}};
  if (one && /\b(ceo|founder|founded|owner|owns|chairman|headquarters?|employees|promoters?)\b|malik|मालिक/.test(s)) return {kind: 'unknown', who: one};
  const cmd = RX.cmd.test(s) && !RX.ask.test(s) && !pnl && !data, order = cmd && one && one.sym !== 'INDEX';
  if (ctx.want && one && s.split(' ').length <= 5 && !pnl && !data) return {...ctx.want, who: one};
  // ---- calculators (an order such as "practice buy 100 USDT of bitcoin, stop 5%" is not a sum)
  if (!order) {
    const lots = [...s.matchAll(/(\d+(?:\.\d+)?) ?(?:shares?|units?|qty|coins?|शेयर)? ?(?:at|@|x|for|par|pe) ?₹?(\d+(?:\.\d+)?)/g), ...s.matchAll(/(\d+(?:\.\d+)?) ?(?:shares?|units?|शेयर) ?₹?(\d+(?:\.\d+)?) ?(?:par|pe|mein|पर|में)/g)].map(x => ({qty: +x[1], price: +x[2]}));
    if (/averag|\bavg\b|औसत/.test(s) && lots.length > 1) return {kind: 'calc', what: 'avg', lots, market};
    if (/\btax|टैक्स/.test(s) && !/brokerage|charges/.test(s)) {
      const g = R.qty && R.buy && R.sell ? (R.sell - R.buy) * R.qty : amount(s, true) ?? R.rest.find(x => x >= 100);
      if (g != null) return {kind: 'calc', what: 'tax', gain: g, market, long: /long.?term|more than (a|one|1) year|over (a|one|1) year|saal se (zyada|upar)/.test(s) || (yrs != null && yrs > 1) ? true : /short.?term|month|mahin|same day/.test(s) && !(yrs >= 1) ? false : null};
    }
    if ((m = s.match(/(?:lose|lost|loss of|fell|falls?|down|drops?|gira|gir) (\d+(?:\.\d+)?) ?%.{0,40}(?:recover|get back|break ?even|wapas)/))) return {kind: 'calc', what: 'recover', p: +m[1]};
    if ((m = s.match(/(?:recover|get back|bharpai|break ?even|वसूल).{0,40}?(\d+(?:\.\d+)?) ?%|(\d+(?:\.\d+)?) ?% ?(?:loss|fall|drop|girawat|gira\w*|nuksan).{0,40}(?:recover|get back|bharpai|break ?even|wapas|वसूल)/))) return {kind: 'calc', what: 'recover', p: +(m[1] || m[2])};
    if (R.buy && R.stop && (R.risk || R.cap || /how many|size|quantity|kitne|कितने/.test(s))) return {kind: 'calc', what: 'size', entry: R.buy, stop: R.stop, target: R.target || null, risk: R.risk || null, riskPct: !!R.riskPct, cap: R.cap || null, market};
    if (R.buy && R.stop && R.target) return {kind: 'calc', what: 'rr', entry: R.buy, stop: R.stop, target: R.target, market};
    if (R.qty && (R.buy || R.rest.length) && /charge|brokerage|\bfees?\b|\bcosts?\b|profit|p ?& ?l|\bloss\b|शुल्क|मुनाफ|fayda|फ़ायदा|bacha|milega|net\b|sold|sell|bech|बेच/.test(s)) { const l = [...R.rest]; const buy = R.buy ?? l.shift(), sell = R.sell ?? l.shift() ?? null; return {kind: 'calc', what: 'trade', qty: R.qty, buy, sell, market, product: /intraday|same day|\bmis\b|usi din|इंट्राडे/.test(s) ? 'intraday' : 'delivery'}; }
    if ((m = s.match(/(\d+(?:\.\d+)?) ?% (?:of|ka) ?₹?(\d+(?:\.\d+)?)/))) return {kind: 'calc', what: 'pctof', p: +m[1], v: +m[2]};
    if (!one && (m = s.match(/₹?(\d+(?:\.\d+)?) ?(?:to|se|→|से) ?₹?(\d+(?:\.\d+)?)(?! ?%)/)) && /%|percent|change|cagr|pratishat|प्रतिशत|badha|gira|grew|grow|rise|fall|return/.test(s) && +m[1] > 0) return {kind: 'calc', what: 'pct', from: +m[1], to: +m[2], years: yrs};
    if (!one && yrs && (m = s.match(/(\d+(?:\.\d+)?) ?%/)) && amount(s, true) && !/\bsip\b|month|mahin|मही/.test(s)) return {kind: 'calc', what: 'grow', amount: amount(s, true), rate: +m[1], years: yrs};
  }
  // ---- practice trading
  if (/(reset|restart|start over|fresh start|zero se|dobara shuru).{0,24}(account|practice|balance|portfolio|money)|(add|more|get|need|give me).{0,12}(practice|virtual|demo) (money|balance|cash|funds)|(practice|account|portfolio).{0,14}reset/.test(s)) return {kind: 'reset', market: /demo/.test(s) ? 'demo' : 'crypto'};
  if (cmd && RX.sell.test(s) && /\ball\b|\beverything\b|\bmy\b|\bclose\b|\bexit\b|square|\bsab\b|poora|सब|मेरा/.test(s)) return one ? {kind: 'close', who: one} : {kind: 'port'};
  if (cmd && (one || /trade|order|practi|abhyas|अभ्यास|paper|virtual/.test(s)) && !(RX.mine.test(s) && !one)) {
    if (!one) return {kind: 'trade'};
    if (one.market === 'india') return {kind: 'noindia', who: one};
    const lv = (re, before) => { const x = s.match(re); if (x) return {v: +x[1], pct: !!x[2]}; const y = before && s.match(before); return y ? {v: +y[1], pct: true} : null; };   // "stop loss 5%" or "5% stop loss"
    const rest = s.replace(/\d+(\.\d+)? ?(%|percent)( ka| का)? ?(stop.?loss|stop\b|sl\b|target|tp\b|take profit|profit|स्टॉप|टारगेट)/g, ' ').replace(/(stop.?loss|\bstop\b|\bsl\b|स्टॉप.?लॉस|स्टॉप|target|\btp\b|take profit|टारगेट|\blimit\b)( at| of| price| par| pe)? ?\$?\d+(\.\d+)?( ?%| ?percent)?/g, ' ');
    const amt = rest.match(/\$ ?(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?) ?(?:usdt|usd|dollars?|\$|डॉलर|worth|ka\b|ki\b|ke\b|का|की|के)/), inr = /₹|\b(rs|inr|rupees?|rupaye|rupay)\b|रुप/.test(rest), q = !inr && rest.match(/(?<![\w.])(\d+(?:\.\d+)?)(?! ?(?:usdt|usd|dollar|%|\$))/);
    return {kind: 'trade', side: RX.sell.test(s) ? 'sell' : 'buy', who: one, amount: amt && !inr ? +(amt[1] || amt[2]) : null, inr, qty: !amt && q ? +q[1] : null, sl: lv(/(?:stop.?loss|\bstop\b|\bsl\b|स्टॉप.?लॉस|स्टॉप)(?: at| of| price| par| pe)? ?\$?(\d+(?:\.\d+)?)( ?%| ?percent)?/, /(\d+(?:\.\d+)?) ?(?:%|percent)(?: ka| का)? ?(?:stop|sl\b|स्टॉप)/), tp: lv(/(?:target|\btp\b|take profit|टारगेट)(?: at| of| price| par| pe)? ?\$?(\d+(?:\.\d+)?)( ?%| ?percent)?/, /(\d+(?:\.\d+)?) ?(?:%|percent)(?: ka| का)? ?(?:target|tp\b|take profit|profit|टारगेट)/), limit: lv(/\blimit(?: at| of| price)? ?\$?(\d+(?:\.\d+)?)/)?.v || null};
  }
  if ((RX.mine.test(s) || /\b(my|meri|mera)\b.{0,12}(p ?& ?l|pnl|profit|loss|money|paisa)|मेरा मुनाफ/.test(s) && !/lost|losing|recover|withdraw|deposit|nikal|lose/.test(s)) && !one && !kbFind(s)) return {kind: 'port'};
  if (/^(i want to |mujhe |main )?(buy|sell|trade|kharidna|bechna)( hai| something)?$/.test(s)) return {kind: 'trade'};
  if (/\bi (have |had )?(bought|sold|placed|bought).{0,40}(can'?t|cannot|cant|not|nahi).{0,10}(see|find|show|dikh)|where (is|are) my (trade|order|position|coin|bitcoin)/.test(s)) return {kind: 'port'};
  const age = s.match(/\b(?:i am|i'm|im|main|mai|age|umar)\b.{0,8}?\b(\d{1,2})\b(?! ?(%|lakh|k\b|rs|rupee|shares?|coins?|thousand))/); if (age && +age[1] < 18 && !one) return {kind: 'kb', id: 'minor', who: null};
  if (!one) for (const [re, id] of SECTOR) if (re.test(s) && /\b(stocks?|shares?|companies|sector|list)\b|शेयर|कंपनि/.test(s) && !/\bbank ?nifty|difference|what is|kya hai/.test(s)) return {kind: 'sector', sector: id};
  if (!one && (m = s.match(/(?:stocks?|shares?|शेयर).{0,16}(?:under|below|less than|cheaper than|se kam|से कम|se neeche) ?₹? ?(\d+)|(?:under|below|less than) ?₹? ?(\d+).{0,12}(?:stocks?|shares?|शेयर)|(\d+) ?(?:rs|rupees|₹|rupaye|रुपये)? ?(?:se kam|से कम|se neeche|ke andar).{0,14}(?:stocks?|shares?|शेयर)/))) return {kind: 'sector', under: +(m[1] || m[2] || m[3])};
  if (/(companies|stocks|shares).{0,16}(grew|grow|growing|increas).{0,14}every (year|quarter)/.test(s)) return {kind: 'rank', by: 'growth', dir: -1};
  if (/\b(bank|fin|it|next|midcap|auto|pharma) ?nifty\b|\bnifty (bank|it|next|midcap|auto|pharma)\b/.test(s) && !/\b(tips?|calls?)\b|option/.test(s)) return {kind: 'kb', id: 'sensex', who: null};
  // ---- company results and price history
  const wi = !/\bdata\b|results?|history|डेटा/.test(s) && RX.whatif.test(s) && (amount(s) || when(s, panels[one?.market] || panels.india) != null);
  const Pw = panels[one?.market], from = Pw ? when(s, Pw) : null, since = from == null ? null : (Pw.dates.length - 1 - from) / 12;   // "Titan data from 2015"
  if (company && (pnl || data) && !wi) {
    // only the bare word "data" about a company: show both its results and its prices
    const bare = data && !pnl && one.market === 'india' && one.sym !== 'INDEX' && !RX.data.test(s.replace(/\bdata\b|डेटा/g, ' ').replace(/download/g, ' ')) && !/(trading|price|chart|volume) data/.test(s);
    if (pnl && nm.filter(x => x.sym !== 'INDEX').length > 1) return {kind: 'pnlcmp', who: nm.filter(x => x.sym !== 'INDEX').slice(0, 4)};
    if (!(nm.length > 1)) return {kind: 'company', who: one, pnl: pnl || bare, data, years: yrs ? Math.max(1, Math.min(14, Math.round(yrs))) : since ? Math.max(1, Math.ceil(since)) : 5, quarter: RX.quarter.test(s), sheet: RX.sheet.test(s)};
  }
  if (!one && /\b(which|top|highest|most|biggest|largest|best|lowest|least|fastest|sabse|kaun)\b|सबसे|कौन/.test(s) && /profit|revenue|sales|\bdebts?\b|earning|\bloss|munaf|\bkarz|मुनाफ|क़र्ज़|कर्ज|बिक्री/.test(noStop) && !/invest|coin|crypto|\bbot\b/.test(s)) return {kind: 'rank', by: /\bdebts?\b|\bkarz|क़र्ज़|कर्ज/.test(s) ? 'debt' : /revenue|sales|बिक्री/.test(s) ? 'rev' : /grow|badh|fast|बढ़/.test(s) ? 'growth' : 'np', dir: /lowest|least|\bkam\b|\bloss/.test(noStop) ? 1 : -1};
  // ---- things to show inside the chat
  if (/\bnews\b|headline|khabar|ख़बर|खबर|समाचार/.test(s)) return {kind: 'news', who: one};
  if (/\b3d\b|\bmap\b|heat ?map|market city|नक़्शा|नक्शा|मैप/.test(s)) return {kind: 'map', who: company ? one : null, at: when(s, panels.india)};
  if (one?.market === 'crypto' && nm.length === 1 && RX.now.test(s) && !/should|buy|sell|khari|bech/.test(s) && when(s, panels.crypto) == null) return {kind: 'live', who: one};
  if (!one && /(crypto|coins?|live|क्रिप्टो).{0,18}(prices?|rates?|bhav|भाव)|live (crypto|market)/.test(s)) return {kind: 'live'};
  if (/lesson|teach|padha|sikha|\bsikhe|\bsikhna|\bseekh|how (do i|to|can i) learn|सिखा|सीख|पढ़ा|academy|course|quiz|पाठ/.test(s)) return {kind: 'lesson', id: LESSON.find(([, re]) => re.test(s))?.[0] || null};
  if (/(list|all|which|how many|kaun|kitne|सभी|कौन).{0,20}(stocks|shares|companies|coins|names|कंपनि|शेयर).{0,24}(have|cover|available|here|site|there|hain|hai|हैं)|^(show )?(all|list of|list) (the )?(stocks|companies|shares|coins)/.test(s)) return {kind: 'names', market};
  if (/\b(sign|log) ?(in|up|on)\b|\blogin\b|\bsignup\b|forg[oe]t.{0,12}password|password.{0,6}(bh[uo]+l|yaad nahi)|(reset|change) (my )?password|साइन इन|लॉग इन|पासवर्ड/.test(s) && !/broker|demat|bank|otp/.test(s)) return {kind: 'signin'};
  if (/\brefund|how (do i|to|can i|much (do i|to)) pay\b|\bsubscri|\bpayment (method|fail|option)|रिफंड|सब्सक्रिप्शन/.test(s) && !one) return {kind: 'ask', do: {kind: 'plans'}};
  if (/\b(delivery|intraday)\b/.test(s) && /charge|brokerage|\bfees?\b|शुल्क/.test(s) && !/\d/.test(s) && !one) return {kind: 'ask', do: {kind: 'term', term: 'costs'}};
  if (/what happened in 2020/.test(s)) return {kind: 'ask', do: {kind: 'crash2020'}};
  if (/(best|your|the|this|does).{0,12}\bbot\b.{0,16}(profit|work|money|good|earn|kama)|(show|which).{0,10}best bot|bot.{0,10}(profit|paisa) (kama|deta)|\b(bots?|robot|autopilot)\b.{0,8}\b(se|make|makes|earn|give)\b.{0,16}(pais|money|profit|kama|munaf|income|rich)|(बॉट|रोबोट).{0,14}(पैस|कमा|मुनाफ)/.test(s) && !/\b(buy|test|sell)s?\b/.test(s)) return {kind: 'ask', do: {kind: 'botinfo'}};
  if (/(which|kaun ?sa|konsa).{0,16}(coin|crypto|share|stock).{0,14}(will|explode|moon|double|badhega|jayega)|(kahan|kaha|kidhar) (lagau|lagaun|invest)/.test(s)) return {kind: 'ask', do: {kind: 'advice'}};
  if (/\b(stocks?|shares?|options?|trade|call)\b.{0,12}\b(for|to buy) (tomorrow|today|this week|monday|intraday)|\b(kal|aaj) (ke liye|kaun sa|konsa|kya kharid)|\b(best|top)\b.{0,12}\b(shares?|stocks?|coins?|crypto)\b.{0,14}\b(next|coming|agle|202[789])\b|multibagger|\bsab ?se (acch?a|achh?a|badhiya|best) (share|stock|coin|crypto)|(सबसे अच्छा|सबसे बढ़िया) (शेयर|स्टॉक|कॉइन)|\b(option|stock|share|intraday|trading|nifty|btst) (tips?|calls?)$|\b(give|send) me (a |some )?(tips?|calls?)\b|(शेयर|स्टॉक) (बताओ|बताइए|बताएँ)|टिप/.test(s)) return {kind: 'ask', do: {kind: 'advice'}};
  const a = read(s, panels, {last: one ? ctx.last : null}), kb = kbFind(s), strong = !(kb?.id === 'today' && !yrs) && kb?.id !== 'crash2008' && (['sip', 'goal', 'list', 'bot'].includes(a.kind) || (one && ['whatif', 'compare', 'crash'].includes(a.kind)) || (a.kind === 'about' && a.advice));
  if (a.kind === 'bot') return {kind: 'bot', text: raw};
  if (RX.trouble.test(s) && RX.site.test(s) && !strong && !(kb && kb.len > 6)) return {kind: 'fix', who: company ? one : null};
  if (kb && !strong) return {kind: 'kb', id: kb.id, who: company && one.sym !== 'INDEX' ? one : null};
  if (nm[0]?.guess && a.kind === 'unknown') return {kind: 'ask', do: {kind: 'about', who: nm[0]}, guess: nm[0]};
  if (a.kind === 'nav') return {map: {kind: 'map'}, studio: {kind: 'botask'}, lab: {kind: 'botask'}, five: {kind: 'ask', do: {kind: 'botinfo'}}, trade: {kind: 'trade'}, learn: {kind: 'lesson', id: null}, portfolio: {kind: 'port'}, settings: {kind: 'settings'}, plans: {kind: 'ask', do: {kind: 'plans'}}, discover: {kind: 'names', market}}[a.to] || {kind: 'can'};
  if (pnl && (['unknown', 'list', 'advice', 'none', 'start'].includes(a.kind) || (a.kind === 'term' && s.length <= 5)) && !/what|kya hai|meaning|matlab/.test(s)) return {kind: 'pickname', want: {kind: 'company', pnl: true, data, years: yrs ? Math.round(yrs) : 5, quarter: RX.quarter.test(s)}};
  if (data && ['unknown', 'term'].includes(a.kind) && !/what|kya hai|meaning|matlab/.test(s)) return {kind: 'pickname', want: {kind: 'company', pnl: false, data: true, years: yrs ? Math.round(yrs) : 5}};
  if (a.kind === 'unknown' || a.kind === 'none') return RX.trouble.test(s) && !demo.length ? {kind: 'fix'} : demo.length ? {kind: 'live', who: demo[0]} : {kind: 'unknown'};
  return {kind: 'ask', do: a, ...(nm[0]?.guess ? {guess: nm[0]} : {})};
}

// ---------------------------------------------------------------- company results
const mon = d => +d.slice(0, 4) * 12 + +d.slice(5, 7);
/** The last `n` years of one company, plus its latest 12 months when four quarters in a row are known. */
export function results(row, n = 5) {
  if (!row) return null;
  const days = Object.keys(row.y).sort(), bank = !days.some(d => row.y[d].exp != null), fix = (d, v) => ({d, ...v, ...(bank ? {earned: v.nii != null && v.int != null ? +(v.nii + v.int).toFixed(2) : null, rev: null} : {})});
  const years = days.slice(-n).map(d => fix(d, row.y[d])), q = Object.keys(row.q || {}).sort(), last = q.slice(-4);
  const ok = last.length === 4 && mon(last[3]) - mon(last[0]) === 9 && last[3] > (days.at(-1) || '') && last.every(d => row.q[d].np != null), sum = f => last.every(d => row.q[d][f] != null) ? +last.reduce((a, d) => a + row.q[d][f], 0).toFixed(2) : null;
  const ttm = ok ? {d: last[3], ttm: true, rev: bank ? null : sum('rev'), pbt: sum('pbt'), np: sum('np')} : null, f = years[0], l = years.at(-1);
  return {cur: row.cur || 'INR', bank, years, ttm, quarters: q.slice(-5).map(d => ({d, ...row.q[d], ...(bank ? {rev: null} : {})})), first: days[0] || null, short: Math.max(0, n - years.length),
    lines: bank ? ['earned', 'int', 'nii', 'pbt', 'tax', 'np'] : ['rev', 'exp', 'pbt', 'tax', 'np'], times: f && l && f !== l && f.np > 0 && l.np > 0 ? l.np / f.np : null, src: [...new Set(years.map(x => x.src).filter(Boolean))], alone: years.filter(x => x.std).map(x => x.d)};
}
/** Companies ordered by one figure of their latest full year: [{sym, v, d}]. */
export function rank(all, by, dir = -1, n = 8) {
  const out = [];
  for (const [sym, row] of Object.entries(all)) {
    if (row.cur === 'USD') continue;   // dollars and rupees are never ranked together
    const ds = Object.keys(row.y).sort(), l = row.y[ds.at(-1)], b = !ds.some(d => row.y[d].exp != null);
    if (by === 'debt' && b) continue;   // a bank's deposits and borrowings are its business, not a warning
    const p = ds.length > 3 ? row.y[ds.at(-4)] : null, v = by === 'growth' ? (p && p.np > 0 && l.np > 0 ? (l.np / p.np) ** (1 / 3) - 1 : null) : by === 'rev' && b ? null : l[by];
    if (v != null) out.push({sym, v, d: ds.at(-1)});
  }
  return out.sort((x, y) => dir * (x.v - y.v)).slice(0, n);
}

// ---------------------------------------------------------------- price history
const series = (P, sym) => sym === 'INDEX' ? P.index : P.syms.find(r => r.sym === sym);
/** Calendar years from month-end prices, newest last: first and last price, highest and lowest month end, change, money traded a day. */
export function priceYears(P, sym, n = 5) {
  const r = series(P, sym), L = P.dates.length - 1; if (!r) return [];
  const from = Math.max(0, L - Math.round(n * 12)), by = {};
  for (let i = from; i <= L; i++) if (r.c[i]) { const y = P.dates[i].slice(0, 4); (by[y] ||= []).push(i); }
  const ys = Object.keys(by).sort(); let prev = null;
  return ys.map((y, k) => { const ix = by[y], c = ix.map(i => r.c[i]), open = prev ?? c[0], close = c.at(-1), tv = (r.tv || []).length ? ix.map(i => r.tv[i]).filter(Boolean) : []; prev = close; return {y, from: P.dates[ix[0]], to: P.dates[ix.at(-1)], open, close, high: Math.max(open, ...c), low: Math.min(open, ...c), chg: k || ix.length > 1 ? close / open - 1 : null, tv: tv.length ? tv.reduce((a, b) => a + b, 0) / tv.length : null, part: ix.length < 12}; });
}
/** Month-end rows for a file: [date, price, change %, average money traded a day]. */
export function priceRows(P, sym, n = 5) {
  const r = series(P, sym), L = P.dates.length - 1, out = []; if (!r) return out;
  for (let i = Math.max(0, L - Math.round(n * 12)); i <= L; i++) if (r.c[i]) out.push([P.dates[i], r.c[i], i && r.c[i - 1] ? +((r.c[i] / r.c[i - 1] - 1) * 100).toFixed(2) : null, r.tv?.[i] ?? null]);
  return out;
}

// ---------------------------------------------------------------- sums
export const TAX = {year: '2026-27', short: .2, long: .125, free: 125000, crypto: .3, cess: .04};
/** Tax on a gain made in India, before surcharge. */
export function taxOn({gain, market, long}) {
  const g = Math.max(0, gain), base = market === 'crypto' ? g * TAX.crypto : long ? Math.max(0, g - TAX.free) * TAX.long : g * TAX.short;
  return {tax: base, cess: base * TAX.cess, total: base * (1 + TAX.cess), keep: gain - base * (1 + TAX.cess)};
}
export function averageOf(lots) { const qty = lots.reduce((a, l) => a + l.qty, 0), cost = lots.reduce((a, l) => a + l.qty * l.price, 0); return {qty, cost, avg: cost / qty}; }
/** One round trip with every charge, and the selling price at which it breaks even. */
export function tradeSum({market, product, qty, buy, sell}) {
  const p = market === 'crypto' ? 'spot' : product, x = sell ?? buy, b = fillCosts({market, product: p, side: 'buy', qty, price: buy}), s = fillCosts({market, product: p, side: 'sell', qty, price: x}), costs = b.total + s.total, gross = (x - buy) * qty;
  let even = buy; for (let i = 0; i < 40; i++) even = buy + (b.total + fillCosts({market, product: p, side: 'sell', qty, price: even}).total) / qty;
  const parts = {}; for (const k of Object.keys(b)) if (k !== 'total' && b[k] + s[k] > 0) parts[k] = b[k] + s[k];
  return {buyCosts: b.total, sellCosts: s.total, costs, gross, net: gross - costs, even, parts, value: buy * qty};
}
/** How many to buy so that a stop costs no more than the risk; never more than the capital buys. */
export function sizeFor({entry, stop, risk, riskPct, cap, market}) {
  const per = entry - stop; if (!(per > 0)) return null;
  const money = risk == null ? (cap ? cap * .01 : null) : riskPct ? (cap ? cap * risk / 100 : null) : risk; if (!(money > 0)) return null;
  const f = x => market === 'crypto' ? Math.floor(x * 1e6 + 1e-6) / 1e6 : Math.floor(x + 1e-9), byRisk = f(money / per), byCap = cap ? f(cap / entry) : Infinity, qty = Math.min(byRisk, byCap);
  return {qty, per, money, value: qty * entry, loss: qty * per, capped: byCap < byRisk};
}
export const recover = p => p >= 100 ? Infinity : p / (100 - p) * 100;
export const grow = (a, rate, y) => a * (1 + rate / 100) ** y;
