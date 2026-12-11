"""Billing tests, zero-auth edition: config, meter math, providers, hosted-checkout provider, site build, sw, and a guard
that billing code holds no authentication of any kind (Deaven's rule)."""
import copy
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

from sfdeals.billing import meter
from sfdeals.billing.billing_provider import (BillingNotConfigured, NullProvider, PaymentLinkProvider, get_billing_provider)
from sfdeals.billing.config import ConfigError, load_config, resell_authorized, validate
from sfdeals.billing.providers import (ByoKeyProvider, MockTraceProvider, ProviderNotConfigured, ResaleNotPermitted,
                                       TracerfyProvider, provider_for)

ROOT = Path(__file__).resolve().parents[1]
CFG = load_config()


def S(**kw):
    s = dict(plan="pro", trace_mode="resell", included_traces=200, traces_used=0, overage_used=0, overage_price_cents=30, overage_cap_cents=6000)
    s.update(kw)
    return s


# ---- config (C15) ----
def test_config_numbers_match_spec():
    assert CFG["plans"]["pro"]["price_cents"] == 20000 and CFG["plans"]["pro"]["included_traces"] == 200
    t = CFG["trace"]
    assert (t["overage_cents"], t["overage_cap_cents_default"], t["default_mode"]) == (30, 6000, "byo_key")
    assert CFG["trial"]["days"] == 7 and CFG["plans"]["trial"]["included_traces"] == 20 and CFG["legal_approved"] is False


def test_c15_boot_fails_when_overage_below_2x_loaded_cost():
    bad = copy.deepcopy(CFG)
    bad["trace"]["overage_cents"] = 27
    with pytest.raises(ConfigError):
        validate(bad)
    bad = copy.deepcopy(CFG)
    bad["trace"]["overage_billing"] = "per_trace"
    with pytest.raises(ConfigError):
        validate(bad)


# ---- meter math (C8, C12, C17) ----
def test_c8_included_then_overage_at_30_cents():
    s = S(traces_used=199)
    assert meter.quote(s) == {"billed_as": "included", "price_cents": 0, "message": ""}
    s = meter.apply_hit(s)
    assert s["traces_used"] == 200
    assert meter.quote(s)["billed_as"] == "overage" and meter.quote(s)["price_cents"] == 30
    s = meter.apply_hit(s)
    assert (s["traces_used"], s["overage_used"]) == (200, 1)


def test_c12_cap_blocks_and_c10_cap_zero():
    full = S(traces_used=200, overage_used=200)          # 200 x 30c = $60 = the default cap
    assert meter.quote(full)["billed_as"] == "blocked" and meter.quote(full)["message"] == "Monthly cap reached. Raise cap in Plan."
    with pytest.raises(ValueError):
        meter.apply_hit(full)
    assert meter.quote(S(traces_used=200, overage_cap_cents=0))["billed_as"] == "blocked"


def test_c17_trial_never_overage_and_free_blocked_and_byo_bills_nothing():
    t = S(plan="trial", included_traces=20, traces_used=20)
    assert meter.quote(t)["billed_as"] == "blocked" and "Trial limit" in meter.quote(t)["message"]
    assert meter.quote(S(plan="free", included_traces=0))["billed_as"] == "blocked"
    b = S(trace_mode="byo_key", traces_used=500, overage_used=900)
    assert meter.quote(b) == {"billed_as": "none", "price_cents": 0, "message": ""} and meter.apply_hit(b) == b


def test_c13_period_close_is_one_invoice_line():
    assert meter.period_invoice_cents(S(overage_used=5)) == 150


def test_warnings():
    assert meter.warnings(S(traces_used=160)) == ["included_80"] and meter.warnings(S(traces_used=200)) == ["included_100"]
    assert "cap_80" in meter.warnings(S(traces_used=200, overage_used=160))


def test_python_and_js_meter_agree():
    cases = [S(traces_used=n, overage_used=o, plan=p, included_traces=20 if p == "trial" else 200, trace_mode=m)
             for n in (0, 19, 20, 199, 200) for o in (0, 199, 200) for p in ("free", "trial", "pro") for m in ("resell", "byo_key")]
    js = ("const m=require('./billing/meter.js');const c=JSON.parse(require('fs').readFileSync(0,'utf8'));"
          "console.log(JSON.stringify(c.map(s=>[m.bucket(s),m.quote(s).priceCents,m.warnings(s)])))")
    out = json.loads(subprocess.run(["node", "-e", js], input=json.dumps(cases), capture_output=True, text=True, cwd=ROOT, check=True).stdout)
    for s, (b, price, w) in zip(cases, out):
        assert (b, price, w) == (meter.bucket(s), meter.quote(s)["price_cents"], meter.warnings(s)), s


# ---- trace providers (resale gate, BYO default) ----
def test_resell_blocked_until_resale_permitted():
    assert resell_authorized(CFG) is False
    with pytest.raises(ResaleNotPermitted):
        TracerfyProvider(CFG, api_key="k")
    on = copy.deepcopy(CFG)
    on["trace"]["providers"]["tracerfy"]["resale_permitted"] = True
    with pytest.raises(ProviderNotConfigured):
        TracerfyProvider(on)                       # no key injected and none read from the environment
    assert TracerfyProvider(on, api_key="k").mode == "resell"


def test_resell_env_override_can_only_turn_it_off(monkeypatch):
    on = copy.deepcopy(CFG)
    on["trace"]["providers"]["tracerfy"]["resale_permitted"] = True
    assert resell_authorized(on) is True
    monkeypatch.setenv("TRACE_RESELL_AUTHORIZED", "false")
    assert resell_authorized(on) is False


