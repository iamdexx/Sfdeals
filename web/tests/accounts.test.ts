import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { InMemoryAccountStore, hashToken, isAccountsEnabled, type AccountStore } from "../lib/accounts.ts";
import { GET, POST } from "../app/api/accounts/route.ts";
import { GET as assistantGET, POST as assistantPOST } from "../app/api/assistant/route.ts";
import {
  AI_CALL_CREDIT_COST,
  SESSION_COOKIE_NAME,
  buildGoogleAuthorizeUrl,
  buildSessionCookieHeader,
  clearSessionCookieHeader,
  debitAssistantCredit,
  getAuthProviderConfig,
  getDefaultAccountStore,
  getStarterCredits,
  grantStarterCreditsOnce,
  parseSessionCookie,
  refundAssistantCredit,
  sendMagicLinkEmail,
  setAccountStoreFactory,
  signSessionToken,
  verifySignedSessionToken,
  InMemoryAccountStore as MemStore,
} from "../lib/accounts.ts";

const T0 = Date.parse("2026-12-20T00:00:00Z");

test("isAccountsEnabled is false by default and only true for exactly \"1\"", () => {
  assert.equal(isAccountsEnabled({}), false);
  assert.equal(isAccountsEnabled({ ACCOUNTS_ENABLED: "" }), false);
  assert.equal(isAccountsEnabled({ ACCOUNTS_ENABLED: "0" }), false);
  assert.equal(isAccountsEnabled({ ACCOUNTS_ENABLED: "true" }), false);
  assert.equal(isAccountsEnabled({ ACCOUNTS_ENABLED: "yes" }), false);
  assert.equal(isAccountsEnabled({ ACCOUNTS_ENABLED: "1" }), true);
  const saved = process.env.ACCOUNTS_ENABLED;
  delete process.env.ACCOUNTS_ENABLED;
  try {
    assert.equal(isAccountsEnabled(), false);
  } finally {
    if (saved !== undefined) process.env.ACCOUNTS_ENABLED = saved;
  }
});

test("magic link: create stores only a hash, verify signs in once and opens a session", async () => {
  const store: AccountStore = new InMemoryAccountStore();
  const { token, record } = await store.createMagicLink("  Person@Example.COM ", undefined, T0);
  assert.equal(record.email, "person@example.com");
  assert.notEqual(record.tokenHash, token);
  assert.equal(record.tokenHash, await hashToken(token));
  assert.equal(record.consumedAt, null);

  const v = await store.verifyMagicLink(token, T0 + 1000);
  assert.equal(v.ok, true);
  if (!v.ok) return;
  assert.equal(v.user.email, "person@example.com");
  assert.equal(v.user.provider, "magic_link");
  assert.equal(v.session.userId, v.user.id);
  assert.notEqual(v.session.tokenHash, v.sessionToken);
  assert.equal((await store.getSessionByToken(v.sessionToken, T0 + 2000))?.userId, v.user.id);

  const again = await store.verifyMagicLink(token, T0 + 3000);
  assert.deepEqual(again, { ok: false, error: "consumed" });
  assert.deepEqual(await store.verifyMagicLink("not-a-token", T0), { ok: false, error: "invalid_token" });
});

test("magic link: expires after its TTL; a second sign-in reuses the same account", async () => {
  const store = new InMemoryAccountStore();
  const a = await store.createMagicLink("a@example.com", 60_000, T0);
  assert.deepEqual(await store.verifyMagicLink(a.token, T0 + 60_000), { ok: false, error: "expired" });

  const b = await store.createMagicLink("a@example.com", 60_000, T0);
  const first = await store.verifyMagicLink(b.token, T0 + 1000);
  const c = await store.createMagicLink("A@example.com", 60_000, T0 + 5000);
  const second = await store.verifyMagicLink(c.token, T0 + 6000);
  assert.ok(first.ok && second.ok);
  if (first.ok && second.ok) assert.equal(first.user.id, second.user.id);
});

