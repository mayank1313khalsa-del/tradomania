// Bot Studio: turns a sentence (English, Hindi or Hinglish) into a rule the simulator in panel.js can run, and a
// rule back into words. It never guesses quietly: what it understood is listed, and what the monthly data cannot
// test is listed too. Pure: no page code, no storage.
export const DEFAULT = {votes: ['m12'], n: 5, trend: false, up: false, regime: false, size: 'equal', keep: true, cap: 0, every: 1};
export const EVERY = [1, 3, 6, 12];
const WORDS = {one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7, aath: 8, nau: 9, das: 10, barah: 12, pandrah: 15, bees: 20,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'बारह': 12, 'पंद्रह': 15, 'बीस': 20};
const DIG = '०१२३४५६७८९';
/** Lower case, Hindi digits to 0-9, and commas inside numbers removed. */
export const norm = s => String(s || '').toLowerCase().replace(/[०-९]/g, d => DIG.indexOf(d)).replace(/(\d),(?=\d)/g, '$1').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
const NUM = `(\\d+|${Object.keys(WORDS).join('|')})`;
export const toNum = w => WORDS[w] ?? +w;

// what people ask for that month-end prices cannot test; each has its own plain reason on the page
export const CANT = [
  ['stop', /stop.?loss|\bstop\b|trailing|स्टॉप/], ['intraday', /intraday|scalp|\d+ ?min|minute|hourly|same day|day trad|इंट्राडे|मिनट/],
  ['options', /option|f&o|\bfno\b|futures|\bcall\b|\bput\b|straddle|ऑप्शन|फ्यूचर/], ['short', /\bshort (sell|the|stocks)|short.?sell|शॉर्ट/], ['leverage', /leverag|margin|\b\d+x\b|udhaar|loan|उधार|लोन/],
  ['value', /p\/?e\b|pe ratio|undervalued|\bcheap|valuation|book value|dividend|\broe\b|debt|earnings|fundamental|sasta|saste|सस्त|डिविडेंड/], ['news', /\bnews\b|sentiment|twitter|tweet|khabar|ख़बर|खबर/],
  ['indicator', /\brsi\b|\bmacd\b|bollinger|fibonacci|candle|supertrend|\bema\b|vwap/], ['promise', /guarantee|sure.?shot|100 ?%|no loss|never lose|risk.?free|double my|pakka|bina loss|गारंटी|पक्का|बिना नुकसान/]
];
const HAS = {
  dip: /\bdips?\b|fell|fallen|losers|beaten|pull.?back|gire|gira|girav|dropped|गिर/, high: /52.?week|near (its|their|a|the)? ?(\w+ )?high|all.?time high|record high|breakout|naya high|high ke paas|ऊँचाई|ऊंचाई|शिखर/,
  calm: /calm|low.?vol|steady|stable|smooth|less risk|low.?risk|\bsafe|defensive|shaant|shant|kam risk|sthir|शांत|स्थिर|कम जोखिम|सुरक्षित/,
  mom: /momentum|strong|winner|rising|gain|best perform|top perform|going up|trend|badh|chadh|tez|मज़बूत|मजबूत|बढ़|चढ़|तेज़|तेज/,
  trend: /moving average|\bsma\b|200.?day|10.?month average|above (its|their) average|uptrend|up.?trend|average (ke|se) (upar|ऊपर)|औसत (से|के) ऊपर/,
  up: /only (those |the ones |stocks |coins )?(that are |which are )?(up|positive|rising)|positive return|sirf (jo )?(badhe|upar)/,
  regime: /(only|when|if|jab|agar|जब|अगर|सिर्फ़|केवल).{0,28}(nifty|market|index|bitcoin|btc|bazaar|bazar|बाज़ार|निफ्टी|निफ़्टी).{0,28}(up|rising|above|good|strong|bull|badh|chadh|upar|ऊपर|चढ़|बढ़)|(go|move|sit|stay|shift|switch).{0,14}cash|(cash|नक़द).{0,24}(nifty|market|index|bitcoin|btc|bazaar|bazar|बाज़ार|निफ्टी|निफ़्टी).{0,24}(fall|drop|down|below|weak|crash|bear|gir|gire|गिर)|(nifty|market|index|bitcoin|btc|bazaar|bazar|बाज़ार|निफ्टी|निफ़्टी).{0,24}(fall|drop|down|below|weak|crash|bear|gir|gire|गिर).{0,24}(cash|नक़द)|avoid (the )?crash|crash se bach|bear market|cash mein|नक़द|गिरावट से बच/
};
const near = (s, k) => new RegExp(`\\b(last|past|over|pichhle|pichle)? ?${k} ?-?(month|mahin|mahine|m\\b)|पिछले ${k} मही`).test(s);

