// Server-side accounts (passwordless: magic link or Google) and append-only credit ledger.
// Scaffold for the next phase (docs/specs/auth-and-token-billing.md). Everything here is behind
// ACCOUNTS_ENABLED, which is OFF unless the env value is exactly "1". No passwords and no payment capture.
//
// Not marked with `import "server-only"`: that package throws under plain `node --test`. Instead the
// module refuses to load in a browser, so it can never ship account or ledger logic to the client.

if (typeof window !== "undefined") {
  throw new Error("lib/accounts.ts is server-only and must not run in the browser");
}

export type EnvLike = Record<string, string | undefined>;

/** True only when ACCOUNTS_ENABLED is exactly "1". Default OFF. */
export function isAccountsEnabled(env: EnvLike = process.env): boolean {
  return env.ACCOUNTS_ENABLED === "1";
}

export type AuthProvider = "magic_link" | "google";

export interface UserAccount {
  id: string;
  email: string;
  provider: AuthProvider;
  createdAt: string;
}

/** One-time sign-in link. Only a hash of the token is stored; the raw token goes out by email once. */
export interface MagicLinkToken {
  id: string;
  email: string;
  tokenHash: string;
  expiresAt: string;
  consumedAt: string | null;
  createdAt: string;
}

/** Server-held session. Only a hash of the session token is stored. */
export interface AccountSession {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  createdAt: string;
}

/** Append-only ledger row. delta > 0 grants, delta < 0 debits. Balance is the sum of deltas. */
export interface CreditLedgerEntry {
  id: string;
  userId: string;
  delta: number;
  reason: string;
  idempotencyKey: string;
  createdAt: string;
}

export type LedgerResult =
  | { ok: true; entry: CreditLedgerEntry; balance: number; duplicate: boolean }
  | { ok: false; error: "insufficient_balance" | "invalid_amount" | "invalid_request" | "unknown_user" | "idempotency_conflict"; balance: number };

export type MagicLinkVerifyResult =
  | { ok: true; user: UserAccount; session: AccountSession; sessionToken: string }
  | { ok: false; error: "invalid_token" | "expired" | "consumed" };

/** Storage adapter. A Postgres adapter (see accounts-schema.sql) implements the same contract later. */
export interface AccountStore {
  getUser(id: string): UserAccount | null;
  getUserByEmail(email: string): UserAccount | null;
  createUser(email: string, provider: AuthProvider): UserAccount;
  createMagicLink(email: string, ttlMs?: number, now?: number): Promise<{ token: string; record: MagicLinkToken }>;
  verifyMagicLink(token: string, now?: number): Promise<MagicLinkVerifyResult>;
  getSessionByToken(sessionToken: string, now?: number): Promise<AccountSession | null>;
  /** Revoke a server-held session (logout). Returns true if a live session was found and removed. */
  revokeSession(sessionToken: string): Promise<boolean>;
  balance(userId: string): number;
  grantCredits(userId: string, amount: number, reason: string, idempotencyKey: string, now?: number): LedgerResult;
  debitCredits(userId: string, amount: number, reason: string, idempotencyKey: string, now?: number): LedgerResult;
  listLedger(userId: string): CreditLedgerEntry[];
}