test("credit ledger: grant and debit move the server-held balance and append rows", () => {
  const store = new InMemoryAccountStore();
  const u = store.createUser("buyer@example.com", "google");
  assert.equal(store.balance(u.id), 0);
  const g = store.grantCredits(u.id, 100, "manual_grant", "g-1", T0);
  assert.ok(g.ok && g.balance === 100 && g.entry.delta === 100 && !g.duplicate);
  const d = store.debitCredits(u.id, 30, "search", "d-1", T0 + 1);
  assert.ok(d.ok && d.balance === 70 && d.entry.delta === -30);
  assert.equal(store.balance(u.id), 70);
  const rows = store.listLedger(u.id);
  assert.deepEqual(rows.map((r) => [r.delta, r.reason, r.idempotencyKey]), [[100, "manual_grant", "g-1"], [-30, "search", "d-1"]]);
});

test("credit ledger: idempotency key dedupes retries; a reused key with different data conflicts", () => {
  const store = new InMemoryAccountStore();
  const u = store.createUser("buyer@example.com", "magic_link");
  store.grantCredits(u.id, 50, "manual_grant", "g-1");
  const retry = store.grantCredits(u.id, 50, "manual_grant", "g-1");
  assert.ok(retry.ok && retry.duplicate && retry.balance === 50);
  store.debitCredits(u.id, 20, "search", "d-1");
  const dretry = store.debitCredits(u.id, 20, "search", "d-1");
  assert.ok(dretry.ok && dretry.duplicate && dretry.balance === 30);
  assert.equal(store.listLedger(u.id).length, 2);
  assert.deepEqual(store.grantCredits(u.id, 5, "manual_grant", "d-1"), { ok: false, error: "idempotency_conflict", balance: 30 });
  assert.equal(store.balance(u.id), 30);
});

test("credit ledger: insufficient balance is rejected and writes nothing; bad input rejected", () => {
  const store = new InMemoryAccountStore();
  const u = store.createUser("buyer@example.com", "magic_link");
  store.grantCredits(u.id, 10, "manual_grant", "g-1");
  assert.deepEqual(store.debitCredits(u.id, 11, "search", "d-1"), { ok: false, error: "insufficient_balance", balance: 10 });
  assert.equal(store.balance(u.id), 10);
  assert.equal(store.listLedger(u.id).length, 1);
  assert.ok(store.debitCredits(u.id, 10, "search", "d-2").ok);
  assert.equal(store.balance(u.id), 0);
  for (const bad of [0, -5, 1.5, Number.NaN]) assert.equal((store.grantCredits(u.id, bad, "x", "k" + bad) as { error?: string }).error, "invalid_amount");
  assert.equal((store.debitCredits("nobody", 1, "x", "k-none") as { error?: string }).error, "unknown_user");
});

test("no password fields exist in the accounts module, schema or route", () => {
  const schema = readFileSync(new URL("../lib/accounts-schema.sql", import.meta.url), "utf8");
  assert.doesNotMatch(schema, /password/i);
  for (const table of ["users", "auth_magic_links", "auth_sessions", "credit_ledger"]) assert.match(schema, new RegExp("CREATE TABLE IF NOT EXISTS " + table + "\\b"));
  const lib = readFileSync(new URL("../lib/accounts.ts", import.meta.url), "utf8");
  assert.doesNotMatch(lib, /password\s*[?:]/i);
  const store = new InMemoryAccountStore();
  const u = store.createUser("x@example.com", "google");
  assert.deepEqual(Object.keys(u).sort(), ["createdAt", "email", "id", "provider"]);
});

async function withFlag<T>(value: string | undefined, fn: () => Promise<T>): Promise<T> {
  const saved = process.env.ACCOUNTS_ENABLED;
  if (value === undefined) delete process.env.ACCOUNTS_ENABLED;
  else process.env.ACCOUNTS_ENABLED = value;
  try {
    return await fn();
  } finally {
    if (saved === undefined) delete process.env.ACCOUNTS_ENABLED;
    else process.env.ACCOUNTS_ENABLED = saved;
  }
}


