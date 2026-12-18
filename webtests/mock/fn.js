// Runs the Edge Functions' request code (supabase/functions/_shared/service.js) for the local
// stand-in (supabase_stand_in.py): reads one request and the stand-in's database from a JSON file,
// prints the answer and the database after it. jsc -m webtests/mock/fn.js -- FILE, or node fn.js FILE.
import './uuid.js';
import '../shim.js';
import {serveRequest, runWorker} from '../../supabase/functions/_shared/service.js';

const path = (globalThis.arguments || [])[0] || globalThis.process?.argv?.[2];
const text = typeof globalThis.readFile === 'function' ? globalThis.readFile(path) : (await import('node:fs')).readFileSync(path, 'utf8');
const inp = JSON.parse(text), D = inp.db, iso = () => new Date().toISOString(), key = (u, m) => u + '|' + m;
const db = {
  async recentRequests(u, since) { return D.audit.filter(a => a.user_id === u && !a.by_worker && Date.parse(a.created_at) >= since).length; },
  async getAccount(u, m) { const x = D.accounts[key(u, m)]; return x ? {doc: x.doc, version: x.version} : null; },
  async insertAccount(u, m, doc, work) { if (D.accounts[key(u, m)]) return false; D.accounts[key(u, m)] = {user_id: u, market: m, doc, version: 1, work, updated_at: iso()}; return true; },
  async updateAccount(u, m, doc, version, work) { const x = D.accounts[key(u, m)]; if (!x || x.version !== version) return false; Object.assign(x, {doc, version: version + 1, work, updated_at: iso()}); return true; },
  async audit(r) { D.audit.push({id: D.audit.length + 1, user_id: r.userId, market: r.market, op: r.op, client_key: r.clientKey, request: r.request, result: r.result, ok: r.ok, version_before: r.versionBefore, version_after: r.versionAfter, by_worker: r.byWorker, created_at: iso()}); },
  async accountsWithWork(m, limit) { return Object.values(D.accounts).filter(x => x.market === m && x.work > 0).slice(0, limit).map(x => ({userId: x.user_id, doc: x.doc, version: x.version})); },
  async saveQuotes(rows) { for (const q of rows) D.quotes[q.market + '|' + q.sym] = q; }
};
const prices = async (market, syms) => {
  const P = inp.prices[market] || {quotes: {}}, quotes = {}, liq = {};
  for (const s of syms) { if (P.quotes[s]) quotes[s] = P.quotes[s]; if (P.liq?.[s]) liq[s] = P.liq[s]; }
  return {quotes, liq, dataDay: P.dataDay || null, built: P.built || null, problem: P.problem || null};
};
const out = inp.kind === 'worker'
  ? {status: 200, body: await runWorker({db, prices, bars: async () => ({})})}
  : await serveRequest({db, userId: inp.userId, body: inp.body, prices, maxPerMinute: 60});
print(JSON.stringify({out, db: D}));