export const MAGIC_LINK_TTL_MS = 15 * 60 * 1000;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: unknown): email is string {
  return typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

const enc = new TextEncoder();

function randomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** SHA-256 hex of a token, via Web Crypto (available in Node >= 20 and the Next.js server runtimes). */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

/**
 * In-memory dev/test adapter. Not for production: serverless instances do not share memory.
 * Methods are async to match a future database adapter, but each mutation runs without an await
 * between its read and its write, so grant/debit are atomic within a process.
 */
export class InMemoryAccountStore implements AccountStore {
  private users = new Map<string, UserAccount>();
  private usersByEmail = new Map<string, string>();
  private links = new Map<string, MagicLinkToken>();
  private sessions = new Map<string, AccountSession>();
  private ledger: CreditLedgerEntry[] = [];
  private ledgerByKey = new Map<string, CreditLedgerEntry>();
  private balances = new Map<string, number>();

  getUser(id: string): UserAccount | null {
    return this.users.get(id) ?? null;
  }

  getUserByEmail(email: string): UserAccount | null {
    const id = this.usersByEmail.get(normalizeEmail(email));
    return id ? this.users.get(id) ?? null : null;
  }

  createUser(email: string, provider: AuthProvider, now = Date.now()): UserAccount {
    const key = normalizeEmail(email);
    const existing = this.getUserByEmail(key);
    if (existing) return existing;
    const user: UserAccount = { id: crypto.randomUUID(), email: key, provider, createdAt: iso(now) };
    this.users.set(user.id, user);
    this.usersByEmail.set(key, user.id);
    this.balances.set(user.id, 0);
    return user;
  }

  async createMagicLink(email: string, ttlMs = MAGIC_LINK_TTL_MS, now = Date.now()): Promise<{ token: string; record: MagicLinkToken }> {
    const token = randomToken();
    const record: MagicLinkToken = {
      id: crypto.randomUUID(),
      email: normalizeEmail(email),
      tokenHash: await hashToken(token),
      expiresAt: iso(now + ttlMs),
      consumedAt: null,
      createdAt: iso(now),
    };
    this.links.set(record.tokenHash, record);
    return { token, record };
  }

  async verifyMagicLink(token: string, now = Date.now()): Promise<MagicLinkVerifyResult> {
    if (typeof token !== "string" || !token) return { ok: false, error: "invalid_token" };
    const record = this.links.get(await hashToken(token));
    if (!record) return { ok: false, error: "invalid_token" };
    if (record.consumedAt) return { ok: false, error: "consumed" };
    if (Date.parse(record.expiresAt) <= now) return { ok: false, error: "expired" };
    record.consumedAt = iso(now);
    const user = this.createUser(record.email, "magic_link", now);
    const sessionToken = randomToken();
    const session: AccountSession = {
      id: crypto.randomUUID(),
      userId: user.id,
      tokenHash: await hashToken(sessionToken),
      expiresAt: iso(now + SESSION_TTL_MS),
      createdAt: iso(now),
    };
    this.sessions.set(session.tokenHash, session);
    return { ok: true, user, session, sessionToken };
  }

  async getSessionByToken(sessionToken: string, now = Date.now()): Promise<AccountSession | null> {
    if (!sessionToken) return null;
    const s = this.sessions.get(await hashToken(sessionToken));
    return s && Date.parse(s.expiresAt) > now ? s : null;
  }

  async revokeSession(sessionToken: string): Promise<boolean> {
    if (!sessionToken) return false;
    return this.sessions.delete(await hashToken(sessionToken));
  }

  balance(userId: string): number {
    return this.balances.get(userId) ?? 0;
  }

  grantCredits(userId: string, amount: number, reason: string, idempotencyKey: string, now = Date.now()): LedgerResult {
    if (!(amount > 0)) return { ok: false, error: "invalid_amount", balance: this.balance(userId) };
    return this.apply(userId, amount, reason, idempotencyKey, now);
  }

  debitCredits(userId: string, amount: number, reason: string, idempotencyKey: string, now = Date.now()): LedgerResult {
    // A negative amount must not turn into a grant.
    if (!(amount > 0)) return { ok: false, error: "invalid_amount", balance: this.balance(userId) };
    return this.apply(userId, -amount, reason, idempotencyKey, now);
  }

  listLedger(userId: string): CreditLedgerEntry[] {
    return this.ledger.filter((e) => e.userId === userId).map((e) => ({ ...e }));
  }

  private apply(userId: string, delta: number, reason: string, idempotencyKey: string, now: number): LedgerResult {
    const amount = Math.abs(delta);
    if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, error: "invalid_amount", balance: this.balance(userId) };
    if (!reason || !idempotencyKey) return { ok: false, error: "invalid_request", balance: this.balance(userId) };
    if (!this.users.has(userId)) return { ok: false, error: "unknown_user", balance: 0 };
    const balance = this.balance(userId);
    const prior = this.ledgerByKey.get(idempotencyKey);
    if (prior) {
      if (prior.userId !== userId || prior.delta !== delta || prior.reason !== reason) return { ok: false, error: "idempotency_conflict", balance };
      return { ok: true, entry: { ...prior }, balance, duplicate: true };
    }
    if (balance + delta < 0) return { ok: false, error: "insufficient_balance", balance };
    const entry: CreditLedgerEntry = { id: crypto.randomUUID(), userId, delta, reason, idempotencyKey, createdAt: iso(now) };
    this.ledger.push(entry);
    this.ledgerByKey.set(idempotencyKey, entry);
    this.balances.set(userId, balance + delta);
    return { ok: true, entry: { ...entry }, balance: balance + delta, duplicate: false };
  }
}