test("route: disabled by default, GET and POST answer 503 accounts_disabled", async () => {
  await withFlag(undefined, async () => {
    for (const res of [await GET(), await POST(post({ action: "magic_link_request", email: "a@example.com" }))]) {
      assert.equal(res.status, 503);
      assert.deepEqual(await res.json(), { ok: false, enabled: false, error: "accounts_disabled" });
    }
  });
  await withFlag("true", async () => assert.equal((await GET()).status, 503));
});

const ENV_KEYS = [
  "ACCOUNTS_ENABLED", "ACCOUNTS_STARTER_CREDITS", "SESSION_SECRET", "RESEND_API_KEY", "MAGIC_LINK_FROM",
  "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REDIRECT_URI", "ADMIN_CREDIT_SECRET", "DATABASE_URL", "QWEN_API_KEY", "NODE_ENV",
];

async function withEnv<T>(vars: Record<string, string | undefined>, fn: () => Promise<T>): Promise<T> {
  const env = process.env as Record<string, string | undefined>;
  const saved: Record<string, string | undefined> = {};
  for (const k of ENV_KEYS) saved[k] = env[k];
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }
  try {
    return await fn();
  } finally {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete env[k];
      else env[k] = saved[k];
    }
  }
}

function freshStore() {
  const store = new MemStore();
  setAccountStoreFactory(() => store);
  return store;
}

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/accounts", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });

const cookieFrom = (res: Response) => (res.headers.get("set-cookie") ?? "").split(";")[0];

test("route: disabled by default, GET and POST answer 503 accounts_disabled", async () => {
  await withFlag(undefined, async () => {
    for (const res of [await GET(), await POST(post({ action: "magic_link_request", email: "a@example.com" })), await POST(post({ action: "magic_link_verify", token: "x" }))]) {
      assert.equal(res.status, 503);
      assert.deepEqual(await res.json(), { ok: false, enabled: false, error: "accounts_disabled" });
    }
  });
  await withFlag("true", async () => assert.equal((await GET()).status, 503));
});

test("route: enabled GET validates input, rejects passwords, reports unconfigured providers", async () => {
  await withEnv({ ACCOUNTS_ENABLED: "1", RESEND_API_KEY: undefined, MAGIC_LINK_FROM: undefined, GOOGLE_CLIENT_ID: undefined, GOOGLE_CLIENT_SECRET: undefined, GOOGLE_REDIRECT_URI: undefined, ACCOUNTS_STARTER_CREDITS: undefined }, async () => {
    freshStore();
    const g = await GET(new Request("http://localhost/api/accounts"));
    assert.equal(g.status, 200);
    const gj = await g.json();
    assert.equal(gj.ok, true);
    assert.equal(gj.enabled, true);
    assert.equal(gj.authenticated, false);
    assert.equal(gj.user, null);
    assert.equal(gj.balance, null);
    assert.equal(gj.starterCredits, 0);
    assert.equal(gj.providers.magicLinkConfigured, false);

    assert.equal((await POST(post("{nope"))).status, 400);
    assert.equal((await POST(post({ action: "delete_everything" }))).status, 400);
    assert.deepEqual(await (await POST(post({ action: "magic_link_request", email: "a@example.com", password: "x" }))).json(), { ok: false, enabled: true, error: "passwords_not_supported" });
    assert.equal((await POST(post({ action: "magic_link_verify", token: "x", password: "x" }))).status, 400);
    assert.equal((await POST(post({ action: "magic_link_request", email: "not-an-email" }))).status, 400);

    const ml = await POST(post({ action: "magic_link_request", email: "a@example.com" }));
    assert.equal(ml.status, 501);
    assert.equal((await ml.json()).error, "email_provider_not_configured");
    const go = await POST(post({ action: "google_oauth_start" }));
    assert.equal(go.status, 501);
    assert.equal((await go.json()).error, "google_oauth_not_configured");
  });
});