def test_provider_for_defaults_to_byo_and_needs_the_customers_key(monkeypatch):
    monkeypatch.setenv("TRACERFY_API_KEY", "must-not-be-read")
    with pytest.raises(ProviderNotConfigured):
        provider_for(CFG, "byo_key", None)
    p = provider_for(CFG, "byo_key", "cust-key")
    assert isinstance(p, ByoKeyProvider) and p.key == "cust-key" and p.mode == "byo_key"
    assert isinstance(provider_for(CFG, "resell", "cust-key"), ByoKeyProvider)   # resale not permitted -> still BYO


def test_mock_provider_is_deterministic_and_offline():
    p = MockTraceProvider(CFG, always_hit=True)
    a = p.lookup("1 MAIN ST", "Sioux Falls", "SD")
    assert a == p.lookup("1 MAIN ST", "Sioux Falls", "SD") and a["hit"] and p.calls == 2
    assert MockTraceProvider(CFG, always_hit=False).lookup("1 MAIN ST", "X", "SD")["cost_cents"] == 0


# ---- billing provider: hosted checkout only ----
def test_null_provider_has_no_checkout_and_default_config_uses_it():
    assert get_billing_provider(CFG).name == "null" and NullProvider().checkout_url() is None


def test_payment_link_provider_needs_a_link_and_legal_approval():
    cfg = copy.deepcopy(CFG)
    cfg["billing_provider"].update(name="payment_link")
    with pytest.raises(BillingNotConfigured):
        PaymentLinkProvider(cfg)
    cfg["billing_provider"]["payment_link_url"] = "https://buy.example.com/abc"
    assert PaymentLinkProvider(cfg).checkout_url() is None            # legal_approved is false
    cfg["legal_approved"] = True
    assert PaymentLinkProvider(cfg).checkout_url() == "https://buy.example.com/abc"
    with pytest.raises(BillingNotConfigured):
        get_billing_provider({**cfg, "billing_provider": {"name": "stripe"}})


# ---- zero-auth guard ----
AUTH = re.compile(r"\bAuthorization\b|\bBearer\b|\bsession\b|license[_ -]?key|\blogin\b|\bpassword\b|\btoken\b|\bcredential|\bsecret\b|"
                  r"os\.environ|getenv|hmac|hashlib|\b401\b|\b403\b|\bapi_key\b.*environ", re.I)


def _strip_py(src):
    src = re.sub(r'"""[\s\S]*?"""', "", src)
    return "\n".join(l for l in src.splitlines() if not l.strip().startswith("#"))


def test_no_authentication_anywhere_in_billing_python():
    for f in sorted((ROOT / "sfdeals/billing").glob("*.py")):
        src = _strip_py(f.read_text())
        m = AUTH.search(src)
        if f.name == "config.py":   # the only env reads: config path override + a flag that can only turn resale OFF (no credential)
            src = src.replace('os.environ.get("SFDEALS_BILLING_CONFIG")', "").replace('os.environ.get("TRACE_RESELL_AUTHORIZED", "")', "")
            m = AUTH.search(src)
        if f.name == "providers.py":  # hashlib only seeds the deterministic mock; outbound call to the trace provider uses the injected key
            src = src.replace("hashlib", "").replace('"Authorization": "Bearer " + key, ', "")
            m = AUTH.search(src)
        assert not m, f"{f.name}: {m.group(0)}"


def test_removed_auth_modules_stay_removed():
    for f in ("store.py", "service.py", "api.py", "license_cli.py", "paywall.py"):
        assert not (ROOT / "sfdeals/billing" / f).exists(), f
    assert not (ROOT / "billing/paywall.js").exists() and not (ROOT / "cloudflare/pages-billing").exists()
    assert not (ROOT / "sfdeals/pages_functions/_lib").exists()


def test_c27_no_secrets_in_repo_or_client_js():
    pat = re.compile(r"sk_(live|test)_|whsec_|rk_live_|TRACERFY_API_KEY|STRIPE_SECRET")
    files = [ROOT / "billing" / n for n in ("config.json", "meter.js", "checkout.js", "sfd-billing.js")] + [ROOT / "pricing.html"] + list((ROOT / "sfdeals/billing").glob("*.py"))
    for f in files:
        assert not pat.search(f.read_text()), f
    assert CFG["billing_provider"]["payment_link_url"] == ""


# ---- site build and service worker ----
def test_site_build_ships_pricing_and_billing_assets_and_nothing_else(tmp_path, monkeypatch):
    from sfdeals import site
    out = tmp_path / "site"
    out.mkdir()
    monkeypatch.setattr(site, "OUT", out)
    site.copy_billing(7, "2026-12-11")
    page = (out / "pricing.html").read_text()
    assert "founding" in page.lower() and 'href="/" data-app' not in page
    assert json.loads((out / "billing/meta.json").read_text()) == {"markets": 7, "updated": "2026-12-11"}
    assert sorted(p.name for p in (out / "billing").iterdir()) == ["billing.css", "checkout.js", "config.json", "meta.json", "meter.js", "sfd-billing.js"]


def test_pricing_page_is_in_service_worker_offline_cache_and_install_is_tolerant():
    sw = (ROOT / "sw.js").read_text()
    pre = re.search(r"const PRECACHE = \[(.*?)\];", sw, re.S).group(1)
    for u in ("'/pricing'", "'/billing/config.json'", "'/billing/sfd-billing.js'", "'/billing/checkout.js'", "'/billing/billing.css'"):
        assert u in pre, u
    assert ".catch(() => {})" in sw and "PRECACHE.map(u => c.add(" in sw
    assert "/pricing" in sw.split("async function offlinePage")[1].split("async function refreshShell")[0]


def test_sitemap_lists_pricing():
    assert '"/pricing"' in (ROOT / "sfdeals/site.py").read_text()
