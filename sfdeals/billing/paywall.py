"""Server-side paywall gating. Mirrors billing/paywall.js; both read billing/config.json.

The browser copy is a convenience only (anyone can edit localStorage). Anything worth money, above all
contact data and skip traces, must be gated here (or in the Pages Function / API that serves it)."""
import datetime as dt

from .config import load_config


def _now():
    return dt.datetime.now(dt.timezone.utc)


def effective_plan(account, cfg=None, now=None):
    """account: {"plan": "free"|"pro", "trial_started": iso8601 or None, "status": "active"|"past_due"|"canceled"}
    Returns the plan whose limits apply right now."""
    cfg = cfg or load_config()
    now = now or _now()
    if account.get("plan") == "pro" and account.get("status", "active") == "active":
        return "pro"
    ts = account.get("trial_started")
    if ts:
        start = dt.datetime.fromisoformat(ts.replace("Z", "+00:00"))
        if start.tzinfo is None:
            start = start.replace(tzinfo=dt.timezone.utc)
        if now < start + dt.timedelta(days=cfg["trial"]["days"]):
            return cfg["trial"]["plan_during_trial"]
        return cfg["trial"]["plan_after_trial"]
    return "free"


def trial_days_left(account, cfg=None, now=None):
    cfg = cfg or load_config()
    now = now or _now()
    ts = account.get("trial_started")
    if not ts:
        return None
    start = dt.datetime.fromisoformat(ts.replace("Z", "+00:00"))
    if start.tzinfo is None:
        start = start.replace(tzinfo=dt.timezone.utc)
    left = (start + dt.timedelta(days=cfg["trial"]["days"]) - now).total_seconds() / 86400
    return max(0, int(-(-left // 1)))  # ceil, floored at 0


def feature(plan, key, cfg=None):
    cfg = cfg or load_config()
    f = cfg["features"].get(key)
    if f is None or key.startswith("_"):
        raise KeyError(f"unknown feature {key}")
    return f[plan]


def can(plan, key, cfg=None):
    """True if the feature is on (booleans) or has a non-zero/unlimited limit (numbers)."""
    v = feature(plan, key, cfg)
    if isinstance(v, bool):
        return v
    return v is None or v > 0


def limit(plan, key, cfg=None):
    """Numeric limit, None means unlimited."""
    v = feature(plan, key, cfg)
    if isinstance(v, bool):
        raise TypeError(f"{key} is a switch, not a limit")
    return v


CONTACT_FIELDS = ("phones", "emails", "owner", "owner_name", "name", "mail", "mail_addr", "mailing_address")


def gate_leads(leads, plan, cfg=None):
    """Apply leads_per_metro and strip owner/contact fields the plan doesn't include.
    leads must already be ranked best first. Returns (visible_leads, hidden_count)."""
    cfg = cfg or load_config()
    n = limit(plan, "leads_per_metro", cfg)
    shown = list(leads) if n is None else list(leads)[:n]
    strip = []
    if not can(plan, "contact_data", cfg):
        strip += ["phones", "emails"]
    if not can(plan, "owner_mailing_address", cfg):
        strip += ["owner", "owner_name", "name", "mail", "mail_addr", "mailing_address"]
    if strip:
        shown = [{k: v for k, v in l.items() if k not in strip} | {"locked": True} for l in shown]
    return shown, max(0, len(leads) - len(shown))


def allowed_metros(selected, plan, cfg=None):
    """selected: metros in the user's chosen order. Returns the ones the plan can open."""
    n = limit(plan, "metros", cfg)
    return list(selected) if n is None else list(selected)[:n]