test("session cookie: sign, verify, tamper and wrong-secret rejection; HttpOnly attributes", async () => {
  await withEnv({ SESSION_SECRET: "unit-test-session-secret-0123456789", NODE_ENV: "test" }, async () => {
    const token = "ab".repeat(32);
    const signed = await signSessionToken(token);
    assert.ok(signed && signed.startsWith(token + "."));
    assert.equal(await verifySignedSessionToken(signed), token);
    assert.equal(await verifySignedSessionToken(token), null, "unsigned rejected");
    const flipped = signed!.slice(0, -2) + (signed!.endsWith("AA") ? "BB" : "AA");
    assert.equal(await verifySignedSessionToken(flipped), null, "tampered signature rejected");
    assert.equal(await verifySignedSessionToken("cd".repeat(32) + signed!.slice(64)), null, "swapped token rejected");
    assert.equal(await verifySignedSessionToken(signed, { SESSION_SECRET: "another-session-secret-abcdefgh", NODE_ENV: "test" }), null, "other secret rejected");

    const header = await buildSessionCookieHeader(token);
    assert.ok(header);
    assert.match(header!, new RegExp("^" + SESSION_COOKIE_NAME + "="));
    assert.match(header!, /HttpOnly/);
    assert.match(header!, /Path=\//);
    assert.match(header!, /SameSite=Lax/);
    assert.doesNotMatch(header!, /Secure/);
    assert.equal(await parseSessionCookie("theme=dark; " + header!.split(";")[0]), token);
    assert.equal(await parseSessionCookie("theme=dark"), null);
    assert.equal(await parseSessionCookie(null), null);
    assert.match(clearSessionCookieHeader(), /Max-Age=0/);
    assert.match(clearSessionCookieHeader(), /HttpOnly/);
  });
  await withEnv({ SESSION_SECRET: "unit-test-session-secret-0123456789", NODE_ENV: "production" }, async () => {
    assert.match((await buildSessionCookieHeader("ab".repeat(32)))!, /; Secure$/);
    assert.match(clearSessionCookieHeader(), /; Secure$/);
  });
  await withEnv({ SESSION_SECRET: undefined, NODE_ENV: "production" }, async () => {
    assert.equal(await signSessionToken("ab".repeat(32)), null, "no dev fallback in production");
    assert.equal(await buildSessionCookieHeader("ab".repeat(32)), null);
  });
  await withEnv({ SESSION_SECRET: undefined, NODE_ENV: "development" }, async () => {
    const s = await signSessionToken("ab".repeat(32));
    assert.equal(await verifySignedSessionToken(s), "ab".repeat(32), "dev fallback works outside production");
  });
});

test("starter credits: default 0, configurable, granted at most once per user", () => {
  assert.equal(getStarterCredits({}), 0);
  for (const bad of ["", "-1", "1.5", "abc", "1e3"]) assert.equal(getStarterCredits({ ACCOUNTS_STARTER_CREDITS: bad }), 0, bad);
  assert.equal(getStarterCredits({ ACCOUNTS_STARTER_CREDITS: "5" }), 5);
  assert.equal(getStarterCredits({ ACCOUNTS_STARTER_CREDITS: "0" }), 0);

  const store = new InMemoryAccountStore();
  const u = store.createUser("starter@example.com", "magic_link");
  const zero = grantStarterCreditsOnce(store, u.id, getStarterCredits({}));
  assert.ok(zero.ok && zero.balance === 0);
  assert.equal(store.listLedger(u.id).length, 0);

  const a = grantStarterCreditsOnce(store, u.id, 5);
  const b = grantStarterCreditsOnce(store, u.id, 5);
  assert.ok(a.ok && a.balance === 5 && !a.duplicate);
  assert.ok(b.ok && b.balance === 5 && b.duplicate);
  assert.equal(store.listLedger(u.id).length, 1);
  assert.equal(store.listLedger(u.id)[0].idempotencyKey, "starter:" + u.id);
  assert.equal((grantStarterCreditsOnce(store, "nobody", 5) as { error?: string }).error, "unknown_user");
});

test("provider config reports booleans only and never secret values", () => {
  const none = getAuthProviderConfig({});
  assert.deepEqual(none, { databaseConfigured: false, sessionSecretConfigured: false, magicLinkConfigured: false, googleConfigured: false, adminCreditSecretConfigured: false });
  const all = getAuthProviderConfig({
    DATABASE_URL: "postgres://secret-db", SESSION_SECRET: "0123456789abcdef", RESEND_API_KEY: "re_secret", MAGIC_LINK_FROM: "a@b.c",
    GOOGLE_CLIENT_ID: "gid", GOOGLE_CLIENT_SECRET: "gsecret", GOOGLE_REDIRECT_URI: "https://x/cb", ADMIN_CREDIT_SECRET: "adm-secret",
  });
  assert.deepEqual(all, { databaseConfigured: true, sessionSecretConfigured: true, magicLinkConfigured: true, googleConfigured: true, adminCreditSecretConfigured: true });
  assert.doesNotMatch(JSON.stringify(all), /secret/);
  assert.equal(getAuthProviderConfig({ RESEND_API_KEY: "re_x" }).magicLinkConfigured, false);
});

test("Google authorize URL builder and Resend sender (mocked fetch, no network)", async () => {
  assert.equal(buildGoogleAuthorizeUrl("st", {}), null);
  const url = buildGoogleAuthorizeUrl("state-123", { GOOGLE_CLIENT_ID: "gid.apps", GOOGLE_CLIENT_SECRET: "gsecret", GOOGLE_REDIRECT_URI: "https://sfdeals.vercel.app/api/accounts/google/callback" });
  assert.ok(url);
  const u = new URL(url!);
  assert.equal(u.origin + u.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(u.searchParams.get("client_id"), "gid.apps");
  assert.equal(u.searchParams.get("response_type"), "code");
  assert.equal(u.searchParams.get("state"), "state-123");
  assert.match(u.searchParams.get("scope") ?? "", /email/);
  assert.equal(url!.includes("gsecret"), false, "client secret never in the authorize URL");

  let calls = 0;
  const okFetch = async (_url: string, init: { headers: Record<string, string>; body: string }) => {
    calls++;
    assert.equal(init.headers.Authorization, "Bearer re_test");
    assert.deepEqual(JSON.parse(init.body).to, ["p@example.com"]);
    return { ok: true, status: 200 };
  };
  assert.deepEqual(await sendMagicLinkEmail("p@example.com", "https://x/verify?token=t", {}, okFetch), { ok: false, error: "email_provider_not_configured" });
  assert.equal(calls, 0);
  assert.deepEqual(await sendMagicLinkEmail("P@Example.com", "https://x/verify?token=t", { RESEND_API_KEY: "re_test", MAGIC_LINK_FROM: "SF Deals <noreply@example.com>" }, okFetch), { ok: true });
  assert.equal(calls, 1);
  const failFetch = async () => ({ ok: false, status: 422 });
  assert.deepEqual(await sendMagicLinkEmail("p@example.com", "https://x/v", { RESEND_API_KEY: "re_test", MAGIC_LINK_FROM: "n@example.com" }, failFetch), { ok: false, error: "email_send_failed", status: 422 });
});

test("route: magic_link_verify sets HttpOnly cookie, grants starter credits once; GET sees session; logout clears", async () => {
  await withEnv({ ACCOUNTS_ENABLED: "1", ACCOUNTS_STARTER_CREDITS: "3", SESSION_SECRET: "unit-test-session-secret-0123456789", NODE_ENV: "test" }, async () => {
    const store = freshStore();
    const first = await store.createMagicLink("new@example.com");
    const r1 = await POST(post({ action: "magic_link_verify", token: first.token }));
    assert.equal(r1.status, 200);
    const setCookie = r1.headers.get("set-cookie") ?? "";
    assert.match(setCookie, /^sfd_session=/);
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Lax/);
    const j1 = await r1.json();
    assert.equal(j1.ok, true);
    assert.equal(j1.user.email, "new@example.com");
    assert.equal(j1.balance, 3);
    const cookie = cookieFrom(r1);

    // Token is single-use.
    assert.equal((await POST(post({ action: "magic_link_verify", token: first.token }))).status, 401);
    assert.equal((await POST(post({ action: "magic_link_verify", token: "bogus" }))).status, 401);

    const g = await GET(new Request("http://localhost/api/accounts", { headers: { cookie } }));
    const gj = await g.json();
    assert.equal(gj.authenticated, true);
    assert.equal(gj.user.email, "new@example.com");
    assert.equal(gj.balance, 3);
    assert.equal(gj.starterCredits, 3);

    // Tampered cookie is not signed in.
    const tampered = await GET(new Request("http://localhost/api/accounts", { headers: { cookie: cookie.slice(0, -3) + "xyz" } }));
    assert.equal((await tampered.json()).authenticated, false);

    // Second sign-in of the same user does not grant starter credits again.
    const second = await store.createMagicLink("new@example.com");
    const r2 = await POST(post({ action: "magic_link_verify", token: second.token }));
    assert.equal((await r2.json()).balance, 3);

    const out = await POST(post({ action: "logout" }, { cookie }));
    assert.equal(out.status, 200);
    assert.match(out.headers.get("set-cookie") ?? "", /^sfd_session=;.*Max-Age=0/);
    assert.equal((await out.json()).revoked, true);
    const after = await GET(new Request("http://localhost/api/accounts", { headers: { cookie } }));
    assert.equal((await after.json()).authenticated, false, "revoked session is dead server-side");
  });
});

test("route: admin-guarded credit grant rejects missing/wrong secret and grants idempotently", async () => {
  await withEnv({ ACCOUNTS_ENABLED: "1", ADMIN_CREDIT_SECRET: undefined }, async () => {
    const store = freshStore();
    const u = store.createUser("paid@example.com", "magic_link");
    const body = { action: "credit_grant", userId: u.id, amount: 10, reason: "manual_grant", idempotencyKey: "adm-1" };
    assert.equal((await POST(post(body))).status, 503);
    assert.equal(store.balance(u.id), 0);

    process.env.ADMIN_CREDIT_SECRET = "admin-secret-for-test";
    assert.equal((await POST(post(body))).status, 401);
    assert.equal((await POST(post(body, { "x-admin-secret": "wrong" }))).status, 401);
    assert.equal(store.balance(u.id), 0);

    const ok = await POST(post(body, { "x-admin-secret": "admin-secret-for-test" }));
    assert.equal(ok.status, 200);
    assert.deepEqual(await ok.json(), { ok: true, enabled: true, balance: 10, duplicate: false });
    const again = await POST(post(body, { "x-admin-secret": "admin-secret-for-test" }));
    assert.equal((await again.json()).duplicate, true);
    assert.equal(store.balance(u.id), 10);
    assert.equal((await POST(post({ ...body, userId: "nobody", idempotencyKey: "adm-2" }, { "x-admin-secret": "admin-secret-for-test" }))).status, 404);
    assert.equal((await POST(post({ ...body, amount: 0 }, { "x-admin-secret": "admin-secret-for-test" }))).status, 400);
  });
});

test("AI credits: debit one per call, idempotent per request, refund once on failure", () => {
  assert.equal(AI_CALL_CREDIT_COST, 1);
  const store = new InMemoryAccountStore();
  const u = store.createUser("ai@example.com", "magic_link");
  assert.equal((debitAssistantCredit(store, u.id, "req-000000") as { error?: string }).error, "insufficient_balance");
  store.grantCredits(u.id, 2, "manual_grant", "seed");
  const d = debitAssistantCredit(store, u.id, "req-000001");
  assert.ok(d.ok && d.balance === 1 && !d.duplicate);
  const retry = debitAssistantCredit(store, u.id, "req-000001");
  assert.ok(retry.ok && retry.duplicate && retry.balance === 1);
  const rf = refundAssistantCredit(store, u.id, "req-000001");
  assert.ok(rf.ok && rf.balance === 2 && !rf.duplicate);
  const rf2 = refundAssistantCredit(store, u.id, "req-000001");
  assert.ok(rf2.ok && rf2.duplicate && rf2.balance === 2);
  assert.equal((refundAssistantCredit(store, u.id, "never-debited") as { error?: string }).error, "invalid_request");
  assert.equal(store.balance(u.id), 2);
});

async function signedInCookie(store: MemStore, email: string, credits: number): Promise<{ cookie: string; userId: string }> {
  const { token } = await store.createMagicLink(email);
  const res = await POST(post({ action: "magic_link_verify", token }));
  const j = await res.json();
  if (credits > 0) store.grantCredits(j.user.id, credits, "manual_grant", "seed-" + j.user.id);
  return { cookie: cookieFrom(res), userId: j.user.id };
}

const askAssistant = (body: unknown, cookie?: string) =>
  assistantPOST(new Request("http://localhost/api/assistant", { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) }));

