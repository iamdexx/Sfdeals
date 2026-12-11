import copy
import datetime as dt
import json

import pytest

from sfdeals.billing.config import load_config, overage_cents_per_credit, validate, ConfigError
from sfdeals.billing import paywall
from sfdeals.billing.meter import UsageMeter, TraceNotAllowed, invoice_preview
from sfdeals.billing.providers import MockProvider, SkipTraceProvider, TraceRequest, TraceResult, get_provider, ProviderNotConfigured
from sfdeals.billing.checkout import session_params, create_session, CheckoutNotConfigured

CFG = load_config()
T0 = dt.datetime(2026, 12, 11, 12, tzinfo=dt.timezone.utc)


class Always(SkipTraceProvider):
    """Provider stub that always hits (or always misses)."""
    name = "mock"

    def __init__(self, cfg, hit=True):
        super().__init__(cfg)
        self.hit = hit

    def trace(self, req):
        return TraceResult(hit=self.hit, phones=[{"number": "1"}] if self.hit else [], provider=self.name,
                           raw_cost_cents=self.cost_cents(req.mode, self.hit))


def req(i=0, mode="standard"):
    return TraceRequest(address=f"{i} MAIN ST", city="Sioux Falls", state="SD", mode=mode)


# ---- config -----------------------------------------------------------------------------------------
def test_config_is_deaven_model():
    assert CFG["plans"]["pro"]["price_cents"] == 20000
    assert CFG["skip_trace"]["markup"] >= 2.0
    assert CFG["plans"]["pro"]["included_traces"] > 0


def test_overage_price_never_below_2x_cost():
    for name in CFG["skip_trace"]["providers"]:
        price = overage_cents_per_credit(CFG, name)
        for mode, m in CFG["skip_trace"]["modes"].items():
            cost = CFG["skip_trace"]["providers"][name][f"{mode}_cost_cents"]
            assert price * m["credits"] >= 2 * cost, (name, mode)


def test_overage_floor_raises_published_price_for_costlier_provider():
    c = copy.deepcopy(CFG)
    c["skip_trace"]["providers"]["mock"] = {"standard_cost_cents": 9, "instant_cost_cents": 30}
    # worst cost per credit = max(9/1, 30/2) = 15 -> 2x = 30 > published 10
    assert overage_cents_per_credit(c, "mock") == 30


def test_validate_rejects_low_markup():
    c = copy.deepcopy(CFG)
    c["skip_trace"]["markup"] = 1.5
    with pytest.raises(ConfigError):
        validate(c)


# ---- metering ---------------------------------------------------------------------------------------
def test_allotment_then_overage(tmp_path):
    m = UsageMeter(tmp_path / "ledger.jsonl", CFG)
    hit = Always(CFG)
    allot = CFG["plans"]["pro"]["included_traces"]
    for i in range(allot):
        line, _ = m.trace("acct", "pro", req(i), provider=hit, when=T0)
        assert line["charge_cents"] == 0 and line["included_credits"] == 1
    line, _ = m.trace("acct", "pro", req(allot), provider=hit, when=T0)
    price = overage_cents_per_credit(CFG)
    assert line["overage_credits"] == 1 and line["charge_cents"] == price
    s = m.summary("acct", "pro", "2026-12")
    assert s["used"] == allot + 1 and s["remaining"] == 0 and s["overage_cents"] == price


def test_instant_counts_two_credits_and_can_straddle_allotment(tmp_path):
    m = UsageMeter(tmp_path / "l.jsonl", CFG)
    hit = Always(CFG)
    allot = CFG["plans"]["pro"]["included_traces"]
    for i in range(allot - 1):
        m.trace("a", "pro", req(i), provider=hit, when=T0)
    line, _ = m.trace("a", "pro", req(9999, "instant"), provider=hit, when=T0)
    assert line["credits"] == 2 and line["included_credits"] == 1 and line["overage_credits"] == 1
    assert line["charge_cents"] == overage_cents_per_credit(CFG)


def test_misses_are_free(tmp_path):
    m = UsageMeter(tmp_path / "l.jsonl", CFG)
    miss = Always(CFG, hit=False)
    for i in range(5):
        line, _ = m.trace("a", "pro", req(i, "instant"), provider=miss, when=T0)
        assert line["credits"] == 0 and line["charge_cents"] == 0 and line["cost_cents"] == 0
    assert m.summary("a", "pro", "2026-12")["remaining"] == CFG["plans"]["pro"]["included_traces"]


def test_period_resets_monthly(tmp_path):
    m = UsageMeter(tmp_path / "l.jsonl", CFG)
    hit = Always(CFG)
    m.trace("a", "pro", req(1), provider=hit, when=T0)
    jan = dt.datetime(2027, 1, 2, tzinfo=dt.timezone.utc)
    m.trace("a", "pro", req(2), provider=hit, when=jan)
    assert m.summary("a", "pro", "2026-12")["used"] == 1
    assert m.summary("a", "pro", "2027-01")["used"] == 1


