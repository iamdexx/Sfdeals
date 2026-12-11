"""Billing tests, numbered by monetization-spec.md section 9 acceptance criteria (C#)."""
import copy
import datetime as dt
import json
import re
import subprocess
import threading
from pathlib import Path

import pytest

from sfdeals.billing.api import handle
from sfdeals.billing.billing_provider import NullProvider, StripeProvider, BillingNotConfigured
from sfdeals.billing.config import ConfigError, load_config, validate
from sfdeals.billing.providers import (ByoKeyProvider, MockTraceProvider, ProviderNotConfigured, ResaleNotPermitted,
                                       TracerfyProvider, provider_for, DNC_WARNING)
from sfdeals.billing.service import BillingService, Refused
from sfdeals.billing.store import Store

ROOT = Path(__file__).resolve().parents[1]
CFG = load_config()


class Clock:
    def __init__(self, t):
        self.t = t

    def __call__(self):
        return self.t

    def adv(self, **kw):
        self.t += dt.timedelta(**kw)


@pytest.fixture
def env(tmp_path):
    clock = Clock(dt.datetime(2026, 12, 11, 15, tzinfo=dt.timezone.utc))
    billing = NullProvider()
    svc = BillingService(Store(tmp_path / "b.db"), copy.deepcopy(CFG), billing, now=clock)
    svc.cfg["trace"]["rate_limit_per_minute"] = 10 ** 6  # rate limit tested separately
    return svc, clock, billing


def lead(i):
    return {"tag": f"T{i}", "addr": f"{i} MAIN ST", "city": "Sioux Falls", "state": "SD"}


def pro(svc, uid="u1"):
    key = svc.issue_license(uid)
    token, _ = svc.redeem(key)
    return token


def hit(svc):
    return MockTraceProvider(svc.cfg, always_hit=True)


# ---- config / boot -----------------------------------------------------------------------------
def test_config_numbers_match_spec():
    assert CFG["plans"]["pro"]["price_cents"] == 20000 and CFG["plans"]["pro"]["included_traces"] == 200
    assert CFG["trace"]["overage_cents"] == 30 and CFG["trace"]["overage_cap_cents_default"] == 6000
    assert CFG["trial"]["days"] == 7 and CFG["plans"]["trial"]["included_traces"] == 20
    assert CFG["trace"]["default_mode"] == "byo_key" and CFG["billing_provider"]["name"] == "null"


def test_c15_boot_fails_when_overage_below_2x_loaded_cost():
    c = copy.deepcopy(CFG)
    c["trace"]["overage_cents"] = 27  # < 2 x 14
    with pytest.raises(ConfigError):
        validate(c)


def test_overage_must_be_monthly_invoice():
    c = copy.deepcopy(CFG)
    c["trace"]["overage_billing"] = "per_trace"
    with pytest.raises(ConfigError):
        validate(c)


# ---- entitlements ------------------------------------------------------------------------------
def test_c4_new_visitor_free_home_metro_locks_others(env):
    svc, _, _ = env
    e = svc.ensure("v1", "sf")
    assert e["plan"] == "free" and e["home_metro"] == "sf" and e["held_cap"] == 25
    svc.ensure("v1", "stl")  # second metro opened does not move home
    assert svc.get("v1")["home_metro"] == "sf"
    assert svc.can_open_metro("v1", "sf") and not svc.can_open_metro("v1", "stl")


def test_c5_free_caps_and_blocked_features(env):
    svc, _, _ = env
    e = svc.ensure("v1", "sf")
    assert e["list_cap"] == 25 and e["export_rows_cap"] == 0 and not e["webhook_enabled"] and not e["inbound_enabled"]
    with pytest.raises(Refused) as r:
        svc.trace("v1", "sf", lead(1), hit(svc))
    assert r.value.status == 402


def test_c6_license_redeem_sets_pro(env):
    svc, _, _ = env
    pro(svc)
    e = svc.public("u1")
    assert (e["plan"], e["status"], e["metros_allowed"], e["held_cap"], e["included_traces"]) == ("pro", "active", "*", 300, 200)
    with pytest.raises(Refused):
        svc.redeem("not-a-key")