test("assistant route: template fallback without key; metering only when accounts enabled", async () => {
  const realFetch = globalThis.fetch;
  try {
    await withEnv({ QWEN_API_KEY: undefined, ACCOUNTS_ENABLED: undefined }, async () => {
      const g = await (await assistantGET()).json();
      assert.deepEqual(g, { ok: true, mode: "template", connected: false, model: g.model, metered: false });
      const p = await askAssistant({ prompt: "hot deals" });
      assert.equal(p.status, 200);
      assert.deepEqual(await p.json(), { ok: true, mode: "template", connected: false, fallback: true });
    });

    let upstream: "ok" | "fail" = "ok";
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      if (upstream === "fail") return new Response("{}", { status: 500 });
      return new Response(JSON.stringify({ model: "qwen-plus", choices: [{ message: { content: "Two deals." } }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } }), { status: 200 });
    }) as typeof fetch;

    await withEnv({ QWEN_API_KEY: "test-key-not-real", ACCOUNTS_ENABLED: undefined }, async () => {
      const p = await askAssistant({ prompt: "hot deals" });
      assert.equal(p.status, 200);
      const j = await p.json();
      assert.equal(j.reply, "Two deals.");
      assert.equal(j.metered, false);
    });

    await withEnv({ QWEN_API_KEY: "test-key-not-real", ACCOUNTS_ENABLED: "1", SESSION_SECRET: "unit-test-session-secret-0123456789", NODE_ENV: "test", ACCOUNTS_STARTER_CREDITS: undefined }, async () => {
      assert.equal((await (await assistantGET()).json()).metered, true);
      const store = freshStore();
      const before = calls;
      assert.equal((await askAssistant({ prompt: "hot deals" })).status, 401, "anonymous rejected when metered");
      assert.equal(calls, before);

      const broke = await signedInCookie(store, "broke@example.com", 0);
      const r402 = await askAssistant({ prompt: "hot deals" }, broke.cookie);
      assert.equal(r402.status, 402);
      assert.equal((await r402.json()).error, "insufficient_credits");
      assert.equal(calls, before, "no Qwen call without credits");

      const rich = await signedInCookie(store, "rich@example.com", 2);
      const ok = await askAssistant({ prompt: "hot deals", requestId: "req-aaaa1111" }, rich.cookie);
      assert.equal(ok.status, 200);
      const oj = await ok.json();
      assert.equal(oj.reply, "Two deals.");
      assert.equal(oj.creditsSpent, 1);
      assert.equal(oj.balanceAfter, 1);
      assert.deepEqual(oj.usage, { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 });

      upstream = "fail";
      const bad = await askAssistant({ prompt: "hot deals", requestId: "req-bbbb2222" }, rich.cookie);
      assert.equal(bad.status, 500);
      const bj = await bad.json();
      assert.equal(bj.creditsSpent, 0);
      assert.equal(bj.refunded, true);
      assert.equal(bj.balanceAfter, 1, "credit refunded after upstream error");
      assert.equal(store.balance(rich.userId), 1);
    });
  } finally {
    globalThis.fetch = realFetch;
    setAccountStoreFactory(null);
  }
});

test("default account store is a shared in-memory store until a Postgres factory is set", () => {
  setAccountStoreFactory(null);
  const a = getDefaultAccountStore();
  assert.ok(a instanceof InMemoryAccountStore);
  assert.equal(getDefaultAccountStore(), a);
});
