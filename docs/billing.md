# Billing: plans, paywall, trial, skip-trace metering

Pricing model (set by Deaven): **Pro $200/month with 500 skip traces included, overage at 2x provider cost or more, 7-day free trial.**
Full provider research and margin math: `/workspace/sf-deals/skip-trace-pricing.md` (outside the repo).

## One config
`billing/config.json` holds every number: plan prices, included traces, the free/trial/pro feature matrix,
trial length and limits, provider costs, markup, and Stripe product/price placeholders. The browser
(`billing/*.js`) and the server (`sfdeals/billing/*.py`) both read it.

## Pieces
| File | What it does |
|---|---|
| `pricing.html` | Mobile-first pricing page; fills numbers from config, trial + upgrade buttons, FAQ |
| `billing/paywall.js` | `window.SFBilling`: plan(), can(), limit(), gateLeads(), allowedMetros(), startTrial(), banner + plan screen |
| `billing/meter.js` | Browser mirror of the meter math, for quotes and the usage display |
| `billing/checkout.js` | Stripe checkout stub: records intent, never charges |
| `billing/billing.css` | Banner and plan-matrix styles |
| `sfdeals/billing/config.py` | Load/validate config; `overage_cents_per_credit()` enforces price >= markup x cost |
| `sfdeals/billing/paywall.py` | Server-side gating: `effective_plan`, `can`, `limit`, `gate_leads`, `allowed_metros` |
| `sfdeals/billing/providers.py` | `SkipTraceProvider` interface, `MockProvider`, `TracerfyProvider` adapter (needs key) |
| `sfdeals/billing/meter.py` | `UsageMeter`: allotment, overage, misses free, monthly periods, idempotency, append-only JSONL ledger |
| `sfdeals/billing/checkout.py` | Builds Stripe Checkout Session params; refuses to run without keys |

## Metering rules
- Users pay only for **hits**. Standard hit = 1 credit, instant hit = 2 credits, miss = 0.
- Credits come from the monthly allotment first, then overage at `overage_cents_per_credit()` =
  max(published price, ceil(markup x worst provider cost per credit)). Switching to a costlier provider
  raises the price automatically, so the 2x rule can't be broken by a config change.
- Trial: hard cap at `plans.trial.included_traces`, no overage. Free: no tracing.

## Hook points for index.html (feat/pwa-redesign)
index.html only includes the scripts. To show the paywall, the PWA adds `<div id="sfb-banner"></div>`
and `<div id="sfb-plan"></div>`; `paywall.js` fills them and repaints on `sfbilling:change`. Before
rendering leads, call `SFBilling.gateLeads(leads)` and `SFBilling.allowedMetros(keys)` (after `await SFBilling.ready`).

## Not secure yet (by design)
Plan state lives in localStorage until accounts exist. Contact data and skip traces must be gated
server-side (`sfdeals/billing/paywall.py`, behind auth) before anyone pays. TODO(auth), TODO(stripe) and TODO(tracerfy) mark the gaps.

## Human-only walls
Stripe account and keys; any skip-trace provider account or credits; attorney review of reselling trace data
(FCRA/DPPA/GLBA, provider terms) and of the pricing page's compliance FAQ wording.

## Tests
    python -m pytest tests/test_billing.py
    node --test tests/billing.test.cjs