def test_license_stored_hashed(env):
    svc, _, _ = env
    key = svc.issue_license("u9")
    assert not svc.s.one("SELECT * FROM license WHERE key_hash=?", (key,))


# ---- meter -------------------------------------------------------------------------------------
def test_c8_included_then_overage(env):
    svc, _, _ = env
    pro(svc)
    p = hit(svc)
    for i in range(200):
        r = svc.trace("u1", "sf", lead(i), p)
        assert r["billed_as"] == "included" and r["price_cents"] == 0
    assert svc.get("u1")["traces_used"] == 200
    r = svc.trace("u1", "sf", lead(200), p)
    assert r["billed_as"] == "overage" and r["price_cents"] == 30


def test_c9_miss_error_cache_do_not_count(env):
    svc, _, _ = env
    pro(svc)
    assert svc.trace("u1", "sf", lead(1), MockTraceProvider(svc.cfg, always_hit=False))["status"] == "miss"
    with pytest.raises(Refused) as r:
        svc.trace("u1", "sf", lead(2), MockTraceProvider(svc.cfg, fail=True))
    assert r.value.status == 503
    svc.trace("u1", "sf", lead(3), hit(svc))
    svc.trace("u2" if False else "u1", "sf", lead(3), hit(svc), idempotency_key="other")  # cache hit
    evs = svc.s.all("SELECT outcome, price_cents FROM trace_event ORDER BY created_at")
    assert {e["outcome"] for e in evs} == {"miss", "error", "hit", "cached"}
    assert all(e["price_cents"] == 0 for e in evs)
    assert svc.get("u1")["traces_used"] == 1


