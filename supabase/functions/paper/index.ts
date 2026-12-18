// Cloud paper trading for signed-in visitors: POST {market, op, args} with the visitor's access token.
// The flow (rate limit, the engine run on server prices, compare-and-swap save, idempotent order keys,
// audit) is in ../_shared/service.js; this file only connects it to Supabase. Paper money only:
// nothing here can reach a broker.
import { serveRequest } from "../_shared/service.js";
import { fetchQuotes } from "../_shared/quotes.js";
import { serviceClient, storage } from "../_shared/db.ts";
import { corsFor, json } from "../_shared/http.ts";

const SITE_URL = Deno.env.get("SITE_URL") ?? "";   // the GitHub Pages address, for NSE prices
const MAX_PER_MINUTE = Number(Deno.env.get("MAX_REQUESTS_PER_MINUTE") ?? "60");

Deno.serve(async (req) => {
  const cors = corsFor(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "method" }, cors);
  const db = serviceClient();
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = await db.auth.getUser(jwt);
  if (!who?.user) return json(401, { error: "signIn" }, cors);
  let body: unknown;
  try { body = await req.json(); } catch { return json(400, { error: "json" }, cors); }
  try {
    const r = await serveRequest({
      db: storage(db), userId: who.user.id, body, maxPerMinute: MAX_PER_MINUTE,
      prices: (market: string, syms: string[], now: number) => fetchQuotes(market, syms, { site: SITE_URL, now }),
    });
    return json(r.status, r.body, cors);
  } catch (e) {
    console.error(e);
    return json(500, { error: "server" }, cors);
  }
});
