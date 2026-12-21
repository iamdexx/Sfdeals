// Server-side Qwen (Alibaba Cloud Model Studio / DashScope) helper for the assistant.
// Reads QWEN_API_KEY from the server environment only. Without a key nothing here makes a network call and the
// assistant stays in "template" mode (the existing local keyword responder in the browser).
// The key is never returned by any exported function and never logged.
// Not imported with "server-only" so node --test can load it; it is only imported by app/api/assistant/route.ts.

export const DEFAULT_QWEN_BASE_URL = "https://dashscope-intl.aliyuncs.com/compatible-mode/v1";
export const DEFAULT_QWEN_MODEL = "qwen-plus";
export const MAX_PROMPT_CHARS = 4000;
const MAX_CONTEXT_CHARS = 8000;
const MAX_MARKET_CHARS = 80;
const DEFAULT_TIMEOUT_MS = 20000;

export type EnvLike = Record<string, string | undefined>;
export type AssistantMode = "qwen" | "template";

const read = (env: EnvLike, k: string) => (typeof env[k] === "string" ? (env[k] as string).trim() : "");

/** Public, key-free summary of the Qwen configuration. */
export function getQwenConfig(env: EnvLike = process.env): { configured: boolean; baseUrl: string; model: string } {
  return {
    configured: read(env, "QWEN_API_KEY").length > 0,
    baseUrl: (read(env, "QWEN_BASE_URL") || DEFAULT_QWEN_BASE_URL).replace(/\/+$/, ""),
    model: read(env, "QWEN_MODEL") || DEFAULT_QWEN_MODEL,
  };
}

export function getAssistantMode(env: EnvLike = process.env): AssistantMode {
  return getQwenConfig(env).configured ? "qwen" : "template";
}

export type AssistantInput = { prompt: string; market?: string; context?: string };

export const QWEN_SYSTEM_PROMPT =
  "You are the SF Deals (OffMarketOS) real-estate assistant for investors. Help users find and understand off-market " +
  "and distressed properties from public records (tax delinquency, tax sales, liens, foreclosures, vacant, absentee and " +
  "estate signals). Be concise and practical. Only use facts in the provided context; never invent properties, owners, " +
  "prices or contact details. Say when data is missing. This is not legal, tax or investment advice.";

export type QwenPayload = {
  model: string;
  messages: { role: "system" | "user"; content: string }[];
  temperature: number;
  max_tokens: number;
};

/** OpenAI-compatible /chat/completions request body. */
export function buildQwenPayload(input: AssistantInput, model: string = DEFAULT_QWEN_MODEL): QwenPayload {
  const parts: string[] = [];
  const market = typeof input.market === "string" ? input.market.trim().slice(0, MAX_MARKET_CHARS) : "";
  const context = typeof input.context === "string" ? input.context.trim().slice(0, MAX_CONTEXT_CHARS) : "";
  if (market) parts.push(`Market: ${market}`);
  if (context) parts.push(`Context:\n${context}`);
  parts.push(input.prompt.trim());
  return {
    model,
    messages: [
      { role: "system", content: QWEN_SYSTEM_PROMPT },
      { role: "user", content: parts.join("\n\n") },
    ],
    temperature: 0.3,
    max_tokens: 800,
  };
}

export type AssistantRequestCheck = { ok: true; input: AssistantInput } | { ok: false; error: string };

/** Validate a POST /api/assistant body: { prompt: string, market?: string, context?: string }. */
export function validateAssistantRequest(raw: unknown): AssistantRequestCheck {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "Body must be a JSON object" };
  const r = raw as Record<string, unknown>;
  if (typeof r.prompt !== "string" || !r.prompt.trim()) return { ok: false, error: "prompt is required" };
  if (r.prompt.length > MAX_PROMPT_CHARS) return { ok: false, error: `prompt must be at most ${MAX_PROMPT_CHARS} characters` };
  if (r.market !== undefined && typeof r.market !== "string") return { ok: false, error: "market must be a string" };
  if (r.context !== undefined && typeof r.context !== "string") return { ok: false, error: "context must be a string" };
  const input: AssistantInput = { prompt: r.prompt.trim() };
  if (typeof r.market === "string" && r.market.trim()) input.market = r.market.trim().slice(0, MAX_MARKET_CHARS);
  if (typeof r.context === "string" && r.context.trim()) input.context = r.context.trim().slice(0, MAX_CONTEXT_CHARS);
  return { ok: true, input };
}

export type QwenUsage = { prompt_tokens: number; completion_tokens: number; total_tokens: number };
export type TemplateResult = { mode: "template"; connected: false; fallback: true };
export type QwenResult = { mode: "qwen"; connected: true; reply: string; model: string; usage: QwenUsage };
export type QwenError = { mode: "qwen"; connected: false; error: string; status: number };
export type AssistantResult = TemplateResult | QwenResult | QwenError;

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export const TEMPLATE_RESULT: TemplateResult = { mode: "template", connected: false, fallback: true };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);

export function parseUsage(u: unknown): QwenUsage {
  const o = (u && typeof u === "object" ? u : {}) as Record<string, unknown>;
  const p = num(o.prompt_tokens), c = num(o.completion_tokens);
  return { prompt_tokens: p, completion_tokens: c, total_tokens: num(o.total_tokens) || p + c };
}

/** Ask Qwen, or fall back to template mode when QWEN_API_KEY is unset (no network call is made then). */
export async function callQwenAssistant(
  input: AssistantInput,
  env: EnvLike = process.env,
  fetchImpl?: FetchLike,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<AssistantResult> {
  const apiKey = read(env, "QWEN_API_KEY");
  if (!apiKey) return TEMPLATE_RESULT;
  const { baseUrl, model } = getQwenConfig(env);
  const doFetch: FetchLike = fetchImpl ?? (globalThis.fetch as unknown as FetchLike);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await doFetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(buildQwenPayload(input, model)),
      signal: ctl.signal,
    });
    if (!res.ok) return { mode: "qwen", connected: false, error: `Qwen request failed (${res.status})`, status: res.status };
    const data = (await res.json()) as { model?: unknown; choices?: { message?: { content?: unknown } }[]; usage?: unknown } | null;
    const content = data?.choices?.[0]?.message?.content;
    const reply = typeof content === "string" ? content.trim() : "";
    if (!reply) return { mode: "qwen", connected: false, error: "Qwen returned an empty reply", status: 502 };
    return { mode: "qwen", connected: true, reply, model: typeof data?.model === "string" ? data.model : model, usage: parseUsage(data?.usage) };
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    return { mode: "qwen", connected: false, error: aborted ? "Qwen request timed out" : "Qwen request failed", status: aborted ? 504 : 502 };
  } finally {
    clearTimeout(timer);
  }
}
