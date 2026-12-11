# Billing: Pro plan, trial, skip-trace meter, paywall

Source of truth: Architect's `monetization-spec.md` v1 (28 acceptance criteria), outside the repo at `/workspace/sf-deals/`.
Provider research: `/workspace/sf-deals/skip-trace-pricing.md` and `sourcing-skiptrace.md`.

**Plan:** Free, and Pro at $200/mo with 200 skip traces included (hits only). Overage is $0.30 per hit with a default $60/mo cap
(adjustable $0–$300), billed in arrears as **one line on the monthly invoice**. The trial is 7 days with 20 traces and never goes into overage.
Every number is in `billing/config.json`. Boot fails if `overage_cents < min_markup x provider_cost_cents_loaded` (2 x $0.14).

## Modes and walls
- `trace.default_mode = "byo_key"`: customers trace with their own provider key. We resell nothing and bill nothing for traces.
- `resell` (our Tracerfy account, metered) is allowed only when `trace.providers.tracerfy.resale_permitted` is true. That requires Tracerfy's written consent and an attorney review (W2), plus a funded account (W3). Setting `TRACE_RESELL_AUTHORIZED=false` turns it off.
- `billing_provider.name = "null"`: no payment is taken. The Pro CTA is "Join the founding list" while `legal_approved` is false (W4). `StripeProvider` is a stub with TODOs (W1).

## Code
| File | Role |
|---|---|
| `billing/config.json` | plans, caps, trial, trace prices, providers + resale flags, billing provider, feature matrix |
| `sfdeals/billing/service.py` | entitlements, trial (abuse limits), license keys, meter (trial → included → overage under cap → refuse before provider call), idempotency, 90-day cache, opt-out, DNC, period close → one invoice line, webhook dedupe, past_due grace |
| `sfdeals/billing/store.py` | SQLite with the same SQL as D1; atomic counters (`BEGIN IMMEDIATE`). DB lives outside the repo (`*.db` gitignored) |
| `sfdeals/billing/providers.py` | `TraceProvider`: `MockTraceProvider`, `ByoKeyProvider`, `TracerfyProvider` (gated) |
| `sfdeals/billing/billing_provider.py` | `BillingProvider`: `NullProvider`, `StripeProvider` stub |
| `sfdeals/billing/api.py` | `/api/entitlement`, `/api/usage`, `/api/trace`, `/api/billing/cap`, `/api/billing/checkout`, `/api/billing/portal`, `/api/auth/redeem`, `/api/founding`. These use bearer auth and return 401 without it, and never return provider ids |
| `billing/paywall.js`, `meter.js`, `checkout.js`, `billing.css` | soft client gates, meter card and banners, CTA states, founding list |
| `pricing.html` | spec 3.1 copy, with {N} taken from the market registry |
| `sw.js` | one line so `/api/` is never cached |

## Next step (not in this branch)
Port `api.py` and `service.py` to Cloudflare Pages Functions with a D1 binding (`sfdeals/pages_functions/api/*.js`). The Python is the reference and the test oracle.
Wire index.html hook points: `#sfb-banner`, `#sfb-plan`, metro locks, held/list caps (owned by feat/pwa-redesign).

## Tests
    python -m pytest tests/test_billing.py     # criteria 4-6, 8-28
    node --test tests/billing.test.cjs          # criteria 1-7, 27, meter mirror
