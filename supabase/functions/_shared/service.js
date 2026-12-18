// The request flow of the two Edge Functions, written against a small storage adapter so that it runs
// the same in Supabase (index.ts gives it the database) and in the tests (an in-memory stand-in).
//   db.recentRequests(userId, sinceMs) -> number of the user's audited requests since then
//   db.getAccount(userId, market)      -> {doc, version} | null
//   db.insertAccount(userId, market, doc, work)          -> true, or false if it already exists
//   db.updateAccount(userId, market, doc, version, work) -> true, or false if version is no longer current
//   db.audit(row)                      -> records one request
//   db.accountsWithWork(market, limit) -> [{userId, doc, version}]
//   db.saveQuotes(rows)                -> latest prices, for reference
// prices(market, syms, now) -> {quotes, liq, dataDay, built, problem}
// bars(market, syms, now, info) -> {SYM: [{at, min, b}]} completed 5-minute bars (worker only)
import {handle, settle, symbolsFor, workCount, OPS, CLOUD_MARKETS} from './handler.js';

export const MAX_ARGS_BYTES = 8000;
const EMPTY = {quotes: {}, liq: {}, dataDay: null};
const J = x => JSON.stringify(x);

/** One request from a signed-in browser: {market, op, args}. Returns {status, body}. */
export async function serveRequest({db, userId, body, prices, now = () => Date.now(), maxPerMinute = 60, attempts = 4}) {
  if (!userId) return {status: 401, body: {error: 'signIn'}};
  const market = String(body?.market ?? ''), op = String(body?.op ?? '');
  const args = body?.args && typeof body.args === 'object' && !Array.isArray(body.args) ? body.args : {};
  if (!CLOUD_MARKETS.includes(market) || !OPS.includes(op)) return {status: 400, body: {error: 'request'}};
  if (JSON.stringify(args).length > MAX_ARGS_BYTES) return {status: 413, body: {error: 'tooBig'}};
  if (op !== 'sync' && (await db.recentRequests(userId, now() - 60000)) >= maxPerMinute) return {status: 429, body: {error: 'rateLimit'}};
  for (let i = 0; i < attempts; i++) {
    const row = await db.getAccount(userId, market);
    if (!row && op !== 'open') return {status: 404, body: {error: 'noAccount'}};
    const acc = row ? row.doc : null, t = now();
    const syms = symbolsFor(acc, op, args);
    const priced = syms.length ? await prices(market, syms, t) : EMPTY;
    const r = handle({market, op, args, acc, quotes: priced.quotes, liq: priced.liq, now: t, dataDay: priced.dataDay});
    let version = row ? row.version : 0;
    if (r.acc && r.acc !== acc && J(r.acc) !== J(acc)) {   // a request that changed nothing writes nothing
      const ok = row ? await db.updateAccount(userId, market, r.acc, version, workCount(r.acc)) : await db.insertAccount(userId, market, r.acc, workCount(r.acc));
      if (!ok) continue;               // another device or the worker wrote first: run the request again on the new copy
      version = row ? version + 1 : 1;
    }
    const events = (r.events || []).slice(0, 30), res = {acc: r.acc || acc, version, events, error: r.error || null, errors: r.errors || null,
      idempotent: !!r.idempotent, order: r.order || null, quotes: priced.quotes, problem: priced.problem || null};
    if (op !== 'sync' || events.length) {
      await db.audit({userId, market, op, clientKey: args.req?.key ?? args.key ?? null, request: args, ok: !r.error, versionBefore: row ? row.version : null, versionAfter: version,
        byWorker: false, result: {error: res.error, errors: res.errors, events, quotes: priced.quotes, problem: res.problem}});
    }
    return {status: 200, body: res};
  }
  return {status: 409, body: {error: 'busy'}};
}

/** One run of the price worker over every account with resting orders (or NSE intraday positions). */
export async function runWorker({db, prices, bars, now = () => Date.now(), limit = 500}) {
  const report = {};
  for (const market of CLOUD_MARKETS) {
    const rows = await db.accountsWithWork(market, limit);
    if (!rows.length) { report[market] = {accounts: 0}; continue; }
    const syms = [...new Set(rows.flatMap(r => symbolsFor(r.doc, 'sync')))], t = now();
    const priced = await prices(market, syms, t);
    const recorded = bars ? await bars(market, syms, t, priced) : {};
    const q = Object.entries(priced.quotes).map(([sym, x]) => ({market, sym, price: x.price, bid: x.bid ?? null, ask: x.ask ?? null, src: x.src, quotedAt: x.ts}));
    if (q.length) await db.saveQuotes(q);
    let changed = 0, conflicts = 0, eventsN = 0;
    for (const row of rows) {
      const r = settle({market, acc: row.doc, quotes: priced.quotes, liq: priced.liq, bars: recorded, now: t, dataDay: priced.dataDay});
      if (!r.acc || r.acc === row.doc || J(r.acc) === J(row.doc)) continue;
      if (!(await db.updateAccount(row.userId, market, r.acc, row.version, workCount(r.acc)))) { conflicts++; continue; }   // the user acted at the same moment: next run
      changed++; eventsN += r.events.length;
      if (r.events.length) await db.audit({userId: row.userId, market, op: 'settle', clientKey: null, request: null, ok: true, versionBefore: row.version, versionAfter: row.version + 1,
        byWorker: true, result: {events: r.events.slice(0, 30), quotes: priced.quotes}});
    }
    report[market] = {accounts: rows.length, symbols: syms.length, priced: q.length, changed, conflicts, events: eventsN, problem: priced.problem || null};
  }
  return report;
}
