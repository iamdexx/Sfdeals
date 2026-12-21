// Accounts API scaffold: passwordless sign-in (magic link or Google) and the server-side credit ledger.
// Behind ACCOUNTS_ENABLED (OFF unless exactly "1"). While OFF every method answers 503 accounts_disabled,
// and the public site is unaffected: no page reads this route, and nothing here gates, masks or redirects.
// No passwords and no payment capture. External providers (email sender, Google OAuth, Postgres) are not
// configured, so enabled requests validate input and then answer 501 instead of pretending to succeed.

import { isAccountsEnabled, isValidEmail } from "../../../lib/accounts.ts";

export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "no-store" };

function json(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: HEADERS });
}

function disabled(): Response {
  return json({ ok: false, enabled: false, error: "accounts_disabled" }, 503);
}

function notConfigured(provider: string): Response {
  return json({ ok: false, enabled: true, error: "not_configured", provider }, 501);
}

function bad(error: string): Response {
  return json({ ok: false, enabled: true, error }, 400);
}

/** Current session and server-held balance. No session store is configured, so nobody is signed in. */
export async function GET(): Promise<Response> {
  if (!isAccountsEnabled()) return disabled();
  return json({ ok: true, enabled: true, session: null, user: null, balance: null }, 200);
}

const ACTIONS = ["magic_link_request", "google_oauth_start", "credit_debit", "credit_grant"] as const;
type Action = (typeof ACTIONS)[number];

function isAction(v: unknown): v is Action {
  return typeof v === "string" && (ACTIONS as readonly string[]).includes(v);
}

function isPositiveInt(v: unknown): v is number {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0;
}

function isNonEmptyString(v: unknown, max = 200): v is string {
  return typeof v === "string" && v.trim().length > 0 && v.length <= max;
}

export async function POST(req: Request): Promise<Response> {
  if (!isAccountsEnabled()) return disabled();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return bad("invalid_json");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return bad("invalid_body");
  const b = body as Record<string, unknown>;
  if ("password" in b) return bad("passwords_not_supported");
  if (!isAction(b.action)) return bad("unknown_action");

  switch (b.action) {
    case "magic_link_request":
      if (!isValidEmail(b.email)) return bad("invalid_email");
      return notConfigured("email_sender");
    case "google_oauth_start":
      return notConfigured("google_oauth");
    case "credit_debit":
    case "credit_grant":
      if (!isNonEmptyString(b.userId, 100)) return bad("invalid_user_id");
      if (!isPositiveInt(b.amount)) return bad("invalid_amount");
      if (!isNonEmptyString(b.reason)) return bad("invalid_reason");
      if (!isNonEmptyString(b.idempotencyKey)) return bad("invalid_idempotency_key");
      return notConfigured("postgres");
  }
}
