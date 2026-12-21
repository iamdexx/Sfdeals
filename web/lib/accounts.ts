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