def test_idempotency_key_prevents_double_charge(tmp_path):
    m = UsageMeter(tmp_path / "l.jsonl", CFG)
    hit = Always(CFG)
    m.trace("a", "pro", req(1), idempotency_key="k1", provider=hit, when=T0)
    again, res = m.trace("a", "pro", req(1), idempotency_key="k1", provider=hit, when=T0)
    assert res is None and len(m.lines("a")) == 1


def test_ledger_is_append_only_jsonl(tmp_path):
    p = tmp_path / "l.jsonl"
    m = UsageMeter(p, CFG)
    m.trace("a", "pro", req(1), provider=Always(CFG), when=T0)
    m.trace("b", "pro", req(2), provider=Always(CFG), when=T0)
    rows = [json.loads(x) for x in p.read_text().splitlines()]
    assert [r["account"] for r in rows] == ["a", "b"]
    assert {"provider", "cost_cents", "charge_cents", "period"} <= set(rows[0])


def test_trial_allotment_is_hard_capped(tmp_path):
    m = UsageMeter(tmp_path / "l.jsonl", CFG)
    hit = Always(CFG)
    n = CFG["plans"]["trial"]["included_traces"]
    for i in range(n):
        m.trace("t", "trial", req(i), provider=hit, when=T0)
    with pytest.raises(TraceNotAllowed):
        m.trace("t", "trial", req(n), provider=hit, when=T0)


def test_free_plan_cannot_trace(tmp_path):
    m = UsageMeter(tmp_path / "l.jsonl", CFG)
    with pytest.raises(TraceNotAllowed):
        m.trace("f", "free", req(1), provider=Always(CFG), when=T0)


def test_invoice_preview_margin_full_allotment(tmp_path):
    m = UsageMeter(tmp_path / "l.jsonl", CFG)
    hit = Always(CFG)
    for i in range(CFG["plans"]["pro"]["included_traces"]):
        m.trace("a", "pro", req(i), provider=hit, when=T0)
    inv = invoice_preview(m, "a", "pro", "2026-12")
    assert inv["total_cents"] == 20000
    assert inv["gross_margin"] >= 0.85  # before Stripe fees


def test_mock_provider_is_deterministic_and_misses_sometimes():
    p = MockProvider(CFG)
    a = [p.trace(req(i)).hit for i in range(200)]
    b = [p.trace(req(i)).hit for i in range(200)]
    assert a == b and 0 < sum(a) < 200


def test_tracerfy_refuses_without_key(monkeypatch):
    monkeypatch.delenv("TRACERFY_API_KEY", raising=False)
    with pytest.raises(ProviderNotConfigured):
        get_provider(CFG, "tracerfy").trace(req(1))


# ---- paywall ----------------------------------------------------------------------------------------
def test_feature_matrix_free_vs_pro():
    assert not paywall.can("free", "contact_data") and paywall.can("pro", "contact_data")
    assert not paywall.can("free", "crm") and paywall.can("pro", "crm")
    assert paywall.limit("free", "metros") == 1 and paywall.limit("pro", "metros") is None
    assert paywall.limit("pro", "leads_per_metro") is None


def test_every_feature_defined_for_every_plan():
    for k, f in CFG["features"].items():
        if not k.startswith("_"):
            assert {"free", "trial", "pro"} <= set(f)


def test_gate_leads_strips_contacts_and_caps_count():
    leads = [{"tag": i, "score": 100 - i, "phones": ["1"], "owner": "X", "mail_addr": "Y"} for i in range(100)]
    shown, hidden = paywall.gate_leads(leads, "free")
    assert len(shown) == CFG["features"]["leads_per_metro"]["free"] and hidden == 100 - len(shown)
    assert all("phones" not in l and "owner" not in l and l["locked"] for l in shown)
    shown, hidden = paywall.gate_leads(leads, "pro")
    assert len(shown) == 100 and hidden == 0 and shown[0]["phones"] == ["1"]


def test_allowed_metros():
    assert paywall.allowed_metros(["sf", "stl", "phx"], "free") == ["sf"]
    assert paywall.allowed_metros(["sf", "stl", "phx"], "pro") == ["sf", "stl", "phx"]


def test_trial_window():
    acct = {"plan": "free", "trial_started": "2026-12-11T00:00:00Z"}
    assert paywall.effective_plan(acct, CFG, T0) == "trial"
    later = T0 + dt.timedelta(days=CFG["trial"]["days"] + 1)
    assert paywall.effective_plan(acct, CFG, later) == "free"
    assert paywall.trial_days_left(acct, CFG, T0) == CFG["trial"]["days"]
    assert paywall.effective_plan({"plan": "pro", "status": "active"}, CFG, later) == "pro"
    assert paywall.effective_plan({"plan": "pro", "status": "canceled"}, CFG, later) == "free"


# ---- checkout stub ----------------------------------------------------------------------------------
def test_checkout_stub_builds_params_and_refuses_to_charge(monkeypatch):
    p = session_params("pro", account_id="u1")
    assert p["mode"] == "subscription" and p["line_items"][0]["price"].startswith("TODO_PRICE_ID")
    monkeypatch.delenv("STRIPE_SECRET_KEY", raising=False)
    with pytest.raises(CheckoutNotConfigured):
        create_session(plan="pro")
