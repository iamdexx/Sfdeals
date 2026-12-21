// POST/GET /api/assistant. Server-only: reads QWEN_API_KEY from the environment and never returns it.
// With no key, POST answers { mode: "template", fallback: true } and the browser keeps using its local
// template responder ("Preview: the assistant isn't connected yet"). No model is called without a key.
import { callQwenAssistant, getAssistantMode, getQwenConfig, validateAssistantRequest } from "@/lib/qwen";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  const mode = getAssistantMode();
  const { model } = getQwenConfig();
  return Response.json({ ok: true, mode, connected: mode === "qwen", model }, { headers: NO_STORE });
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, error: "Body must be valid JSON" }, { status: 400, headers: NO_STORE });
  }
  const check = validateAssistantRequest(body);
  if (!check.ok) return Response.json({ ok: false, error: check.error }, { status: 400, headers: NO_STORE });

  if (getAssistantMode() === "template") {
    return Response.json({ ok: true, mode: "template", connected: false, fallback: true }, { headers: NO_STORE });
  }

  // Credit metering hook (accounts phase): once the server-side credit ledger is live, require a signed-in user
  // here, check their balance, and after a successful reply debit usage.total_tokens before returning it.
  // Until then this endpoint is only reachable when QWEN_API_KEY is configured in Vercel.

  const result = await callQwenAssistant(check.input);
  if (result.mode === "qwen" && result.connected) {
    return Response.json({ ok: true, ...result }, { headers: NO_STORE });
  }
  if (result.mode === "qwen") {
    return Response.json({ ok: false, mode: "qwen", connected: false, error: result.error }, { status: 502, headers: NO_STORE });
  }
  return Response.json({ ok: true, ...result }, { headers: NO_STORE });
}
