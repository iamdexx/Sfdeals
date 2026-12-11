# Billing: pricing page, plan config, meter math, provider abstraction (zero-auth edition)

**Hard rule (Deaven): the app has no authentication of any kind.** No login, gate, token, session, license key, password variable or credential file, and no 401 handler. The app and its data are fully public. That removes the ability to know *who* a user is, and almost everything a paywall does depends on that. This branch therefore ships what works without identity and keeps the rest as inert config and math. See `/workspace/sf-deals/handoff-billing.md` for the full can / can't list.

## What is in the repo
| File | Role |
|---|---|
| `billing/config.json` | plans, prices, caps, trial copy, trace prices (overage 30c, cap $60 default), providers + `resale_permitted`, billing provider (`null` or `payment_link`), feature matrix. All public, no secrets |
| `pricing.html` | public pricing page (spec copy). CTA = hosted checkout link if configured and legal approved, else "Join the founding list" |
| `billing/checkout.js` | CTA logic: `checkoutUrl(cfg)` (https hosted link only), `joinFoundingList(email)` |
| `billing/meter.js`, `sfdeals/billing/meter.py` | pure meter math (trial -> included -> overage under cap -> blocked), parity-tested. Nothing enforces it |
| `billing/sfd-billing.js` | `window.SFDBilling` hook adapter, **inert**: `canUse()` is always true, banner hidden, account card is informational, `skipTrace()` says "not switched on" |
| `sfdeals/billing/providers.py` | `TraceProvider` abstraction: Mock, ByoKey (default), Tracerfy (resale gate off). Keys are passed in by the caller, never read from env/files |
| `sfdeals/billing/billing_provider.py` | `BillingProvider`: Null (founding list) and PaymentLink (hosted checkout URL). No API keys, no webhooks |
| `sfdeals/pages_functions/api/founding.js` | public email-only waitlist into the existing `INBOUND` KV. No read endpoint |
| `sw.js` | `/pricing` + `/billing/*` precached (per-file tolerant) and offline fallback for `/pricing` |

Removed on purpose: SQLite/D1 store, user entitlements, license keys and redeem, bearer tokens, `/api/entitlement|usage|trace|billing/*`, the client paywall (`paywall.js`), D1 migration and wrangler template.

## Config switches (all in `billing/config.json`)
`legal_approved` (W4), `billing_provider.name` = `payment_link` and `billing_provider.payment_link_url` = the hosted link. Both must be set for the pricing CTA to become "Subscribe to Pro".

## Tests
    python -m pytest -q tests                  # config, meter, providers, payment-link provider, site build, sw, zero-auth guard
    node --test tests/*.cjs tests/*.mjs        # pricing copy, CTA states, meter, inert adapter, founding function, zero-auth guard
