import { getMarkets } from "@/lib/data.ts";
import { MODELS, costUsd, creditsFor, sanitizeSpec, systemPrompt, type MarketRef } from "@/lib/assistant.ts";

// Server-only Qwen call (Alibaba Model Studio, OpenAI-compatible API). The key is read from QWEN_API_KEY at request
// time and never sent to the browser or logged. Guards: output token cap, input trimming, per-IP rate limit and a
// daily spend cap. The guards live in this instance's memory (best effort; no paid store).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENDPOINTS = [process.env.QWEN_BASE_URL, "https://dashscope-intl.aliyuncs.com/compatible-mode/v1", "https://dashscope.aliyuncs.com/compatible-mode/v1"].filter(Boolean) as string[];
const MAX_OUT = 350, MAX_MSG = 600, MAX_HISTORY = 6;
const DAILY_CAP_USD = Number(process.env.ASSISTANT_DAILY_CAP_USD || 1);
const PER_MIN = 8, PER_DAY = 120;

const day = () => new Date().toISOString().slice(0, 10);
const spend = { day: day(), usd: 0 };
const hits = new Map<string, number[]>();
let working: { base: string; model: string } | null = null;

function limited(ip: string): string {
  const now = Date.now(), list = (hits.get(ip) ?? []).filter((t) => now - t < 86_400_000);
  if (list.filter((t) => now - t < 60_000).length >= PER_MIN) return "You're sending questions quickly. Wait a minute and try again.";
  if (list.length >= PER_DAY) return "You've reached today's question limit. Try again tomorrow.";
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return "";
}

type Msg = { role: "user" | "assistant"; content: string };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const key = process.env.QWEN_API_KEY;
  if (!key) return json({ error: "The assistant isn't connected yet.", offline: true }, 503);
  let body: { message?: unknown; history?: unknown; balance?: unknown };
  try { body = await req.json(); } catch { return json({ error: "Bad request." }, 400); }
  const message = typeof body.message === "string" ? body.message.trim().slice(0, MAX_MSG) : "";
  if (!message) return json({ error: "Type a question first." }, 400);
  if (!(Number(body.balance) > 0)) return json({ error: "You're out of credits." }, 402);
  if (spend.day !== day()) { spend.day = day(); spend.usd = 0; }
  if (spend.usd >= DAILY_CAP_USD) return json({ error: "The assistant has hit today's spending cap. It resets at midnight UTC.", offline: true }, 503);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const lim = limited(ip); if (lim) return json({ error: lim }, 429);

  const markets: MarketRef[] = getMarkets().map((m) => ({ key: m.key, name: m.name, st: m.st }));
  const words = [...new Set(getMarkets().flatMap((m) => m.sigs.map((s) => s.label.toLowerCase())))].slice(0, 160);
  const history = (Array.isArray(body.history) ? body.history : []).filter((h): h is Msg => !!h && typeof h === "object" && ((h as Msg).role === "user" || (h as Msg).role === "assistant") && typeof (h as Msg).content === "string")
    .slice(-MAX_HISTORY).map((h) => ({ role: h.role, content: h.content.slice(0, MAX_MSG) }));
  const messages = [{ role: "system", content: systemPrompt(markets, words) }, ...history, { role: "user", content: message }];

  const tries = working ? [working] : ENDPOINTS.flatMap((base) => MODELS.map((m) => ({ base, model: m.id })));
  let lastErr = "";
  const badBase = new Set<string>();
  for (const t of tries) {
    if (badBase.has(t.base)) continue;
    let res: Response;
    try {
      res = await fetch(`${t.base}/chat/completions`, {
        method: "POST", signal: AbortSignal.timeout(20_000),
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: t.model, messages, max_tokens: MAX_OUT, temperature: 0.2, response_format: { type: "json_object" }, enable_thinking: false }),
      });
    } catch { lastErr = "timeout"; continue; }
    if (!res.ok) {
      lastErr = `http ${res.status}`;
      if (res.status === 401) badBase.add(t.base); // key belongs to another region
      if (working) { working = null; return json({ error: "The assistant is unavailable right now. Try again shortly.", offline: true }, 502); }
      continue; // wrong region, model not enabled, or free quota not available: try the next combination
    }
    working = t;
    const data = await res.json().catch(() => null);
    const usage = data?.usage ?? {}, pt = Number(usage.prompt_tokens) || 0, ct = Number(usage.completion_tokens) || 0;
    const usd = costUsd(t.model, pt, ct); spend.usd += usd;
    let out: { kind?: string; answer?: string; filter?: unknown } = {};
    try { out = JSON.parse(String(data?.choices?.[0]?.message?.content ?? "{}")); } catch { out = { kind: "chat", answer: String(data?.choices?.[0]?.message?.content ?? "") }; }
    const answer = typeof out.answer === "string" ? out.answer.slice(0, 1200) : "";
    const filter = out.kind === "filter" ? sanitizeSpec(out.filter, markets) : null;
    return json({ kind: filter ? "filter" : "chat", answer, filter, model: t.model, usage: { prompt: pt, completion: ct }, costUsd: usd, credits: creditsFor(usd) });
  }
  console.warn(`assistant: no endpoint/model worked (${lastErr})`); // status code only, never the key
  return json({ error: "The assistant is unavailable right now. Try again shortly.", offline: true }, 502);
}
