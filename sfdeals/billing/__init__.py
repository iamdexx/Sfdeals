"""SF Deals billing (spec: /workspace/sf-deals/monetization-spec.md v1).

config.py            billing/config.json loader + boot check (OVERAGE >= MIN_MARKUP x loaded cost)
store.py             SQLite store, same SQL as Cloudflare D1; atomic counters
service.py           entitlements, trial, trace meter (trial -> included -> overage under cap), period close
providers.py         TraceProvider: MockTraceProvider, ByoKeyProvider (default), TracerfyProvider (resell, gated)
billing_provider.py  BillingProvider: NullProvider (default, founding list), StripeProvider (stub)
api.py               HTTP-shaped /api handlers (bearer auth, 401, no provider ids)
paywall.py           plan feature lookups shared with billing/paywall.js"""
from .config import load_config  # noqa: F401
