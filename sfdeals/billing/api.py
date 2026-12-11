"""HTTP-shaped handlers for the new /api routes (spec 6.3). Framework-agnostic so they can be unit
tested here and ported 1:1 to Cloudflare Pages Functions (sfdeals/pages_functions/api/*.js, D1 binding).

handle(svc, method, path, headers, body_dict) -> (status, json_dict). Every route except
/api/auth/redeem and /api/founding requires `Authorization: Bearer <session>`; otherwise 401
(criterion 28). Responses never carry provider ids or provider refs."""
from .billing_provider import BillingNotConfigured
from .providers import ProviderNotConfigured, ResaleNotPermitted, provider_for
from .service import Refused

PUBLIC = {("POST", "/api/auth/redeem"), ("POST", "/api/founding")}
FORBIDDEN_KEYS = {"provider_customer_id", "provider_subscription_id", "provider_ref"}


def _scrub(d):
    if isinstance(d, dict):
        return {k: _scrub(v) for k, v in d.items() if k not in FORBIDDEN_KEYS}
    if isinstance(d, list):
        return [_scrub(x) for x in d]
    return d


def handle(svc, method, path, headers=None, body=None, provider=None, leads=None):
    headers = {k.lower(): v for k, v in (headers or {}).items()}
    body = body or {}
    try:
        if (method, path) == ("POST", "/api/auth/redeem"):
            token, uid = svc.redeem(body.get("license_key"))
            return 200, {"token": token}
        if (method, path) == ("POST", "/api/founding"):
            if "@" not in str(body.get("email", "")):
                return 400, {"error": "email_required"}
            svc.join_founding_list(body["email"])
            return 200, {"ok": True}
        auth = headers.get("authorization", "")
        uid = svc.user_for_token(auth[7:] if auth.lower().startswith("bearer ") else None)
        if not uid:
            return 401, {"error": "unauthorized"}
        svc.ensure(uid, body.get("metro"))
        if (method, path) == ("GET", "/api/entitlement"):
            return 200, _scrub(svc.public(uid))
        if (method, path) == ("GET", "/api/usage"):
            return 200, svc.usage(uid)
        if (method, path) == ("POST", "/api/billing/cap"):
            return 200, _scrub(svc.public(svc.set_cap(uid, int(body.get("cap_cents", -1)))["user_id"]))
        if (method, path) == ("POST", "/api/trace"):
            lead = (leads or {}).get((body.get("metro"), body.get("tag")))
            if not lead:
                return 404, {"error": "unknown_lead"}
            try:
                prov = provider or provider_for(svc.cfg, svc.get(uid), headers.get("x-provider-key"))
            except (ProviderNotConfigured, ResaleNotPermitted) as e:
                return 409, {"error": "trace_provider_missing", "message": str(e)}
            return 200, _scrub(svc.trace(uid, body["metro"], lead, prov, headers.get("idempotency-key")))
        if path in ("/api/billing/checkout", "/api/billing/portal") and method == "POST":
            url = svc.billing.checkout_url(uid, "pro", True) if path.endswith("checkout") else svc.billing.portal_url(uid)
            if not svc.cfg.get("legal_approved") or not url:
                return 501, {"error": "checkout_unavailable", "cta": "Join the founding list"}
            return 200, {"url": url}
        return 404, {"error": "not_found"}
    except Refused as r:
        return r.status, {"error": r.code}
    except BillingNotConfigured:
        return 501, {"error": "checkout_unavailable", "cta": "Join the founding list"}
