// The storage adapter service.js expects, on Supabase's database (service role: server side only).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

// Projects on the older API keys get SUPABASE_SERVICE_ROLE_KEY; newer ones get SUPABASE_SECRET_KEYS
// (a JSON object whose "default" entry is the secret key). Either one works here.
function serviceKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    return keys.default ?? Object.values(keys)[0] ?? "";
  } catch {
    return "";
  }
}

export function serviceClient(): SupabaseClient {
  const key = serviceKey();
  if (!key) throw new Error("No service key: neither SUPABASE_SERVICE_ROLE_KEY nor SUPABASE_SECRET_KEYS is set");
  return createClient(Deno.env.get("SUPABASE_URL")!, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

const iso = (ms: number) => new Date(ms).toISOString();

export function storage(db: SupabaseClient) {
  return {
    async recentRequests(userId: string, sinceMs: number): Promise<number> {
      const { count, error } = await db.from("paper_audit").select("id", { count: "exact", head: true })
        .eq("user_id", userId).eq("by_worker", false).gte("created_at", iso(sinceMs));
      if (error) throw new Error("audit count: " + error.message);
      return count ?? 0;
    },
    async getAccount(userId: string, market: string) {
      const { data, error } = await db.from("paper_accounts").select("doc, version").eq("user_id", userId).eq("market", market).maybeSingle();
      if (error) throw new Error("read: " + error.message);
      return data ? { doc: data.doc, version: Number(data.version) } : null;
    },
    async insertAccount(userId: string, market: string, doc: unknown, work: number): Promise<boolean> {
      const { error } = await db.from("paper_accounts").insert({ user_id: userId, market, doc, version: 1, work });
      if (error && error.code === "23505") return false;   // created a moment ago by another request
      if (error) throw new Error("insert: " + error.message);
      return true;
    },
    async updateAccount(userId: string, market: string, doc: unknown, version: number, work: number): Promise<boolean> {
      const { data, error } = await db.from("paper_accounts")
        .update({ doc, version: version + 1, work, updated_at: new Date().toISOString() })
        .eq("user_id", userId).eq("market", market).eq("version", version).select("version");
      if (error) throw new Error("update: " + error.message);
      return (data?.length ?? 0) === 1;
    },
    async audit(r: any) {
      const { error } = await db.from("paper_audit").insert({
        user_id: r.userId, market: r.market, op: r.op, client_key: r.clientKey, request: r.request, result: r.result,
        ok: r.ok, version_before: r.versionBefore, version_after: r.versionAfter, by_worker: r.byWorker,
      });
      if (error) throw new Error("audit: " + error.message);
    },
    async accountsWithWork(market: string, limit: number) {
      const { data, error } = await db.from("paper_accounts").select("user_id, doc, version").eq("market", market).gt("work", 0)
        .order("updated_at", { ascending: true }).limit(limit);
      if (error) throw new Error("work list: " + error.message);
      return (data ?? []).map((r: any) => ({ userId: r.user_id, doc: r.doc, version: Number(r.version) }));
    },
    async saveQuotes(rows: any[]) {
      const { error } = await db.from("quotes").upsert(rows.map((q) => ({
        market: q.market, sym: q.sym, price: q.price, bid: q.bid, ask: q.ask, src: q.src, quoted_at: iso(q.quotedAt), updated_at: new Date().toISOString(),
      })));
      if (error) throw new Error("quotes: " + error.message);
    },
  };
}
