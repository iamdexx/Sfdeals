"""TraceProvider interface (spec section 7) and implementations.

mode 'byo_key': the customer's own provider key; we resell nothing and bill nothing for the trace.
mode 'resell' : our provider account; metered against included traces and overage. Only constructible
               when the provider's resale_permitted is true in config (W2: written consent + attorney)."""
import hashlib
import json
from abc import ABC, abstractmethod

from .config import resell_authorized

DNC_WARNING = "On a Do Not Call list. Do not call or text unless you have a legal basis."


class ProviderError(RuntimeError):
    """Outage, timeout or bad response: no charge, no increment (criterion 23)."""


class ProviderNotConfigured(RuntimeError):
    pass


class ResaleNotPermitted(PermissionError):
    pass


class TraceProvider(ABC):
    name = "base"
    mode = "resell"

    def __init__(self, cfg):
        self.cfg = cfg
        self.pcfg = cfg["trace"]["providers"].get(self.name, {})

    @abstractmethod
    def lookup(self, address, city, state, zip="", owner=None):
        """-> {hit, phones:[{number,type}], emails, cost_cents, ref}. Raise ProviderError on failure."""

    def dnc_scrub(self, phones):
        """-> phones with dnc bool. Default: mock list (numbers ending in 13 are flagged)."""
        return [dict(p, dnc=bool(p.get("dnc")) or p["number"].endswith("13")) for p in phones]


class MockTraceProvider(TraceProvider):
    """Deterministic, no network. Set fail=True to simulate an outage. calls counts lookups."""
    name = "mock"

    def __init__(self, cfg, mode="resell", fail=False, always_hit=None):
        super().__init__(cfg)
        self.mode, self.fail, self.always_hit, self.calls = mode, fail, always_hit, 0

    def lookup(self, address, city, state, zip="", owner=None):
        self.calls += 1
        if self.fail:
            raise ProviderError("mock outage")
        h = hashlib.sha256(f"{address}|{city}|{state}".upper().encode()).hexdigest()
        hit = self.always_hit if self.always_hit is not None else int(h[-1], 16) % 10 > 2
        phones = [{"number": "555-01%02d" % (int(h[:2], 16) % 100), "type": "mobile"}] if hit else []
        return {"hit": hit, "phones": phones, "emails": [], "cost_cents": self.pcfg.get("cost_cents", 10) if hit else 0,
                "ref": "mock-" + h[:10]}


class TracerfyProvider(TraceProvider):
    """Our Tracerfy account (resell). Refuses unless resale is authorized and a key is injected by the caller.
    The key is a constructor argument: this module reads no environment variable and no credential file."""
    name = "tracerfy"
    mode = "resell"

    def __init__(self, cfg, api_key=None):
        super().__init__(cfg)
        if not resell_authorized(cfg):
            raise ResaleNotPermitted("tracerfy resale_permitted=false: get Tracerfy's written consent + attorney review (W2)")
        self.key = api_key
        if not self.key:
            raise ProviderNotConfigured("no provider key supplied (resell stays off until Deaven decides how a paid provider account is held; the zero-auth rule forbids server-held keys)")

    def lookup(self, address, city, state, zip="", owner=None):
        return _tracerfy_lookup(self.key, address, city, state, zip, self.pcfg.get("cost_cents", 10))


class ByoKeyProvider(TraceProvider):
    """The customer's own Tracerfy key, passed in by the caller for one lookup (never stored in the repo or logged)."""
    name = "tracerfy"
    mode = "byo_key"

    def __init__(self, cfg, customer_key):
        super().__init__(cfg)
        if not customer_key:
            raise ProviderNotConfigured("BYO mode: add your own skip-trace provider key in Plan settings")
        self.key = customer_key

    def lookup(self, address, city, state, zip="", owner=None):
        r = _tracerfy_lookup(self.key, address, city, state, zip, 0)
        r["cost_cents"] = 0  # the customer pays their provider directly
        return r


def _tracerfy_lookup(key, address, city, state, zip, cost):
    from ..stl import skiptrace as tf
    from ..util import fetch
    body = {"address": address.title(), "city": city, "state": state, "zip": str(zip)[:5], "find_owner": True}
    try:
        raw = fetch(tf.BASE + "/v1/api/trace/lookup/", data=json.dumps(body).encode(),
                    headers={"Authorization": "Bearer " + key, "Content-Type": "application/json", "User-Agent": "sfdeals/1.0"},
                    timeout=30, retries=1)
        r = tf.parse(json.loads(raw))
    except Exception as e:  # noqa: BLE001
        raise ProviderError(str(e)[:120]) from None
    return {"hit": r["hit"], "phones": r["phones"], "emails": r["emails"], "cost_cents": cost if r["hit"] else 0, "ref": ""}


def provider_for(cfg, trace_mode, customer_key=None, resell_key=None):
    """Resell only if authorized AND the mode is 'resell'; otherwise the customer's own key (BYO, the default)."""
    if trace_mode == "resell" and resell_authorized(cfg):
        return TracerfyProvider(cfg, resell_key)
    return ByoKeyProvider(cfg, customer_key)
