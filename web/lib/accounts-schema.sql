-- Server-side accounts and credit ledger (scaffold). Matches web/lib/accounts.ts.
-- Sign-in is by magic link or Google only; no credential columns exist anywhere.
-- Append-only credit ledger; no payment tables (payment capture is not built).
-- Not applied automatically. Nothing reads these tables while ACCOUNTS_ENABLED is unset (default OFF).

CREATE TABLE IF NOT EXISTS users (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email       TEXT NOT NULL UNIQUE CHECK (email = lower(email)),
  provider    TEXT NOT NULL CHECK (provider IN ('magic_link', 'google')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One-time sign-in links. Only the SHA-256 hash of the token is stored.
CREATE TABLE IF NOT EXISTS auth_magic_links (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email       TEXT NOT NULL,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_magic_links_email_idx ON auth_magic_links (email);

-- Server-held sessions. Only the SHA-256 hash of the session token is stored.
CREATE TABLE IF NOT EXISTS auth_sessions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_sessions_user_idx ON auth_sessions (user_id);

-- Append-only ledger. delta > 0 grants, delta < 0 debits. Balance = SUM(delta) per user.
-- idempotency_key is unique, so a retry or replay with the same key is recorded once.
-- Writers must lock the user's row (SELECT ... FOR UPDATE) before checking the balance and inserting,
-- so concurrent debits cannot overspend.
CREATE TABLE IF NOT EXISTS credit_ledger (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  delta            BIGINT NOT NULL CHECK (delta <> 0),
  reason           TEXT NOT NULL,
  idempotency_key  TEXT NOT NULL UNIQUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS credit_ledger_user_created_idx ON credit_ledger (user_id, created_at);
