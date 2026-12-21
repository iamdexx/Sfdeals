// Accounts API: passwordless sign-in (magic link or Google), server-side sessions and the credit ledger.
// Behind ACCOUNTS_ENABLED (OFF unless exactly "1"). While OFF every method answers 503 accounts_disabled,
// and the public site is unaffected: no page reads this route, and nothing here gates, masks or redirects.
// No passwords (a body containing "password" is rejected) and no payment capture.

import {
  buildGoogleAuthorizeUrl,
  buildSessionCookieHeader,
  clearSessionCookieHeader,
  getAuthProviderConfig,
  getDefaultAccountStore,
  getSessionSecret,
  getSessionUser,
  getStarterCredits,
  grantStarterCreditsOnce,
  isAccountsEnabled,
  isAdminCreditSecretValid,
  isValidEmail,
  parseSessionCookie,
  sendMagicLinkEmail,
  type EmailFetchLike,
} from "../../../lib/accounts.ts";

export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "no-store" };

function json(body: unknown, status: number, extra?: Record<string, string>): Response {
  return Response.json(body, { status, headers: { ...HEADERS, ...(extra ?? {}) } });
}

function disabled(): Response {
  return json({ ok: false, enabled: false, error: "accounts_disabled" }, 503);
}

function bad(error: string): Response {
  return json({ ok: false, enabled: true, error }, 400);
}

/** Current session (from the signed sfd_session cookie) and server-held balance. */
export async function GET(req?: Request): Promise<Response> {
  if (!isAccountsEnabled()) return disabled();
  const store = getDefaultAccountStore();
  const found = req ? await getSessionUser(store, req.headers.get("cookie")) : null;
  return json(
    {
      ok: true,
      enabled: true,
      authenticated: !!found,
      user: found ? { id: found.user.id, email: found.user.email, provider: found.user.provider } : null,
      balance: found ? store.balance(found.user.id) : null,
      starterCredits: getStarterCredits(),
      providers: getAuthProviderConfig(),
    },
    200,
  );
}

const ACTIONS = ["magic_link_request", "magic_link_verify", "google_oauth_start", "logout", "credit_grant"] as const;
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

/** Public base URL for magic links: MAGIC_LINK_BASE_URL if set, otherwise the request origin. */
function magicLinkBase(req: Request): string {
  const env = (process.env.MAGIC_LINK_BASE_URL ?? "").trim().replace(/\/+$/, "");
  return env || new URL(req.url).origin;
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
  const store = getDefaultAccountStore();

  switch (b.action) {
    case "magic_link_request": {
      if (!isValidEmail(b.email)) return bad("invalid_email");
      if (!getAuthProviderConfig().magicLinkConfigured) return json({ ok: false, enabled: true, error: "email_provider_not_configured" }, 501);
      const { token } = await store.createMagicLink(b.email);
      const link = `${magicLinkBase(req)}/api/accounts/verify?token=${encodeURIComponent(token)}`;
      const sent = await sendMagicLinkEmail(b.email, link, process.env, undefined as EmailFetchLike | undefined);
      if (!sent.ok) return json({ ok: false, enabled: true, error: sent.error }, sent.error === "email_provider_not_configured" ? 501 : 502);
      // Same answer whether or not the address has an account, so accounts cannot be enumerated.
      return json({ ok: true, enabled: true, sent: true }, 200);
    }

    case "magic_link_verify": {
      if (!isNonEmptyString(b.token, 200)) return bad("invalid_token");
      if (!getSessionSecret()) return json({ ok: false, enabled: true, error: "session_secret_not_configured" }, 503);
      const v = await store.verifyMagicLink(b.token);
      if (!v.ok) return json({ ok: false, enabled: true, error: v.error }, 401);
      grantStarterCreditsOnce(store, v.user.id, getStarterCredits());
      const cookie = await buildSessionCookieHeader(v.sessionToken);
      if (!cookie) {
        await store.revokeSession(v.sessionToken);
        return json({ ok: false, enabled: true, error: "session_secret_not_configured" }, 503);
      }
      return json(
        { ok: true, enabled: true, user: { id: v.user.id, email: v.user.email, provider: v.user.provider }, balance: store.balance(v.user.id) },
        200,
        { "Set-Cookie": cookie },
      );
    }

    case "google_oauth_start": {
      const state = crypto.randomUUID();
      const authorizeUrl = buildGoogleAuthorizeUrl(state);
      if (!authorizeUrl) return json({ ok: false, enabled: true, error: "google_oauth_not_configured" }, 501);
      return json({ ok: true, enabled: true, authorizeUrl, state }, 200);
    }

    case "logout": {
      const token = await parseSessionCookie(req.headers.get("cookie"));
      const revoked = token ? await store.revokeSession(token) : false;
      return json({ ok: true, enabled: true, revoked }, 200, { "Set-Cookie": clearSessionCookieHeader() });
    }

    case "credit_grant": {
      if (!getAuthProviderConfig().adminCreditSecretConfigured) return json({ ok: false, enabled: true, error: "admin_credit_secret_not_configured" }, 503);
      if (!(await isAdminCreditSecretValid(req.headers.get("x-admin-secret")))) return json({ ok: false, enabled: true, error: "unauthorized" }, 401);
      if (!isNonEmptyString(b.userId, 100)) return bad("invalid_user_id");
      if (!isPositiveInt(b.amount)) return bad("invalid_amount");
      if (!isNonEmptyString(b.reason)) return bad("invalid_reason");
      if (!isNonEmptyString(b.idempotencyKey)) return bad("invalid_idempotency_key");
      const r = store.grantCredits(b.userId, b.amount, b.reason, b.idempotencyKey);
      if (!r.ok) return json({ ok: false, enabled: true, error: r.error, balance: r.balance }, r.error === "unknown_user" ? 404 : 409);
      return json({ ok: true, enabled: true, balance: r.balance, duplicate: r.duplicate }, 200);
    }
  }
}