/** {market, rule, got: [keys understood], cant: [keys it cannot test], empty} */
export function parse(text, market = 'india') {
  const s = norm(text), rule = {...DEFAULT, votes: []}, got = [], cant = CANT.filter(([, re]) => re.test(s)).map(([k]) => k);
  if (/crypto|coin|bitcoin only|\bbtc\b.*\beth\b|क्रिप्टो|कॉइन/.test(s)) { market = 'crypto'; got.push('market'); }
  else if (/stock|share|nifty|nse|india|शेयर|निफ्टी/.test(s)) { market = 'india'; got.push('market'); }
  let m = s.match(new RegExp(`(?:top|best|hold|buy|only|pick|own|sabse \\w+|keep|kharido|शीर्ष|खरीदो|ख़रीदो) ${NUM}(?! ?(?:month|week|day|year|mahin|saal|din|मही|साल|%))`)) || s.match(new RegExp(`(?<![\\w.])${NUM} (?!(?:month|week|day|year|mahin|saal|din|मही|साल|दिन|हफ़्त))(?:[^\\s\\d]+ ){0,2}?(?:stocks?|shares?|coins?|names?|compan|शेयर|कॉइन|कंपनि)`));
  if (m) { const n = toNum(m[1]); if (n >= 1 && n <= 50) { rule.n = Math.min(20, n); got.push('n'); } }
  // "cash when the Nifty is falling" and "check every 3 months" say nothing about which names to like
  const like = s.replace(HAS.regime, ' ').replace(HAS.trend, ' ').replace(/(every|har|हर) (\S+ )?(month|quarter|year|mahin|saal|मही|साल)\S*/g, ' ');
  if (HAS.dip.test(like)) rule.votes.push('dip');
  if (HAS.high.test(like)) rule.votes.push('high');
  if (HAS.calm.test(like)) { rule.votes.push('calm'); rule.size = 'calm'; }
  const six = near(like, '(6|six|chhe|छह)'), three = near(like, '(3|three|teen|तीन)'), twelve = near(like, '(12|twelve|barah|बारह)') || /(last|past|one|1|pichhle|ek) ?(year|saal)/.test(like);
  if (six) rule.votes.push('m6'); if (three) rule.votes.push('m3'); if (twelve) rule.votes.push('m12');
  if (!six && !three && !twelve && HAS.mom.test(like) && !rule.votes.includes('dip')) rule.votes.push('m12');
  if (rule.votes.length) got.push('votes');
  if (HAS.trend.test(s)) { rule.trend = true; got.push('trend'); }
  if (HAS.up.test(s)) { rule.up = true; got.push('up'); }
  if (HAS.regime.test(s)) { rule.regime = true; got.push('regime'); }
  if (rule.size === 'calm' || /more (money )?in (the )?(calm|steady|stable)|risk parity|inverse vol/.test(s)) { rule.size = 'calm'; got.push('size'); }
  if (/equal(ly)?\b|barabar|बराबर/.test(s)) { rule.size = 'equal'; got.push('size'); }
  m = s.match(new RegExp(`(?:max|maximum|at most|only|not more than|zyada se zyada) ${NUM} (?:\\w+ )?(?:per|from|in|from each|from one|har|ek) ?(?:each |one |the same |ek )?(?:sector|industry)`));
  m ||= s.match(new RegExp(`(?:हर|एक) सेक्टर (?:से|में) (?:ज़्यादा से ज़्यादा|अधिकतम|सिर्फ़) ${NUM}`));
  if (m) { rule.cap = Math.max(1, Math.min(5, toNum(m[1]))); got.push('cap'); } else if (/diversif|spread (it )?across|alag alag sector|different sectors|अलग.अलग/.test(s)) { rule.cap = 1; got.push('cap'); }
  if (/year(ly)?\b.*(rebalanc|change|review)|(rebalanc|change|review|check)\w*.{0,16}(once a year|every year|yearly|annual)|saal mein ek|साल में एक/.test(s)) { rule.every = 12; got.push('every'); }
  else if (/half.?year|every (6|six) month|twice a year|har (6|chhe|che) mahin|हर (6|छह|छः) मही/.test(s)) { rule.every = 6; got.push('every'); }
  else if (/quarter|every (3|three) month|har (3|teen) mahin|हर (3|तीन) मही|तिमाही/.test(s)) { rule.every = 3; got.push('every'); }
  else if (/month(ly)?\b.*(rebalanc|change|review)|(rebalanc|change|review)\w*.{0,14}month|every month|har mahin|हर मही/.test(s)) { rule.every = 1; got.push('every'); }
  const empty = !got.some(k => k !== 'market');
  rule.votes = [...new Set(rule.votes)]; if (!rule.votes.length) rule.votes = ['m12'];
  return {market, rule, got: [...new Set(got)], cant, empty};
}