// ---------------------------------------------------------------------------------------------
// Sessions (signed HttpOnly cookie), starter credits, AI credit metering, provider config and the
// passwordless provider helpers (Google authorize URL, Resend magic-link email). Server-only.
// ---------------------------------------------------------------------------------------------

const readEnv = (env: EnvLike, k: string): string => (typeof env[k] === "string" ? (env[k] as string).trim() : "");

function bytesToB64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64UrlToBytes(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

export const SESSION_COOKIE_NAME = "sfd_session";
const DEV_ONLY_SESSION_SECRET = "sfdeals-dev-only-session-secret-not-for-production";

/**
 * HMAC key for the session cookie. SESSION_SECRET from the server env; a fixed dev-only fallback is
 * used only outside production. In production with no SESSION_SECRET, signing is unavailable (null)
 * and no cookie can be issued or accepted.
 */
export function getSessionSecret(env: EnvLike = process.env): string | null {
  const s = readEnv(env, "SESSION_SECRET");
  if (s.length >= 16) return s;
  return env.NODE_ENV !== "production" ? DEV_ONLY_SESSION_SECRET : null;
}

async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** `<sessionToken>.<base64url HMAC-SHA256>`; null when no signing secret is available. */
export async function signSessionToken(sessionToken: string, env: EnvLike = process.env): Promise<string | null> {
  const secret = getSessionSecret(env);
  if (!secret || !sessionToken) return null;
  return `${sessionToken}.${bytesToB64Url(await hmac(secret, `${SESSION_COOKIE_NAME}:${sessionToken}`))}`;
}

/** Returns the session token if the signed value is intact, otherwise null (tampered, unsigned, wrong secret). */
export async function verifySignedSessionToken(value: string | null | undefined, env: EnvLike = process.env): Promise<string | null> {
  const secret = getSessionSecret(env);
  if (!secret || typeof value !== "string") return null;
  const dot = value.lastIndexOf(".");
  if (dot <= 0 || dot === value.length - 1) return null;
  const token = value.slice(0, dot);
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const sig = b64UrlToBytes(value.slice(dot + 1));
  if (!sig) return null;
  return timingSafeEqual(sig, await hmac(secret, `${SESSION_COOKIE_NAME}:${token}`)) ? token : null;
}

function cookieAttrs(env: EnvLike, maxAgeSec: number): string {
  const secure = env.NODE_ENV === "production" ? "; Secure" : "";
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}

/** Set-Cookie value that stores the signed session token. Null if signing is unavailable. */
export async function buildSessionCookieHeader(
  sessionToken: string,
  env: EnvLike = process.env,
  maxAgeSec: number = Math.floor(SESSION_TTL_MS / 1000),
): Promise<string | null> {
  const signed = await signSessionToken(sessionToken, env);
  return signed ? `${SESSION_COOKIE_NAME}=${signed}; ${cookieAttrs(env, maxAgeSec)}` : null;
}

/** Set-Cookie value that clears the session cookie. */
export function clearSessionCookieHeader(env: EnvLike = process.env): string {
  return `${SESSION_COOKIE_NAME}=; ${cookieAttrs(env, 0)}`;
}

/** Read and verify the sfd_session cookie from a Cookie header. Returns the session token or null. */
export async function parseSessionCookie(cookieHeader: string | null | undefined, env: EnvLike = process.env): Promise<string | null> {
  if (typeof cookieHeader !== "string" || !cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() !== SESSION_COOKIE_NAME) continue;
    let raw = part.slice(eq + 1).trim();
    if (raw.startsWith('"') && raw.endsWith('"')) raw = raw.slice(1, -1);
    try {
      raw = decodeURIComponent(raw);
    } catch {
      return null;
    }
    return verifySignedSessionToken(raw, env);
  }
  return null;
}

