// POST/GET /api/assistant. Server-only: reads QWEN_API_KEY from the environment and never returns it.
// With no key, POST answers { mode: "template", fallback: true } and the browser keeps using its local
// template responder ("Preview: the assistant isn't connected yet"). No model is called without a key.
// Credit metering runs only when QWEN_API_KEY is set AND ACCOUNTS_ENABLED === "1": the caller must hold a
// valid sfd_session cookie, one credit is debited before the call and refunded if Qwen fails.
// This endpoint never gates or changes any public page.
import { callQwenAssistant, getAssistantMode, getQwenConfig, validateAssistantRequest } from "../../../lib/qwen.ts";
import { debitAssistantCredit, getDefaultAccountStore, getSessionUser, isAccountsEnabled, refundAssistantCredit } from "../../../lib/accounts.ts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

function reply(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

export async function GET() {
  const mode = getAssistantMode();
  const { model } = getQwenConfig();
  return reply({ ok: true, mode, connected: mode === "qwen", model, metered: isAccountsEnabled() });
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return reply({ ok: false, error: "Body must be valid JSON" }, 400);
  }
  const check = validateAssistantRequest(body);
  if (!check.ok) return reply({ ok: false, error: check.error }, 400);

  if (getAssistantMode() === "template") {
    return reply({ ok: true, mode: "template", connected: false, fallback: true });
  }

  if (!isAccountsEnabled()) {
    const result = await callQwenAssistant(check.input);
    if (result.mode === "qwen" && result.connected) return reply({ ok: true, ...result, metered: false });
    if (result.mode === "qwen") return reply({ ok: false, mode: "qwen", connected: false, error: result.error, metered: false }, 502);
    return reply({ ok: true, ...result, metered: false });
  }

  const store = getDefaultAccountStore();
  const found = await getSessionUser(store, req.headers.get("cookie"));
  if (!found) return reply({ ok: false, mode: "qwen", metered: true, error: "not_signed_in" }, 401);

  const rawId = (body as Record<string, unknown>).requestId;
  const requestId = typeof rawId === "string" && /^[A-Za-z0-9_-]{8,100}$/.test(rawId) ? rawId : crypto.randomUUID();
  const debit = debitAssistantCredit(store, found.user.id, requestId);
  if (!debit.ok) {
    if (debit.error === "insufficient_balance") {
      return reply({ ok: false, mode: "qwen", metered: true, error: "insufficient_credits", balance: debit.balance }, 402);
    }
    return reply({ ok: false, mode: "qwen", metered: true, error: debit.error }, 409);
  }

  let result;
  try {
    result = await callQwenAssistant(check.input);
  } catch {
    result = { mode: "qwen" as const, connected: false as const, error: "Qwen request failed", status: 502 };
  }
  if (!(result.mode === "qwen" && result.connected)) {
    const refund = refundAssistantCredit(store, found.user.id, requestId);
    const status = result.mode === "qwen" ? result.status : 502;
    const error = result.mode === "qwen" ? result.error : "Qwen unavailable";
    return reply(
      { ok: false, mode: "qwen", connected: false, metered: true, error, creditsSpent: 0, refunded: refund.ok, balanceAfter: store.balance(found.user.id) },
      status >= 400 && status < 600 ? status : 502,
    );
  }
  return reply({ ok: true, ...result, metered: true, creditsSpent: debit.duplicate ? 0 : 1, balanceAfter: store.balance(found.user.id) });
}
