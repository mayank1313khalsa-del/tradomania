// Prices and bars for the server, fetched by the server.
// Crypto: Binance's public market-data host (the same exchange as the page's live feed): the book
//   ticker for quotes and 5-minute klines for bars.
// NSE: the engine's delayed Yahoo snapshot and 5-minute bars that GitHub Pages publishes with the site
//   (data/market.json, data/bars/SYM.json), with Yahoo's own quote times, so the paper engine's
//   staleness rule (20 minutes) refuses old prices exactly as it does in the browser.
const BINANCE = 'https://data-api.binance.vision/api/v3/';
const IST_MS = 330 * 60000;
const istMs = (key, min) => { const [y, mo, d] = key.split('-').map(Number); return Date.UTC(y, mo - 1, d) + min * 60000 - IST_MS; };
const okSym = s => /^[A-Z0-9&\-_.^]{1,20}$/.test(s);

export async function fetchQuotes(market, syms, {site = '', now = Date.now(), fetchImpl = fetch} = {}) {
  const quotes = {}, liq = {};
  syms = [...new Set(syms)].filter(okSym);
  if (market === 'crypto') {
    const pairs = syms.filter(s => /^[A-Z0-9]{2,15}$/.test(s)).map(s => s + 'USDT');
    if (!pairs.length) return {quotes, liq, dataDay: null};
    const res = await fetchImpl(BINANCE + 'ticker/bookTicker?symbols=' + encodeURIComponent(JSON.stringify(pairs)));
    if (!res.ok) return {quotes, liq, dataDay: null, problem: 'Binance HTTP ' + res.status};
    for (const b of await res.json()) {
      const s = String(b.symbol).replace(/USDT$/, ''), bid = +b.bidPrice, ask = +b.askPrice;
      if (bid > 0 && ask >= bid) quotes[s] = {price: (bid + ask) / 2, bid, ask, bidQty: +b.bidQty, askQty: +b.askQty, ts: now, src: 'binance-rest', cur: 'USDT'};
    }
    return {quotes, liq, dataDay: null};
  }
  if (!site) return {quotes, liq, dataDay: null, problem: 'SITE_URL is not set'};
  const res = await fetchImpl(site.replace(/\/$/, '') + '/data/market.json?t=' + Math.floor(now / 60000));
  if (!res.ok) return {quotes, liq, dataDay: null, problem: 'market.json HTTP ' + res.status};
  const m = await res.json(), want = new Set(syms);
  const dataDay = (m.stocks || []).reduce((a, s) => (s.day > a ? s.day : a), '') || null;
  for (const x of m.stocks || []) {
    if (!want.has(x.sym) || !(x.price > 0)) continue;
    quotes[x.sym] = {price: x.price, ts: (x.time || m.built_at) * 1000, src: 'engine-yahoo', cur: 'INR', delayed: true};
    if (x.vol > 0) liq[x.sym] = {avg5mValue: x.vol * x.price / 75};
  }
  return {quotes, liq, dataDay, built: m.built_at ? m.built_at * 1000 : null};
}

/** Completed 5-minute bars of the last few hours, {SYM: [{at, min, b}]}. NSE bars count only once the
    snapshot that carries them was built after the bar ended. */
export async function fetchBars(market, syms, {site = '', now = Date.now(), built = null, fetchImpl = fetch, hours = 6} = {}) {
  const out = {}, from = now - hours * 3600e3;
  for (const s of [...new Set(syms)].filter(okSym)) {
    try {
      if (market === 'crypto') {
        if (!/^[A-Z0-9]{2,15}$/.test(s)) continue;
        const res = await fetchImpl(`${BINANCE}klines?symbol=${s}USDT&interval=5m&limit=100&startTime=${from}`);
        if (!res.ok) continue;
        out[s] = (await res.json()).filter(k => k[6] < now).map(k => { const d = new Date(k[0]); return {at: k[0], min: d.getUTCHours() * 60 + d.getUTCMinutes(), b: [+k[1], +k[2], +k[3], +k[4]]}; });
      } else {
        if (!site || !built) continue;
        const res = await fetchImpl(site.replace(/\/$/, '') + '/data/bars/' + encodeURIComponent(s.replace(/&/g, '_')) + '.json?v=' + Math.floor(built / 1000));
        if (!res.ok) continue;
        const B = await res.json(), list = [];
        for (const d of B.days || []) d.t.forEach((m, i) => { const at = istMs(d.d, m); if (at >= from && at + 300000 <= built) list.push({at, min: m, b: d.b[i]}); });
        out[s] = list;
      }
    } catch (e) { /* a symbol without bars is settled from its quote alone */ }
  }
  return out;
}
