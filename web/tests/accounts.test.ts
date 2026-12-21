import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { InMemoryAccountStore, hashToken, isAccountsEnabled, type AccountStore } from "../lib/accounts.ts";
import { GET, POST } from "../app/api/accounts/route.ts";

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

const post = (body: unknown) => new Request("http://localhost/api/accounts", { method: "POST", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) });

test("route: disabled by default, GET and POST answer 503 accounts_disabled", async () => {
  await withFlag(undefined, async () => {
    for (const res of [await GET(), await POST(post({ action: "magic_link_request", email: "a@example.com" }))]) {
      assert.equal(res.status, 503);
      assert.deepEqual(await res.json(), { ok: false, enabled: false, error: "accounts_disabled" });
    }
  });
  await withFlag("true", async () => assert.equal((await GET()).status, 503));
});

test("route: enabled stubs return session shape, validate input, and 501 for unconfigured providers", async () => {
  await withFlag("1", async () => {
    const g = await GET();
    assert.equal(g.status, 200);
    assert.deepEqual(await g.json(), { ok: true, enabled: true, session: null, user: null, balance: null });

    assert.equal((await POST(post("{nope"))).status, 400);
    assert.equal((await POST(post({ action: "delete_everything" }))).status, 400);
    assert.deepEqual(await (await POST(post({ action: "magic_link_request", email: "a@example.com", password: "x" }))).json(), { ok: false, enabled: true, error: "passwords_not_supported" });
    assert.equal((await POST(post({ action: "magic_link_request", email: "not-an-email" }))).status, 400);

    const ml = await POST(post({ action: "magic_link_request", email: "a@example.com" }));
    assert.equal(ml.status, 501);
    assert.equal((await ml.json()).provider, "email_sender");
    const go = await POST(post({ action: "google_oauth_start" }));
    assert.equal(go.status, 501);
    assert.equal((await go.json()).provider, "google_oauth");

    assert.equal((await POST(post({ action: "credit_debit", userId: "u", amount: 0, reason: "r", idempotencyKey: "k" }))).status, 400);
    assert.equal((await POST(post({ action: "credit_grant", userId: "u", amount: 5, reason: "r" }))).status, 400);
    const cd = await POST(post({ action: "credit_debit", userId: "u", amount: 5, reason: "search", idempotencyKey: "k1" }));
    assert.equal(cd.status, 501);
    assert.equal((await cd.json()).provider, "postgres");
  });
});
