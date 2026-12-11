"""Plan feature lookups from billing/config.json (mirrors billing/paywall.js)."""
from .config import load_config


def plan_limits(plan, cfg=None):
    return dict((cfg or load_config())["plans"][plan])


def gate_leads(leads, entitlement):
    """Client-equivalent list cap; server-side slicing for phase 2 /api/leads/<metro>."""
    return list(leads)[: entitlement["list_cap"]]
