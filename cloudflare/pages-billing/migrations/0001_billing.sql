-- SF Deals billing schema for Cloudflare D1. Generated from sfdeals/billing/store.py SCHEMA (a test keeps them identical).
CREATE TABLE IF NOT EXISTS entitlement (
  user_id TEXT PRIMARY KEY, plan TEXT NOT NULL, status TEXT NOT NULL, home_metro TEXT,
  email TEXT, trial_started_at TEXT, trial_ends_at TEXT, period_start TEXT, period_end TEXT,
  included_traces INTEGER NOT NULL DEFAULT 0, traces_used INTEGER NOT NULL DEFAULT 0,
  overage_used INTEGER NOT NULL DEFAULT 0, overage_cap_cents INTEGER NOT NULL,
  overage_price_cents INTEGER NOT NULL, metros_allowed TEXT NOT NULL, held_cap INTEGER NOT NULL,
  list_cap INTEGER NOT NULL, export_rows_cap INTEGER NOT NULL, export_rows_used INTEGER NOT NULL DEFAULT 0,
  webhook_enabled INTEGER NOT NULL, inbound_enabled INTEGER NOT NULL, trace_mode TEXT NOT NULL,
  card_on_file INTEGER NOT NULL DEFAULT 0, provider_customer_id TEXT, provider_subscription_id TEXT,
  grace_until TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS trace_event (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, idempotency_key TEXT UNIQUE NOT NULL, metro TEXT, lead_tag TEXT,
  trace_type TEXT, outcome TEXT NOT NULL, billed_as TEXT NOT NULL, price_cents INTEGER NOT NULL DEFAULT 0,
  provider_cost_cents INTEGER NOT NULL DEFAULT 0, dnc_scrubbed INTEGER NOT NULL DEFAULT 0, provider_ref TEXT,
  result_json TEXT, period_start TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS trace_cache (metro TEXT, lead_tag TEXT, hit INTEGER, result_json TEXT, traced_at TEXT,
  PRIMARY KEY (metro, lead_tag));
CREATE TABLE IF NOT EXISTS usage_period_close (user_id TEXT, period_start TEXT, included_used INTEGER,
  overage_used INTEGER, overage_cents INTEGER, invoice_ref TEXT, closed_at TEXT, PRIMARY KEY (user_id, period_start));
CREATE TABLE IF NOT EXISTS billing_event (provider_event_id TEXT PRIMARY KEY, type TEXT, payload_hash TEXT, processed_at TEXT);
CREATE TABLE IF NOT EXISTS license (key_hash TEXT PRIMARY KEY, user_id TEXT, created_at TEXT, redeemed_at TEXT);
CREATE TABLE IF NOT EXISTS session (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT);
CREATE TABLE IF NOT EXISTS trial_claim (kind TEXT, value TEXT, day TEXT, user_id TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS opt_out (metro TEXT, lead_tag TEXT, at TEXT, PRIMARY KEY (metro, lead_tag));
CREATE TABLE IF NOT EXISTS founding_list (email TEXT PRIMARY KEY, at TEXT);
