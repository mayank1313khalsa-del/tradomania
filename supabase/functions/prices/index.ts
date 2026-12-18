// The price worker, called every minute by pg_cron (supabase/cron.sql) with a shared secret. For every
// account with resting orders (or NSE intraday positions) it replays the completed 5-minute bars since
// its last check, then the current quote: limit orders, stop-losses and targets the price reached fill,
// DAY orders expire, and NSE intraday positions are squared off after 3:20 PM IST. The flow is in
// ../_shared/service.js (runWorker).
import { runWorker } from "../_shared/service.js";
import { fetchQuotes, fetchBars } from "../_shared/quotes.js";
import { serviceClient, storage } from "../_shared/db.ts";

const SITE_URL = Deno.env.get("SITE_URL") ?? "";
const SECRET = Deno.env.get("WORKER_SECRET") ?? "";

Deno.serve(async (req) => {
  if (!SECRET || req.headers.get("x-worker-secret") !== SECRET) return new Response("forbidden", { status: 403 });
  try {
    const report = await runWorker({
      db: storage(serviceClient()),
      prices: (market: string, syms: string[], now: number) => fetchQuotes(market, syms, { site: SITE_URL, now }),
      bars: (market: string, syms: string[], now: number, info: any) => fetchBars(market, syms, { site: SITE_URL, now, built: info?.built ?? null }),
    });
    return new Response(JSON.stringify(report), { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
