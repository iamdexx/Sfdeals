"""SF Deals billing, zero-auth edition (Deaven's rule: no login, tokens, keys or gates anywhere).

config.py            billing/config.json loader + boot check (OVERAGE >= MIN_MARKUP x loaded cost)
meter.py             pure trace-meter math (trial -> included -> overage under cap), mirrors billing/meter.js
providers.py         TraceProvider: MockTraceProvider, ByoKeyProvider (default), TracerfyProvider (resell, gated off)
billing_provider.py  BillingProvider: NullProvider (founding list), PaymentLinkProvider (hosted checkout URL)
Nothing here knows who a user is, so nothing here is enforced per user. See docs/billing.md."""
from .config import load_config  # noqa: F401