// ---------------------------------------------------------------- links people can share
const V = ['m12', 'm6', 'm3', 'dip', 'calm', 'high'];
/** A short code for a rule, such as i-05-1000-01e1. Reading it back gives the same rule. */
export function encode(market, r) {
  return [market[0], V.reduce((a, v, i) => a + (r.votes.includes(v) ? 1 << i : 0), 0).toString(36), r.n, (r.trend ? 1 : 0) + (r.up ? 2 : 0) + (r.regime ? 4 : 0) + (r.size === 'calm' ? 8 : 0) + (r.keep ? 16 : 0), r.cap, r.every].join('-');
}
export function decode(code) {
  const p = String(code || '').split('-'); if (p.length !== 6 || !/^[ic]$/.test(p[0])) return null;
  const v = parseInt(p[1], 36), [n, f, cap, every] = p.slice(2).map(Number);
  if (!(v > 0 && v < 64) || !(n >= 1 && n <= 20) || !(f >= 0 && f < 32) || !(cap >= 0 && cap <= 5) || !EVERY.includes(every)) return null;
  return {market: p[0] === 'i' ? 'india' : 'crypto', rule: {votes: V.filter((_, i) => v & 1 << i), n, trend: !!(f & 1), up: !!(f & 2), regime: !!(f & 4), size: f & 8 ? 'calm' : 'equal', keep: !!(f & 16), cap, every}};
}
/** With k tries on the same history, the best result has to clear a harder bar: 1 - (1 - .05)^(1/k). */
export const bar = k => 1 - (1 - .05) ** (1 / Math.max(1, k));
/** The examples on the page, each with the rule it must become in every language (webtests/suites/studio.js). */
export const TRY = {
  india: [
    {say: ['5 strongest stocks, cash when the Nifty is falling', '5 सबसे मज़बूत शेयर, Nifty गिर रहा हो तो नक़द में', '5 sabse strong stocks, Nifty gir raha ho to cash mein'], want: {votes: ['m12'], n: 5, regime: true}},
    {say: ['10 calm stocks, check every 3 months', '10 शांत शेयर, हर 3 महीने जाँच', '10 shaant stocks, har 3 mahine check'], want: {votes: ['calm'], n: 10, every: 3}},
    {say: ['Buy the dip in 5 stocks above their 10 month average', '5 गिरे हुए शेयर जो 10 महीने के औसत से ऊपर हैं', '5 gire hue stocks jo 10 mahine ke average se upar hain'], want: {votes: ['dip'], n: 5, trend: true}},
    {say: ['8 stocks near their 52-week high, max 2 per sector', '52 हफ़्ते के शिखर के पास 8 शेयर, हर सेक्टर से ज़्यादा से ज़्यादा 2', '8 stocks 52 week high ke paas, max 2 per sector'], want: {votes: ['high'], n: 8, cap: 2}}
  ],
  crypto: [
    {say: ['Top 3 coins by 6 month momentum, only when Bitcoin is rising', 'पिछले 6 महीने में सबसे मज़बूत 3 कॉइन, जब Bitcoin ऊपर हो', 'Top 3 coins 6 month momentum se, jab Bitcoin upar ho'], want: {market: 'crypto', votes: ['m6'], n: 3, regime: true}},
    {say: ['5 calm coins', '5 शांत कॉइन', '5 shaant coins'], want: {market: 'crypto', votes: ['calm'], n: 5}},
    {say: ['Buy the dip in 3 coins', '3 गिरे हुए कॉइन', '3 gire hue coins'], want: {market: 'crypto', votes: ['dip'], n: 3}}
  ]
};
