// The help bot's open questions: POST {text, past, lang} with the visitor's access token returns {say, show}.
// Off until the owner deploys it and sets ANTHROPIC_API_KEY and HELP_MODEL, because every question costs money
// and the model decides how much (docs/product/HELP.md). The key stays on the server. Both daily limits are checked before Claude is called.
import Anthropic from "npm:@anthropic-ai/sdk@1";
import { serviceClient } from "../_shared/db.ts";
import { corsFor, json } from "../_shared/http.ts";
import { askFor, MAX_QUESTION, readAnswer, RULES, SCHEMA } from "../_shared/helpai.js";

const MODEL = Deno.env.get("HELP_MODEL") ?? "";
// If the model declines, let the API retry on another one. Haiku models do not offer this.
const RETRY = MODEL.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const };
const PER_PERSON = Number(Deno.env.get("HELP_PER_PERSON") ?? "20");
const PER_DAY = Number(Deno.env.get("HELP_PER_DAY") ?? "300");
const SITE_URL = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");

let names: string[] | null = null;
/** The companies and coins the site has data on, read from the site once per server start. */
async function siteNames(): Promise<string[]> {
  if (names) return names;
  const out: string[] = [];
  for (const m of ["india", "crypto"]) {
    const r = await fetch(`${SITE_URL}/data/history-${m}.json`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error("names: " + r.status);
    for (const s of (await r.json()).syms) out.push(String(s.name));
  }
  return names = out;
}

Deno.serve(async (req) => {
  const cors = corsFor(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "method" }, cors);
  if (!MODEL || !Deno.env.get("ANTHROPIC_API_KEY")) return json(503, { error: "off" }, cors);
  const db = serviceClient();
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = await db.auth.getUser(jwt);
  if (!who?.user) return json(401, { error: "signIn" }, cors);
  let body: { text?: unknown; past?: unknown; lang?: unknown };
  try { body = await req.json(); } catch { return json(400, { error: "json" }, cors); }
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text || text.length > MAX_QUESTION) return json(400, { error: "text" }, cors);
  const past = Array.isArray(body.past) ? body.past.filter((x) => typeof x === "string") : [];
  const lang = ["en", "hi", "hl"].includes(String(body.lang)) ? String(body.lang) : "en";
  try {
    const known = await siteNames();
    const { data: left, error } = await db.rpc("help_take", { p_user: who.user.id, p_person: PER_PERSON, p_total: PER_DAY });
    if (error) throw new Error("limit: " + error.message);
    if (left !== "ok") return json(429, { error: "rateLimit", which: left }, cors);
    const client = new Anthropic({ timeout: 45_000, maxRetries: 1 });
    const msg = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 3000,
      system: [{ type: "text", text: RULES(known), cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: askFor({ text, past, lang, today: new Date().toISOString().slice(0, 10) }) }],
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      ...RETRY,
    });
    // a refusal, a cut-off answer or one that missed the format is no answer
    if (msg.stop_reason !== "end_turn") return json(502, { error: "noAnswer" }, cors);
    const block = msg.content.findLast((b) => b.type === "text");
    const answer = readAnswer(JSON.parse(block && "text" in block ? block.text : "null"));
    return answer ? json(200, answer, cors) : json(502, { error: "noAnswer" }, cors);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json(429, { error: "rateLimit", which: "busy" }, cors);
    console.error(e instanceof Anthropic.APIError ? `Claude API ${e.status}: ${e.message}` : e);
    return json(500, { error: "server" }, cors);
  }
});