/** Look up the signed-in user from the request cookie (signature check, then server-side session lookup). */
export async function getSessionUser(
  store: AccountStore,
  cookieHeader: string | null | undefined,
  env: EnvLike = process.env,
  now = Date.now(),
): Promise<{ user: UserAccount; session: AccountSession; sessionToken: string } | null> {
  const sessionToken = await parseSessionCookie(cookieHeader, env);
  if (!sessionToken) return null;
  const session = await store.getSessionByToken(sessionToken, now);
  if (!session) return null;
  const user = store.getUser(session.userId);
  return user ? { user, session, sessionToken } : null;
}

/**
 * Free starter credits for a new account. Reads ACCOUNTS_STARTER_CREDITS (non-negative integer).
 * Defaults to 0 so production never hands out free LLM usage unless Deaven sets a starter amount.
 */
export function getStarterCredits(env: EnvLike = process.env): number {
  const raw = readEnv(env, "ACCOUNTS_STARTER_CREDITS");
  if (!/^\d+$/.test(raw)) return 0;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : 0;
}

export interface AuthProviderConfig {
  databaseConfigured: boolean;
  sessionSecretConfigured: boolean;
  magicLinkConfigured: boolean;
  googleConfigured: boolean;
  adminCreditSecretConfigured: boolean;
}

/** Booleans only: never returns any secret value. */
export function getAuthProviderConfig(env: EnvLike = process.env): AuthProviderConfig {
  return {
    databaseConfigured: readEnv(env, "DATABASE_URL").length > 0,
    sessionSecretConfigured: readEnv(env, "SESSION_SECRET").length >= 16,
    magicLinkConfigured: readEnv(env, "RESEND_API_KEY").length > 0 && readEnv(env, "MAGIC_LINK_FROM").length > 0,
    googleConfigured:
      readEnv(env, "GOOGLE_CLIENT_ID").length > 0 &&
      readEnv(env, "GOOGLE_CLIENT_SECRET").length > 0 &&
      readEnv(env, "GOOGLE_REDIRECT_URI").length > 0,
    adminCreditSecretConfigured: readEnv(env, "ADMIN_CREDIT_SECRET").length > 0,
  };
}

/** Grant the starter credits at most once per user (idempotency key `starter:<userId>`). */
export function grantStarterCreditsOnce(store: AccountStore, userId: string, starterCredits: number, now = Date.now()): LedgerResult {
  if (!Number.isSafeInteger(starterCredits) || starterCredits < 0) return { ok: false, error: "invalid_amount", balance: store.balance(userId) };
  if (starterCredits === 0) {
    if (!store.getUser(userId)) return { ok: false, error: "unknown_user", balance: 0 };
    const prior = store.listLedger(userId).find((e) => e.idempotencyKey === `starter:${userId}`);
    return { ok: true, entry: prior ?? { id: "", userId, delta: 0, reason: "starter_grant", idempotencyKey: `starter:${userId}`, createdAt: iso(now) }, balance: store.balance(userId), duplicate: !!prior };
  }
  return store.grantCredits(userId, starterCredits, "starter_grant", `starter:${userId}`, now);
}

// --- AI credit rules ---
/** Credits charged per successful assistant call. */
export const AI_CALL_CREDIT_COST = 1;
export const AI_CALL_REASON = "ai_assistant_call";
export const AI_REFUND_REASON = "ai_assistant_refund";

/** Debit one AI call. Idempotent per requestId, so a retried request is not charged twice. */
export function debitAssistantCredit(store: AccountStore, userId: string, requestId: string, now = Date.now()): LedgerResult {
  if (!requestId) return { ok: false, error: "invalid_request", balance: store.balance(userId) };
  return store.debitCredits(userId, AI_CALL_CREDIT_COST, AI_CALL_REASON, `ai:${userId}:${requestId}`, now);
}