def test_c10_concurrent_last_included_trace(env):
    svc, _, _ = env
    pro(svc)
    svc.s.run("UPDATE entitlement SET traces_used=199 WHERE user_id='u1'")
    out = []

    def go(i):
        out.append(svc.trace("u1", "sf", lead(1000 + i), MockTraceProvider(svc.cfg, always_hit=True))["billed_as"])
    ts = [threading.Thread(target=go, args=(i,)) for i in range(2)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert sorted(out) == ["included", "overage"]
    e = svc.get("u1")
    assert e["traces_used"] == 200 and e["overage_used"] == 1


def test_c10_cap_zero_blocks(env):
    svc, _, _ = env
    pro(svc)
    svc.set_cap("u1", 0)
    svc.s.run("UPDATE entitlement SET traces_used=200 WHERE user_id='u1'")
    with pytest.raises(Refused) as r:
        svc.trace("u1", "sf", lead(1), hit(svc))
    assert r.value.code == "cap_reached"


def test_c11_idempotent_replay(env):
    svc, _, _ = env
    pro(svc)
    p = hit(svc)
    a = svc.trace("u1", "sf", lead(1), p, idempotency_key="k")
    b = svc.trace("u1", "sf", lead(1), p, idempotency_key="k")
    assert b["replay"] and b["phones"] == a["phones"] and svc.get("u1")["traces_used"] == 1 and p.calls == 1


def test_c12_cap_reached_provider_not_called(env):
    svc, _, _ = env
    pro(svc)
    svc.s.run("UPDATE entitlement SET traces_used=200, overage_used=200 WHERE user_id='u1'")  # 200 x 30 = 6000
    p = hit(svc)
    with pytest.raises(Refused) as r:
        svc.trace("u1", "sf", lead(1), p)
    assert (r.value.status, r.value.code, p.calls) == (402, "cap_reached", 0)


def test_c13_rollover_resets_and_closes_period_onto_one_invoice_line(env):
    svc, clock, billing = env
    pro(svc)
    p = hit(svc)
    for i in range(205):
        svc.trace("u1", "sf", lead(i), p)
    svc.s.run("UPDATE entitlement SET export_rows_used=10 WHERE user_id='u1'")
    clock.adv(days=32)
    e = svc.refresh("u1")
    assert (e["traces_used"], e["overage_used"], e["export_rows_used"]) == (0, 0, 0)
    close = svc.s.one("SELECT * FROM usage_period_close WHERE user_id='u1'")
    assert close["overage_used"] == 5 and close["overage_cents"] == 150
    assert len(billing.invoice_items) == 1 and billing.invoice_items[0]["cents"] == 150


def test_c14_mid_period_price_change_does_not_reprice(env):
    svc, clock, _ = env
    pro(svc)
    svc.s.run("UPDATE entitlement SET traces_used=200 WHERE user_id='u1'")
    svc.cfg["trace"]["overage_cents"] = 40
    assert svc.trace("u1", "sf", lead(1), hit(svc))["price_cents"] == 30
    clock.adv(days=32)
    assert svc.refresh("u1")["overage_price_cents"] == 40


# ---- trial -------------------------------------------------------------------------------------
def test_c16_trial_start(env):
    svc, clock, _ = env
    e = svc.start_trial("t1", "a@x.com", "1.1.1.1")
    assert parse_ends(e) == clock.t + dt.timedelta(days=7)
    assert e["included_traces"] == 20 and e["plan"] == "trial" and e["metros_allowed"] == "*" and e["webhook_enabled"]


def parse_ends(e):
    return dt.datetime.fromisoformat(e["trial_ends_at"])


def test_c17_trial_limit_never_overage(env):
    svc, _, _ = env
    svc.start_trial("t1", "a@x.com", "1.1.1.1")
    p = hit(svc)
    for i in range(20):
        assert svc.trace("t1", "sf", lead(i), p)["billed_as"] == "trial"
    with pytest.raises(Refused) as r:
        svc.trace("t1", "sf", lead(20), p)
    assert (r.value.status, r.value.code) == (402, "trial_limit") and svc.get("t1")["overage_used"] == 0


def test_c18_trial_end_with_and_without_card(env):
    svc, clock, _ = env
    svc.start_trial("t1", "a@x.com", "1.1.1.1")
    svc.start_trial("t2", "b@x.com", "1.1.1.2")
    svc.apply_billing_event({"id": "e1", "type": "card_added", "data": {"user_id": "t2"}})
    clock.adv(days=7, seconds=1)
    assert svc.refresh("t1")["plan"] == "free"
    e2 = svc.refresh("t2")
    assert e2["plan"] == "pro" and e2["included_traces"] == 200


def test_c19_trial_abuse_limits(env):
    svc, _, _ = env
    svc.start_trial("t1", "a@x.com", "9.9.9.9")
    with pytest.raises(Refused):
        svc.start_trial("t2", "A@x.com ", "8.8.8.8")
    for i in range(4):
        svc.start_trial(f"ip{i}", f"u{i}@x.com", "9.9.9.9")
    with pytest.raises(Refused) as r:
        svc.start_trial("ip9", "z@x.com", "9.9.9.9")
    assert r.value.status == 429


def test_c20_client_clock_irrelevant(env):
    """Server UTC drives everything; the API takes no client time. Changing a client clock is a no-op."""
    svc, clock, _ = env
    svc.start_trial("t1", "a@x.com", "1.1.1.1")
    clock.adv(days=6)
    assert svc.refresh("t1")["plan"] == "trial"
    import inspect
    from sfdeals.billing import api
    assert "now" not in inspect.signature(api.handle).parameters


# ---- billing events ----------------------------------------------------------------------------
def test_c21_webhook_dedupe(env):
    svc, _, _ = env
    pro(svc)
    ev = {"id": "evt_1", "type": "payment_failed", "data": {"user_id": "u1"}}
    assert svc.apply_billing_event(ev) is True
    svc.s.run("UPDATE entitlement SET grace_until=NULL WHERE user_id='u1'")
    assert svc.apply_billing_event(ev) is False and svc.get("u1")["grace_until"] is None


def test_c22_past_due_grace_then_free(env):
    svc, clock, _ = env
    pro(svc)
    svc.apply_billing_event({"id": "evt_2", "type": "payment_failed", "data": {"user_id": "u1"}})
    svc.s.run("UPDATE entitlement SET traces_used=200 WHERE user_id='u1'")
    with pytest.raises(Refused):  # overage disabled during grace
        svc.trace("u1", "sf", lead(1), hit(svc))
    assert svc.refresh("u1")["plan"] == "pro"
    clock.adv(days=3, seconds=1)
    assert svc.refresh("u1")["plan"] == "free"


def test_c23_outage_charges_nothing(env):
    svc, _, _ = env
    pro(svc)
    svc.s.run("UPDATE entitlement SET traces_used=200 WHERE user_id='u1'")
    with pytest.raises(Refused) as r:
        svc.trace("u1", "sf", lead(1), MockTraceProvider(svc.cfg, fail=True))
    e = svc.get("u1")
    assert r.value.status == 503 and e["overage_used"] == 0 and e["traces_used"] == 200


def test_pending_sweep_marks_error_uncharged(env):
    svc, clock, _ = env
    pro(svc)
    svc.s.run("""INSERT INTO trace_event (id,user_id,idempotency_key,outcome,billed_as,price_cents,created_at)
                 VALUES ('p1','u1','pk','pending','included',0,?)""", (clock.t.isoformat(),))
    svc.s.run("UPDATE entitlement SET traces_used=1 WHERE user_id='u1'")
    clock.adv(minutes=6)
    svc.sweep_pending()
    assert svc.s.one("SELECT outcome FROM trace_event WHERE id='p1'")["outcome"] == "error" and svc.get("u1")["traces_used"] == 0


# ---- safety and compliance ---------------------------------------------------------------------
PHONE = re.compile(r"\b\d{3}[-.]\d{4}\b|\(\d{3}\)\s?\d{3}-\d{4}")


def test_c24_no_trace_results_in_committed_paths(env, tmp_path):
    svc, _, _ = env
    pro(svc)
    r = svc.trace("u1", "sf", lead(1), hit(svc))
    assert r["phones"]
    assert not str(svc.s.path).startswith(str(ROOT / "data"))
    tracked = subprocess.run(["git", "ls-files", "billing", "sfdeals/billing", "pricing.html"], cwd=ROOT,
                             capture_output=True, text=True).stdout.split()
    for f in tracked:
        assert r["phones"][0]["number"] not in (ROOT / f).read_text(errors="ignore")
    assert "*.db" in (ROOT / ".gitignore").read_text()


def test_c25_dnc_scrubbed_and_warning(env):
    svc, _, _ = env
    pro(svc)

    class P(MockTraceProvider):
        def lookup(self, *a, **k):
            return {"hit": True, "phones": [{"number": "555-0113"}, {"number": "555-0100"}], "emails": [], "cost_cents": 10, "ref": "x"}
    r = svc.trace("u1", "sf", lead(1), P(svc.cfg))
    flagged = [p for p in r["phones"] if p["dnc"]]
    assert len(flagged) == 1 and flagged[0]["warning"] == DNC_WARNING
    assert svc.s.one("SELECT dnc_scrubbed FROM trace_event")["dnc_scrubbed"] == 1


def test_c26_opt_out_suppresses(env):
    svc, _, _ = env
    pro(svc)
    svc.opt_out("sf", "T1")
    p = hit(svc)
    with pytest.raises(Refused) as r:
        svc.trace("u1", "sf", lead(1), p)
    assert r.value.code == "opted_out" and p.calls == 0


def test_c27_no_secrets_in_repo_or_client_js():
    pat = re.compile(r"sk_(live|test)_[0-9A-Za-z]{10,}|whsec_[0-9A-Za-z]{10,}|TRACERFY_API_KEY\s*=\s*['\"][^'\"]+")
    files = list((ROOT / "billing").glob("*")) + list((ROOT / "sfdeals" / "billing").glob("*.py")) + [ROOT / "pricing.html"]
    for f in files:
        assert not pat.search(f.read_text()), f
    cfg = json.loads((ROOT / "billing" / "config.json").read_text())
    assert cfg["billing_provider"]["stripe"]["publishable_key"] == ""


def test_c28_routes_require_bearer_and_hide_provider_ids(env):
    svc, _, _ = env
    for m, p in [("GET", "/api/entitlement"), ("GET", "/api/usage"), ("POST", "/api/trace"), ("POST", "/api/billing/cap"),
                 ("POST", "/api/billing/checkout"), ("POST", "/api/billing/portal")]:
        assert handle(svc, m, p, {}, {})[0] == 401
        assert handle(svc, m, p, {"Authorization": "Bearer nope"}, {})[0] == 401
    token = pro(svc)
    svc.s.run("UPDATE entitlement SET provider_customer_id='cus_X', provider_subscription_id='sub_X' WHERE user_id='u1'")
    st, body = handle(svc, "GET", "/api/entitlement", {"Authorization": "Bearer " + token})
    assert st == 200 and "cus_X" not in json.dumps(body) and "sub_X" not in json.dumps(body)
    st, body = handle(svc, "POST", "/api/trace", {"Authorization": "Bearer " + token}, {"metro": "sf", "tag": "T1"},
                      provider=hit(svc), leads={("sf", "T1"): lead(1)})
    assert st == 200 and "provider_ref" not in json.dumps(body)


# ---- C3 server side, BYO mode, resale gate, Stripe stub ----------------------------------------
def test_c3_checkout_unreachable_while_legal_not_approved(env):
    svc, _, _ = env
    token = pro(svc)
    st, body = handle(svc, "POST", "/api/billing/checkout", {"Authorization": "Bearer " + token})
    assert st == 501 and body["cta"] == "Join the founding list"
    assert handle(svc, "POST", "/api/founding", {}, {"email": "a@x.com"})[0] == 200


def test_byo_key_is_default_and_bills_nothing(env):
    svc, _, _ = env
    pro(svc)
    assert svc.get("u1")["trace_mode"] == "byo_key"
    with pytest.raises(ProviderNotConfigured):
        provider_for(svc.cfg, svc.get("u1"), None)
    p = MockTraceProvider(svc.cfg, mode="byo_key", always_hit=True)
    svc.s.run("UPDATE entitlement SET traces_used=200, overage_used=200 WHERE user_id='u1'")
    r = svc.trace("u1", "sf", lead(1), p)  # past cap, still allowed: customer pays their provider
    assert r["billed_as"] == "none" and r["price_cents"] == 0 and svc.get("u1")["overage_used"] == 200


def test_resell_blocked_until_resale_permitted(monkeypatch):
    with pytest.raises(ResaleNotPermitted):
        TracerfyProvider(CFG)
    c = copy.deepcopy(CFG)
    c["trace"]["providers"]["tracerfy"]["resale_permitted"] = True
    monkeypatch.delenv("TRACERFY_API_KEY", raising=False)
    with pytest.raises(ProviderNotConfigured):
        TracerfyProvider(c)
    monkeypatch.setenv("TRACE_RESELL_AUTHORIZED", "false")
    with pytest.raises(ResaleNotPermitted):
        TracerfyProvider(c)


def test_stripe_stub_refuses_without_account(monkeypatch):
    monkeypatch.delenv("STRIPE_SECRET_KEY", raising=False)
    with pytest.raises(BillingNotConfigured):
        StripeProvider(CFG)


def test_rate_limit_three_per_minute(env):
    svc, _, _ = env
    svc.cfg["trace"]["rate_limit_per_minute"] = 3
    pro(svc)
    for i in range(3):
        svc.trace("u1", "sf", lead(i), hit(svc))
    with pytest.raises(Refused) as r:
        svc.trace("u1", "sf", lead(9), hit(svc))
    assert r.value.status == 429


def test_cap_adjust_bounds(env):
    svc, _, _ = env
    pro(svc)
    svc.s.run("UPDATE entitlement SET overage_used=10 WHERE user_id='u1'")
    assert svc.set_cap("u1", 0)["overage_cap_cents"] == 300  # never below current usage
    with pytest.raises(Refused):
        svc.set_cap("u1", 30001)
