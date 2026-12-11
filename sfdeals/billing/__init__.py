"""SF Deals billing: plans, paywall gating, skip-trace providers, usage metering and a stubbed Stripe checkout.

Everything reads billing/config.json at the repo root, the same file the browser reads, so prices and
limits live in one place. Nothing here talks to Stripe or a paid provider until keys are configured."""
from .config import load_config  # noqa: F401