/** Refund one AI call after an upstream failure. Only refunds a debit that actually happened, at most once. */
export function refundAssistantCredit(store: AccountStore, userId: string, requestId: string, now = Date.now()): LedgerResult {
  const debitKey = `ai:${userId}:${requestId}`;
  const debited = store.listLedger(userId).some((e) => e.idempotencyKey === debitKey && e.delta < 0);
  if (!requestId || !debited) return { ok: false, error: "invalid_request", balance: store.balance(userId) };
  return store.grantCredits(userId, AI_CALL_CREDIT_COST, AI_REFUND_REASON, `ai-refund:${userId}:${requestId}`, now);
}

// --- Google OAuth ---
export const GOOGLE_AUTHORIZE_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";

/** Google OAuth 2.0 authorization-code URL (openid email profile). Null when Google env vars are unset. */
export function buildGoogleAuthorizeUrl(state: string, env: EnvLike = process.env): string | null {
  if (!getAuthProviderConfig(env).googleConfigured || !state) return null;
  const q = new URLSearchParams({
    client_id: readEnv(env, "GOOGLE_CLIENT_ID"),
    redirect_uri: readEnv(env, "GOOGLE_REDIRECT_URI"),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return `${GOOGLE_AUTHORIZE_ENDPOINT}?${q.toString()}`;
}

// --- Magic-link email (Resend HTTP API via fetch; no new npm packages) ---
export type EmailFetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number }>;

export type SendEmailResult = { ok: true } | { ok: false; error: "email_provider_not_configured" | "email_send_failed"; status?: number };

export const RESEND_ENDPOINT = "https://api.resend.com/emails";

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

/** Send a one-time sign-in link through Resend. Does nothing (no network) if Resend is not configured. */
export async function sendMagicLinkEmail(
  to: string,
  link: string,
  env: EnvLike = process.env,
  fetchImpl?: EmailFetchLike,
): Promise<SendEmailResult> {
  if (!getAuthProviderConfig(env).magicLinkConfigured) return { ok: false, error: "email_provider_not_configured" };
  if (!isValidEmail(to) || !/^https:\/\//.test(link)) return { ok: false, error: "email_send_failed" };
  const doFetch: EmailFetchLike = fetchImpl ?? (globalThis.fetch as unknown as EmailFetchLike);
  const minutes = Math.round(MAGIC_LINK_TTL_MS / 60000);
  try {
    const res = await doFetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${readEnv(env, "RESEND_API_KEY")}` },
      body: JSON.stringify({
        from: readEnv(env, "MAGIC_LINK_FROM"),
        to: [normalizeEmail(to)],
        subject: "Your SF Deals sign-in link",
        text: `Sign in to SF Deals: ${link}\n\nThis link works once and expires in ${minutes} minutes. If you did not request it, ignore this email.`,
        html: `<p>Sign in to SF Deals:</p><p><a href="${escapeHtml(link)}">Sign in</a></p><p>This link works once and expires in ${minutes} minutes. If you did not request it, ignore this email.</p>`,
      }),
    });
    return res.ok ? { ok: true } : { ok: false, error: "email_send_failed", status: res.status };
  } catch {
    return { ok: false, error: "email_send_failed" };
  }
}

// --- Default store ---
let defaultStore: AccountStore | null = null;
let postgresFactory: (() => AccountStore) | null = null;

/**
 * Hook for the Postgres adapter: call once at startup with a factory once DATABASE_URL is provisioned.
 * Until then the in-memory store is used (fine for local dev and tests; not shared across serverless instances).
 */
export function setAccountStoreFactory(factory: (() => AccountStore) | null): void {
  postgresFactory = factory;
  defaultStore = null;
}

export function getDefaultAccountStore(): AccountStore {
  if (!defaultStore) defaultStore = postgresFactory ? postgresFactory() : new InMemoryAccountStore();
  return defaultStore;
}

/** Constant-time check of the x-admin-secret header against ADMIN_CREDIT_SECRET. */
export async function isAdminCreditSecretValid(provided: string | null | undefined, env: EnvLike = process.env): Promise<boolean> {
  const expected = readEnv(env, "ADMIN_CREDIT_SECRET");
  if (!expected || typeof provided !== "string" || !provided) return false;
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(provided)), crypto.subtle.digest("SHA-256", enc.encode(expected))]);
  return timingSafeEqual(new Uint8Array(a), new Uint8Array(b));
}
